import { Hono } from "hono";
import type { Env } from "../env";
import { createServiceSupabaseClient } from "shared";
import type { SupabaseClient, RealtimeChannel } from "@supabase/supabase-js";
import type { ServerWebSocket } from "bun";
import { z } from "zod";
import {
  CHAIN_TX_STATUSES,
  MINT_EVENT_KINDS,
  MINT_RUN_STATUSES,
  MINT_STEP_STATUSES,
  type ChainTxRecord,
  type ChainTxStatus,
  type EventOutboxRecord,
  type MintEventKind,
  type MintEventRecord,
  type MintRunRecord,
  type MintRunSnapshot,
  type MintRunStatus,
  type MintStepRecord,
  type MintStepStatus,
} from "shared";

const MINT_EVENT_KIND_SET = new Set<MintEventKind>(MINT_EVENT_KINDS);
const MINT_RUN_STATUS_SET = new Set<MintRunStatus>(MINT_RUN_STATUSES);
const MINT_STEP_STATUS_SET = new Set<MintStepStatus>(MINT_STEP_STATUSES);
const CHAIN_TX_STATUS_SET = new Set<ChainTxStatus>(CHAIN_TX_STATUSES);

const CreateRunBody = z.object({
  purchaserAddress: z.string().min(1),
  hexId: z.string().min(1),
  paymentId: z.string().optional(),
  chosenName: z.string().min(1).optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
  workflowVersion: z.number().int().positive().optional(),
  priority: z.number().int().min(0).max(100).optional(),
});

const RetryBody = z
  .object({
    stepName: z.string().optional(),
    note: z.string().optional(),
  })
  .optional();

const UnblockBody = z.object({
  chosenName: z.string().min(1).optional(),
  payload: z.record(z.string(), z.unknown()).optional(),
});

const SkipBody = z.object({
  stepName: z.string().min(1),
  note: z.string().optional(),
});

const CancelBody = z
  .object({
    reason: z.string().optional(),
    compensate: z.boolean().optional(),
  })
  .optional();

type MintWsClient = {
  runId: string;
  socket: ServerWebSocket<any>;
};

let supabaseClient: SupabaseClient | null = null;
let realtimeChannel: RealtimeChannel | null = null;
let realtimeInitialized = false;
let outboxChannel: RealtimeChannel | null = null;
const runClients = new Map<string, Set<MintWsClient>>();

function ensureClient(env: Env): SupabaseClient {
  if (!supabaseClient) {
    supabaseClient = createServiceSupabaseClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY);
  }
  return supabaseClient;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function normalizeRecord(value: unknown): Record<string, unknown> {
  return isRecord(value) ? value : {};
}

