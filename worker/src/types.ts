import type {
  MintRunRecord,
  MintStepDefinition,
  MintStepName,
} from "shared";
import type { WorkerEnv } from "./env";
import type { Logger } from "./logger";

export interface StepContext {
  env: WorkerEnv;
  run: MintRunRecord;
  logger: Logger;
  attempt: number;
  definition: MintStepDefinition;
  now: () => Date;
  getState: <T = unknown>(key: string) => T | undefined;
  setState: (key: string, value: unknown) => void;
}

export interface TxSubmission {
  chainId: number;
  txHash: string;
  to?: string;
  from?: string;
  functionSig?: string;
  args?: Record<string, unknown>;
}

export type StepResult =
  | {
      status: "success";
      outputs?: Record<string, unknown>;
      tx?: TxSubmission;
      message?: string;
    }
  | {
      status: "skipped";
      reason: string;
      outputs?: Record<string, unknown>;
    }
  | {
      status: "awaiting_input";
      reason: string;
      details?: Record<string, unknown>;
    }
  | {
      status: "retry";
      retryInSeconds: number;
      error: string;
      context?: Record<string, unknown>;
    }
  | {
      status: "failed";
      error: string;
      code?: string;
      context?: Record<string, unknown>;
    };

export interface MintStepExecutor {
  name: MintStepName;
  definition: MintStepDefinition;
  computeIdempotencyKey(ctx: StepContext): Promise<string>;
  run(ctx: StepContext): Promise<StepResult>;
}

export interface StepStateStore {
  get<T = unknown>(runId: string, key: string): T | undefined;
  set(runId: string, key: string, value: unknown): void;
  clear(runId: string): void;
}

