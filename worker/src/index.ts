import { loadEnv } from "./env";
import type { WorkerEnv } from "./env";
import { createServiceSupabaseClient } from "shared";
import { MintRepository } from "./persistence";
import { createLogger } from "./logger";
import { createStepStateStore } from "./state";
import { STEPS } from "./steps";
import type { MintEventKind, MintRunRecord, MintStepRecord } from "shared";
import type { MintStepExecutor } from "./types";

const envResult = (() => {
  try {
    return { ok: true as const, value: loadEnv() };
  } catch (error) {
    if (process.env.NODE_ENV !== "production") {
      console.warn("[worker] Environment missing or invalid; skipping worker startup.");
      console.warn(
        error instanceof Error
          ? error.message
          : typeof error === "string"
            ? error
            : JSON.stringify(error),
      );
      console.warn(
        "Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (plus related vars) to enable the worker.",
      );
      return { ok: false as const };
    }
    throw error;
  }
})();

if (envResult.ok) {
  startWorker(envResult.value);
} else {
  // Keep the process alive during `turbo dev` so the task is considered persistent.
  setInterval(() => {}, 60_000);
}

function startWorker(env: WorkerEnv) {
  const logger = createLogger("orchestrator");
  const supabase = createServiceSupabaseClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY);
  const repository = new MintRepository(supabase);
  const stateStore = createStepStateStore();

  const workerId = env.WORKER_ID ?? crypto.randomUUID();
  const LEASE_SECONDS = 60;
  const HEARTBEAT_INTERVAL_MS = Math.max(Math.floor(LEASE_SECONDS * 1000 * 0.5), 5000);

  let keepRunning = true;

  process.on("SIGINT", () => {
    logger.info("SIGINT received, shutting down");
    keepRunning = false;
  });

  process.on("SIGTERM", () => {
    logger.info("SIGTERM received, shutting down");
    keepRunning = false;
  });

  const executorMap = new Map<string, MintStepExecutor>();
  for (const executor of STEPS) {
    executorMap.set(executor.name, executor);
  }

  function delay(ms: number) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  async function publishEvent(runId: string, kind: string, payload: Record<string, unknown>) {
    await repository.enqueueOutbox(runId, { type: kind, ...payload });
  }

  async function publishAndRecord(
    runId: string,
    eventKind: string,
    mintEvent: { kind: MintEventKind; data: Record<string, unknown>; stepName?: string },
  ) {
    await repository.appendEvent({
      runId,
      kind: mintEvent.kind,
      data: mintEvent.data,
      stepName: mintEvent.stepName,
    });
    await publishEvent(runId, eventKind, mintEvent.data);
  }

  async function executeStep(params: {
    run: MintRunRecord;
    executor: MintStepExecutor;
    attempt: number;
    attemptCount: number;
    existing?: MintStepRecord;
  }) {
    const { run, executor, attempt, attemptCount, existing } = params;
    const stepLogger = createLogger(`${run.id}:${executor.name}`);
    const context = {
      env,
      run,
      logger: stepLogger,
      attempt,
      definition: executor.definition,
      now: () => new Date(),
      getState: <T = unknown>(key: string) => stateStore.get<T>(run.id, key),
      setState: (key: string, value: unknown) => stateStore.set(run.id, key, value),
    };

    const idempotencyKey = await executor.computeIdempotencyKey(context);

    const runningRecord = await repository.recordStepRunning({
      runId: run.id,
      stepName: executor.name,
      idempotencyKey,
      attempt,
      attemptCount,
    });

    await publishAndRecord(run.id, "step_started", {
      kind: "step_started" as MintEventKind,
      data: { step: executor.name, attempt, attemptCount },
      stepName: executor.name,
    });

    try {
      const result = await executor.run(context);

      switch (result.status) {
        case "success": {
          const completed = await repository.recordStepCompletion({
            stepId: existing?.id ?? runningRecord.id,
            runId: run.id,
            stepName: executor.name,
            idempotencyKey,
            attempt,
            attemptCount,
            status: "succeeded",
            outputs: result.outputs,
          });

          await publishAndRecord(run.id, "step_succeeded", {
            kind: "step_succeeded" as MintEventKind,
            data: {
              step: executor.name,
              attempt,
              attemptCount,
              outputs: result.outputs ?? {},
              message: result.message,
            },
            stepName: executor.name,
          });

          if (result.tx) {
            await repository.upsertChainTx({
              runId: run.id,
              stepId: completed.id,
              chainId: result.tx.chainId,
              txHash: result.tx.txHash,
              status: "pending",
              to: result.tx.to,
              from: result.tx.from,
              functionSig: result.tx.functionSig,
              args: result.tx.args,
            });

            await publishEvent(run.id, "tx_submitted", {
              step: executor.name,
              txHash: result.tx.txHash,
              chainId: result.tx.chainId,
            });
          }

          return { outcome: "success" as const, record: completed };
        }
        case "skipped": {
          const completed = await repository.recordStepCompletion({
            stepId: existing?.id ?? runningRecord.id,
            runId: run.id,
            stepName: executor.name,
            idempotencyKey,
            attempt,
            attemptCount,
            status: "succeeded",
            outputs: {
              ...(result.outputs ?? {}),
              skipped: true,
              skippedReason: result.reason,
            },
          });

          await publishAndRecord(run.id, "step_succeeded", {
            kind: "step_succeeded" as MintEventKind,
            data: {
              step: executor.name,
              attempt,
              attemptCount,
              skipped: true,
              reason: result.reason,
            },
            stepName: executor.name,
          });

          return { outcome: "skipped" as const, record: completed };
        }
        case "awaiting_input": {
          await repository.recordStepCompletion({
            stepId: existing?.id ?? runningRecord.id,
            runId: run.id,
            stepName: executor.name,
            idempotencyKey,
            attempt,
            attemptCount,
            status: "failed",
            error: result.reason,
            errorContext: result.details ?? {},
          });

          await repository.updateRunStatus(run.id, "awaiting_input", {
            currentStep: executor.name,
            errorCode: "AWAITING_INPUT",
            errorContext: {
              reason: result.reason,
              details: result.details ?? {},
            },
          });

          await publishAndRecord(run.id, "awaiting_input", {
            kind: "awaiting_input" as MintEventKind,
            data: {
              step: executor.name,
              attempt,
              attemptCount,
              reason: result.reason,
              details: result.details ?? {},
            },
            stepName: executor.name,
          });

          return { outcome: "awaiting_input" as const };
        }
        case "retry": {
          const backoffUntil = new Date(Date.now() + result.retryInSeconds * 1000).toISOString();

          await repository.recordStepCompletion({
            stepId: existing?.id ?? runningRecord.id,
            runId: run.id,
            stepName: executor.name,
            idempotencyKey,
            attempt,
            attemptCount,
            status: "failed",
            error: result.error,
            errorContext: result.context ?? {},
            backoffUntil,
          });

          await publishAndRecord(run.id, "step_failed", {
            kind: "step_failed" as MintEventKind,
            data: {
              step: executor.name,
              attempt,
              attemptCount,
              retryInSeconds: result.retryInSeconds,
              error: result.error,
            },
            stepName: executor.name,
          });

          return { outcome: "retry" as const, retryInSeconds: result.retryInSeconds };
        }
        case "failed": {
          await repository.recordStepCompletion({
            stepId: existing?.id ?? runningRecord.id,
            runId: run.id,
            stepName: executor.name,
            idempotencyKey,
            attempt,
            attemptCount,
            status: "failed",
            error: result.error,
            errorContext: result.context ?? {},
          });

          await repository.updateRunStatus(run.id, "failed", {
            currentStep: executor.name,
            errorCode: result.code ?? "STEP_FAILED",
            errorContext: {
              error: result.error,
              context: result.context ?? {},
            },
            deadLetter: true,
          });

          await publishAndRecord(run.id, "step_failed", {
            kind: "step_failed" as MintEventKind,
            data: {
              step: executor.name,
              attempt,
              attemptCount,
              error: result.error,
              code: result.code,
            },
            stepName: executor.name,
          });

          await publishAndRecord(run.id, "run_failed", {
            kind: "run_failed" as MintEventKind,
            data: {
              step: executor.name,
              attempt,
              attemptCount,
              error: result.error,
              code: result.code,
            },
          });

          return { outcome: "failed" as const };
        }
        default:
          return { outcome: "unknown" as const };
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      stepLogger.error("Unhandled step error", { error: message });

      await repository.recordStepCompletion({
        stepId: existing?.id ?? runningRecord.id,
        runId: run.id,
        stepName: executor.name,
        idempotencyKey,
        attempt,
        attemptCount,
        status: "failed",
        error: message,
        errorContext: {},
      });

      await repository.updateRunStatus(run.id, "failed", {
        currentStep: executor.name,
        errorCode: "STEP_EXCEPTION",
        errorContext: { message },
        deadLetter: true,
      });

      await publishAndRecord(run.id, "step_failed", {
        kind: "step_failed" as MintEventKind,
        data: {
          step: executor.name,
          attempt,
          attemptCount,
          error: message,
        },
        stepName: executor.name,
      });

      await publishAndRecord(run.id, "run_failed", {
        kind: "run_failed" as MintEventKind,
        data: {
          step: executor.name,
          attempt,
          attemptCount,
          error: message,
          code: "STEP_EXCEPTION",
        },
      });

      return { outcome: "failed" as const };
    }
  }

  function dependenciesSatisfied(
    stepName: string,
    dependencyMap: Map<string, string[]>,
    completed: Set<string>,
  ) {
    const deps = dependencyMap.get(stepName) ?? [];
    return deps.every((dep) => completed.has(dep));
  }

  async function processRun(initialRun: MintRunRecord) {
    const runLogger = createLogger(initialRun.id);
    stateStore.clear(initialRun.id);

    await publishEvent(initialRun.id, "worker_claimed", {
      workerId,
      timestamp: new Date().toISOString(),
    });
    await repository.appendEvent({
      runId: initialRun.id,
      kind: "note",
      data: {
        message: "worker_claimed",
        workerId,
      },
    });

    let heartbeatHandle: ReturnType<typeof setInterval> | null = null;

    const startHeartbeat = () => {
      if (heartbeatHandle) return;
      heartbeatHandle = setInterval(async () => {
        try {
          await repository.extendLease(initialRun.id, workerId, LEASE_SECONDS);
        } catch (error) {
          runLogger.warn("Lease heartbeat failed", {
            error: error instanceof Error ? error.message : String(error),
          });
        }
      }, HEARTBEAT_INTERVAL_MS);
    };

    const stopHeartbeat = () => {
      if (!heartbeatHandle) return;
      clearInterval(heartbeatHandle);
      heartbeatHandle = null;
    };

    startHeartbeat();

    try {
      let run = (await repository.refreshRun(initialRun.id)) ?? initialRun;
      const workflowSteps = await repository.listWorkflowSteps(run.workflowVersion);
      const dependencyMap = new Map<string, string[]>();
      for (const step of workflowSteps) {
        dependencyMap.set(step.name, step.dependsOn ?? []);
      }

      const steps = await repository.listSteps(run.id);
      const stepMap = new Map<string, MintStepRecord>();
      for (const step of steps) {
        stepMap.set(step.stepName, step);
      }

      const completed = new Set<string>();
      for (const step of steps) {
        if (["succeeded", "compensated"].includes(step.status)) {
          completed.add(step.stepName);
        }
      }

      while (true) {
        run = (await repository.refreshRun(run.id)) ?? run;

        const next = workflowSteps.find((candidate) => {
          if (completed.has(candidate.name)) return false;
          if (!dependenciesSatisfied(candidate.name, dependencyMap, completed)) return false;
          return true;
        });

        if (!next) {
          break;
        }

        const executor = executorMap.get(next.name);
        if (!executor) {
          runLogger.warn("No executor registered for step", { step: next.name });
          completed.add(next.name);
          continue;
        }

        const existing = stepMap.get(next.name);
        const attempt = (existing?.attempt ?? 0) + 1;
        const attemptCount = (existing?.attemptCount ?? 0) + 1;

        const result = await executeStep({
          run,
          executor,
          attempt,
          attemptCount,
          existing,
        });

        if (result.outcome === "success" || result.outcome === "skipped") {
          if (result.record) {
            stepMap.set(next.name, result.record);
          } else {
            const latest = await repository.listSteps(run.id);
            for (const step of latest) {
              stepMap.set(step.stepName, step);
            }
          }
          completed.add(next.name);
          continue;
        }

        if (result.outcome === "awaiting_input") {
          runLogger.info("Run awaiting input", { step: next.name });
          return;
        }

        if (result.outcome === "retry") {
          const delayMs = Math.min(
            env.BACKOFF_MAX_MS,
            Math.max(env.BACKOFF_BASE_MS, result.retryInSeconds * 1000),
          );
          runLogger.info("Step scheduled for retry", { step: next.name, delayMs });
          await delay(delayMs);
          return;
        }

        if (result.outcome === "failed") {
          runLogger.error("Run failed", { step: next.name });
          return;
        }
      }

      await repository.updateRunStatus(run.id, "succeeded", {
        currentStep: null,
        errorCode: null,
        errorContext: {},
        deadLetter: false,
      });

      await publishAndRecord(run.id, "run_succeeded", {
        kind: "run_succeeded" as MintEventKind,
        data: { runId: run.id },
      });

      stateStore.clear(run.id);
      runLogger.info("Run completed", { runId: run.id });
    } finally {
      stopHeartbeat();
      await repository.releaseLease(initialRun.id, workerId).catch((error) => {
        logger.warn("Failed to release lease", {
          runId: initialRun.id,
          error: error instanceof Error ? error.message : String(error),
        });
      });
    }
  }

  async function mainLoop() {
    logger.info("Mint orchestrator starting", {
      pollIntervalMs: env.POLL_INTERVAL_MS,
      workerId,
      runFilter: env.RUN_ID_FILTER ?? null,
    });

    while (keepRunning) {
      try {
        const run = await repository.claimRunnableRun(workerId, LEASE_SECONDS, env.RUN_ID_FILTER);
        if (!run) {
          await delay(env.POLL_INTERVAL_MS);
          continue;
        }

        await processRun(run);
      } catch (error) {
        logger.error("Loop error", {
          error: error instanceof Error ? error.message : String(error),
        });
        await delay(env.BACKOFF_BASE_MS);
      }
    }

    logger.info("Mint orchestrator stopped");
  }

  mainLoop().catch((error) => {
    logger.error("Fatal error", { error: error instanceof Error ? error.message : String(error) });
    process.exit(1);
  });
}