function mapRunRow(row: any): MintRunRecord {
  const status = MINT_RUN_STATUS_SET.has(row.status)
    ? (row.status as MintRunStatus)
    : "pending";
  return {
    id: row.id,
    purchaserAddress: row.purchaser_address,
    hexId: row.hex_id,
    paymentId: row.payment_id ?? undefined,
    chosenName: row.chosen_name ?? undefined,
    status,
    currentStep: row.current_step ?? undefined,
    errorCode: row.error_code ?? undefined,
    errorContext: normalizeRecord(row.error_context),
    workflowVersion: Number(row.workflow_version ?? 1),
    leasedBy: row.leased_by ?? undefined,
    leaseExpiresAt: row.lease_expires_at ?? undefined,
    deadLetter: Boolean(row.dead_letter ?? false),
    priority: Number(row.priority ?? 0),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapStepRow(row: any): MintStepRecord {
  const status = MINT_STEP_STATUS_SET.has(row.status)
    ? (row.status as MintStepStatus)
    : "queued";
  return {
    id: row.id,
    runId: row.run_id,
    stepName: row.step_name,
    attempt: row.attempt,
    status,
    idempotencyKey: row.idempotency_key,
    outputs: normalizeRecord(row.outputs),
    error: row.error ?? undefined,
    errorContext: normalizeRecord(row.error_context),
    backoffUntil: row.backoff_until ?? undefined,
    timeoutAt: row.timeout_at ?? undefined,
    attemptCount: Number(row.attempt_count ?? 0),
    startedAt: row.started_at,
    finishedAt: row.finished_at ?? undefined,
  };
}

function mapChainTxRow(row: any): ChainTxRecord {
  const status = CHAIN_TX_STATUS_SET.has(row.status)
    ? (row.status as ChainTxStatus)
    : "pending";
  return {
    id: row.id,
    runId: row.run_id,
    stepId: row.step_id ?? undefined,
    chainId: row.chain_id,
    txHash: row.tx_hash,
    status,
    confirmations: row.confirmations,
    toAddr: row.to_addr ?? undefined,
    fromAddr: row.from_addr ?? undefined,
    functionSig: row.function_sig ?? undefined,
    args: normalizeRecord(row.args),
    replacesTxHash: row.replaces_tx_hash ?? undefined,
    replacedByTxHash: row.replaced_by_tx_hash ?? undefined,
    firstConfirmedAt: row.first_confirmed_at ?? undefined,
    firstSeen: row.first_seen,
    lastUpdated: row.last_updated,
  };
}

function mapEventRow(row: any): MintEventRecord {
  const kind = MINT_EVENT_KIND_SET.has(row.kind) ? (row.kind as MintEventKind) : "note";
  return {
    id: row.id,
    runId: row.run_id,
    stepName: row.step_name ?? undefined,
    kind,
    data: normalizeRecord(row.data),
    ts: row.ts,
  };
}

function mapOutboxRow(row: any): EventOutboxRecord {
  return {
    id: Number(row.id),
    stream: row.stream,
    payload: normalizeRecord(row.payload),
    createdAt: row.created_at,
    published: Boolean(row.published),
    publishedAt: row.published_at ?? undefined,
  };
}

function removeClient(socket: ServerWebSocket<any>) {
  for (const [runId, subscribers] of Array.from(runClients.entries())) {
    for (const entry of Array.from(subscribers)) {
      if (entry.socket === socket) {
        subscribers.delete(entry);
      }
    }
    if (subscribers.size === 0) {
      runClients.delete(runId);
    }
  }
}

async function fetchSnapshot(client: SupabaseClient, runId: string): Promise<MintRunSnapshot | null> {
  const [runRes, stepsRes, txRes, eventsRes] = await Promise.all([
    client.from("mint_runs").select("*").eq("id", runId).maybeSingle(),
    client
      .from("mint_steps")
      .select("*")
      .eq("run_id", runId)
      .order("started_at", { ascending: true }),
    client
      .from("chain_txs")
      .select("*")
      .eq("run_id", runId)
      .order("first_seen", { ascending: true }),
    client
      .from("mint_events")
      .select("*")
      .eq("run_id", runId)
      .order("ts", { ascending: true }),
  ]);

  if (runRes.error) throw runRes.error;
  if (!runRes.data) return null;

  const run = mapRunRow(runRes.data);
  const steps = (stepsRes.data ?? []).map(mapStepRow);
  const chainTxs = (txRes.data ?? []).map(mapChainTxRow);
  const events = (eventsRes.data ?? []).map(mapEventRow);

  return { run, steps, chainTxs, events };
}

function initRealtime(client: SupabaseClient) {
  if (realtimeInitialized) return;

  realtimeChannel = client
    .channel("mint-events")
    .on(
      "postgres_changes",
      { event: "INSERT", schema: "public", table: "mint_events" },
      (payload) => {
        if (!payload.new) return;
        const event = mapEventRow(payload.new);
        broadcastToRun(event.runId, { type: "event", data: event });
      },
    )
    .on(
      "postgres_changes",
      { event: "UPDATE", schema: "public", table: "mint_runs" },
      (payload) => {
        if (!payload.new) return;
        const run = mapRunRow(payload.new);
        broadcastToRun(run.id, { type: "run", data: run });
      },
    );

  realtimeChannel.subscribe((status) => {
    if (status === "SUBSCRIBED") {
      realtimeInitialized = true;
    }
  });
}

function initOutbox(client: SupabaseClient) {
  if (outboxChannel) return;

  outboxChannel = client
    .channel("mint-outbox")
    .on(
      "postgres_changes",
      { event: "INSERT", schema: "public", table: "event_outbox" },
      async (payload) => {
        if (!payload.new) return;
        const record = mapOutboxRow(payload.new);
        const streamMatch = /^mint:(.+)$/.exec(record.stream ?? "");
        if (!streamMatch) return;
        const runId = streamMatch[1];

        try {
          const { error } = await client
            .from("event_outbox")
            .update({
              published: true,
              published_at: new Date().toISOString(),
            })
            .eq("id", record.id)
            .is("published", false);

          if (error && !error.message?.includes("0 rows")) {
            console.warn("event_outbox publish flag failed", { id: record.id, error: error.message });
          }
        } catch (error) {
          console.warn("event_outbox publish threw", error);
        }

        broadcastToRun(runId, {
          type: "outbox",
          id: record.id,
          createdAt: record.createdAt,
          payload: record.payload,
        });
      },
    );

  outboxChannel.subscribe();
}

function broadcastToRun(runId: string, message: unknown) {
  const subscribers = runClients.get(runId);
  if (!subscribers) return;
  for (const entry of Array.from(subscribers)) {
    if (entry.socket.readyState !== entry.socket.OPEN) {
      subscribers.delete(entry);
      continue;
    }
    try {
      entry.socket.send(JSON.stringify(message));
    } catch (error) {
      console.warn("mint stream send failed", { runId, error });
      subscribers.delete(entry);
    }
  }
  if (subscribers.size === 0) {
    runClients.delete(runId);
  }
}

async function insertRunEvent(client: SupabaseClient, runId: string, kind: MintEventKind, data: Record<string, unknown>) {
  await client.from("mint_events").insert({
    run_id: runId,
    kind,
    data,
  });
}

async function enqueueOutboxMessage(
  client: SupabaseClient,
  runId: string,
  payload: Record<string, unknown>,
) {
  const { error } = await client.from("event_outbox").insert({
    stream: `mint:${runId}`,
    payload,
  });
  if (error) throw error;
}

export function mintsRoute(app: Hono, env: Env) {
  const client = ensureClient(env);
  initRealtime(client);
  initOutbox(client);

  const router = new Hono();

  router.post("/mints", async (c) => {
    const parsed = CreateRunBody.safeParse(await c.req.json());
    if (!parsed.success) {
      return c.json({ error: "Invalid payload", details: parsed.error.flatten() }, 400);
    }

    const body = parsed.data;

    const insertRes = await client
      .from("mint_runs")
      .insert({
        purchaser_address: body.purchaserAddress,
        hex_id: body.hexId,
        payment_id: body.paymentId ?? null,
        chosen_name: body.chosenName ?? null,
        status: "pending",
        error_context: {},
        workflow_version: body.workflowVersion ?? 1,
        priority: body.priority ?? 0,
      })
      .select("*")
      .single();

    if (insertRes.error) {
      const message = insertRes.error.message;
      const conflict = /duplicate key value/.test(message);
      return c.json({ error: message }, conflict ? 409 : 500);
    }

    const runRow = insertRes.data;
    const runRecord = mapRunRow(runRow);
    try {
      await insertRunEvent(client, runRow.id, "run_started", {
        purchaserAddress: body.purchaserAddress,
        hexId: body.hexId,
        chosenName: body.chosenName,
        metadata: body.metadata ?? {},
      });
      await enqueueOutboxMessage(client, runRow.id, {
        type: "run_started",
        run: runRecord,
        metadata: body.metadata ?? {},
      });
    } catch (eventError) {
      console.warn("mint run event insert failed", eventError);
    }

    const snapshot = await fetchSnapshot(client, runRow.id);
    return c.json(snapshot, 201);
  });

  router.post("/mints/:runId/skip", async (c) => {
    const { runId } = c.req.param();
    const parsed = SkipBody.safeParse(await c.req.json());
    if (!parsed.success) {
      return c.json({ error: "Invalid payload", details: parsed.error.flatten() }, 400);
    }

    const { stepName, note } = parsed.data;

    const { data: stepRow, error: stepFetchError } = await client
      .from("mint_steps")
      .select("*")
      .eq("run_id", runId)
      .eq("step_name", stepName)
      .maybeSingle();

    if (stepFetchError) {
      return c.json({ error: stepFetchError.message }, 500);
    }

    if (!stepRow) {
      return c.json({ error: "Step not found" }, 404);
    }

    const outputs = {
      ...normalizeRecord(stepRow.outputs),
      skipped: true,
      skippedBy: "operator",
      note: note ?? null,
    };

    const errorContext = {
      skippedBy: "operator",
      note: note ?? null,
    };

    const { error: updateError } = await client
      .from("mint_steps")
      .update({
        status: "succeeded",
        outputs,
        error: null,
        error_context: errorContext,
        backoff_until: null,
        timeout_at: null,
        finished_at: new Date().toISOString(),
      })
      .eq("id", stepRow.id);

    if (updateError) {
      return c.json({ error: updateError.message }, 500);
    }

    await insertRunEvent(client, runId, "step_succeeded", {
      step: stepName,
      skipped: true,
      operatorNote: note,
    });

    await enqueueOutboxMessage(client, runId, {
      type: "admin_skip",
      stepName,
      note,
    });

    const snapshot = await fetchSnapshot(client, runId);
    if (!snapshot) return c.json({ error: "Mint run not found" }, 404);
    return c.json(snapshot);
  });

  router.post("/mints/:runId/cancel", async (c) => {
    const { runId } = c.req.param();
    let body: z.infer<typeof CancelBody> | undefined;
    try {
      const raw = await c.req.json();
      const parsed = CancelBody.safeParse(raw);
      if (parsed.success) {
        body = parsed.data;
      }
    } catch {
      body = undefined;
    }

    const reason = body?.reason;

    const updateRes = await client
      .from("mint_runs")
      .update({
        status: "canceled",
        dead_letter: true,
        error_code: "CANCELED",
        error_context: {
          reason: reason ?? null,
        },
        leased_by: null,
        lease_expires_at: null,
      })
      .eq("id", runId)
      .select("*")
      .single();

    if (updateRes.error) {
      return c.json({ error: updateRes.error.message }, 500);
    }

    await insertRunEvent(client, runId, "run_failed", {
      reason: reason ?? "operator_cancelled",
      canceled: true,
    });

    await enqueueOutboxMessage(client, runId, {
      type: "run_canceled",
      reason: reason ?? null,
    });

    const snapshot = await fetchSnapshot(client, runId);
    if (!snapshot) return c.json({ error: "Mint run not found" }, 404);
    return c.json(snapshot);
  });

  router.get("/mints/:runId", async (c) => {
    const { runId } = c.req.param();
    const snapshot = await fetchSnapshot(client, runId);
    if (!snapshot) return c.json({ error: "Mint run not found" }, 404);
    return c.json(snapshot);
  });

  router.post("/mints/:runId/retry", async (c) => {
    const { runId } = c.req.param();
    const url = new URL(c.req.url);
    const stepFromQuery = url.searchParams.get("step") ?? undefined;

    let body: z.infer<typeof RetryBody> | undefined;
    try {
      const raw = await c.req.json();
      const parsed = RetryBody.safeParse(raw);
      if (parsed.success) {
        body = parsed.data;
      }
    } catch {
      body = undefined;
    }

    const stepName = body?.stepName ?? stepFromQuery;
    const note = body?.note;

    const updateRes = await client
      .from("mint_runs")
      .update({
        status: "running",
        error_code: null,
        error_context: {},
        dead_letter: false,
        leased_by: null,
        lease_expires_at: null,
      })
      .eq("id", runId)
      .select("*")
      .single();

    if (updateRes.error) {
      return c.json({ error: updateRes.error.message }, 500);
    }

    if (stepName) {
      const { error: stepError } = await client
        .from("mint_steps")
        .update({
          status: "queued",
          backoff_until: null,
          timeout_at: null,
          error: null,
          error_context: {},
        })
        .eq("run_id", runId)
        .eq("step_name", stepName);

      if (stepError) {
        console.warn("mint retry step reset failed", { stepName, error: stepError.message });
      }
    }

    try {
      await insertRunEvent(client, runId, "note", {
        action: "retry",
        stepName,
        note,
      });
      await enqueueOutboxMessage(client, runId, {
        type: "admin_retry",
        stepName,
        note,
      });
    } catch (eventError) {
      console.warn("mint retry event insert failed", eventError);
    }

    const snapshot = await fetchSnapshot(client, runId);
    if (!snapshot) return c.json({ error: "Mint run not found" }, 404);
    return c.json(snapshot);
  });

  router.post("/mints/:runId/unblock", async (c) => {
    const { runId } = c.req.param();
    const parsed = UnblockBody.safeParse(await c.req.json());
    if (!parsed.success) {
      return c.json({ error: "Invalid payload", details: parsed.error.flatten() }, 400);
    }

    const body = parsed.data;

    const updateRes = await client
      .from("mint_runs")
      .update({
        status: "running",
        chosen_name: body.chosenName ?? null,
        error_code: null,
        error_context: {},
        dead_letter: false,
      })
      .eq("id", runId)
      .select("*")
      .single();

    if (updateRes.error) {
      return c.json({ error: updateRes.error.message }, 500);
    }

    try {
      await insertRunEvent(client, runId, "note", {
        action: "unblock",
        chosenName: body.chosenName,
        payload: body.payload ?? {},
      });
      await enqueueOutboxMessage(client, runId, {
        type: "admin_unblock",
        chosenName: body.chosenName,
        payload: body.payload ?? {},
      });
    } catch (eventError) {
      console.warn("mint input event insert failed", eventError);
    }

    const snapshot = await fetchSnapshot(client, runId);
    if (!snapshot) return c.json({ error: "Mint run not found" }, 404);
    return c.json(snapshot);
  });

  router.get("/mints/:runId/stream", (c) => {
    const { runId } = c.req.param();

    return c.upgrade({
      onOpen(socket) {
        const entry: MintWsClient = { runId, socket };
        const bucket = runClients.get(runId) ?? new Set<MintWsClient>();
        bucket.add(entry);
        runClients.set(runId, bucket);
        socket.send(JSON.stringify({ type: "ready" }));
      },
      onClose(socket) {
        removeClient(socket);
      },
      onError(socket) {
        removeClient(socket);
      },
      onMessage(socket, message) {
        if (typeof message === "string" && message === "ping") {
          socket.send("pong");
        }
      },
    });
  });

  app.route("/api", router);
}
