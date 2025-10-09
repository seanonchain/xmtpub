import {
  CHAIN_TX_STATUSES,
  MINT_EVENT_KINDS,
  MINT_RUN_STATUSES,
  MINT_STEP_STATUSES,
  type ChainTxRecord,
  type ChainTxStatus,
  type MintEventKind,
  type MintEventRecord,
  type MintRunRecord,
  type MintRunStatus,
  type MintStepRecord,
  type MintStepStatus,
} from "shared";

const RUN_STATUSES = new Set<MintRunStatus>(MINT_RUN_STATUSES);
const STEP_STATUSES = new Set<MintStepStatus>(MINT_STEP_STATUSES);
const EVENT_KINDS = new Set<MintEventKind>(MINT_EVENT_KINDS);
const TX_STATUSES = new Set<ChainTxStatus>(CHAIN_TX_STATUSES);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function normalize(value: unknown): Record<string, unknown> {
  return isRecord(value) ? value : {};
}

export function mapRun(row: any): MintRunRecord {
  const status = RUN_STATUSES.has(row.status) ? (row.status as MintRunStatus) : "pending";
  return {
    id: row.id,
    purchaserAddress: row.purchaser_address,
    hexId: row.hex_id,
    paymentId: row.payment_id ?? undefined,
    chosenName: row.chosen_name ?? undefined,
    status,
    currentStep: row.current_step ?? undefined,
    errorCode: row.error_code ?? undefined,
    errorContext: normalize(row.error_context),
    workflowVersion: Number(row.workflow_version ?? 1),
    leasedBy: row.leased_by ?? undefined,
    leaseExpiresAt: row.lease_expires_at ?? undefined,
    deadLetter: Boolean(row.dead_letter ?? false),
    priority: Number(row.priority ?? 0),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function mapStep(row: any): MintStepRecord {
  const status = STEP_STATUSES.has(row.status) ? (row.status as MintStepStatus) : "queued";
  return {
    id: row.id,
    runId: row.run_id,
    stepName: row.step_name,
    attempt: row.attempt,
    status,
    idempotencyKey: row.idempotency_key,
    outputs: normalize(row.outputs),
    error: row.error ?? undefined,
    errorContext: normalize(row.error_context),
    backoffUntil: row.backoff_until ?? undefined,
    timeoutAt: row.timeout_at ?? undefined,
    attemptCount: Number(row.attempt_count ?? row.attempt ?? 0),
    startedAt: row.started_at,
    finishedAt: row.finished_at ?? undefined,
  };
}

export function mapEvent(row: any): MintEventRecord {
  const kind = EVENT_KINDS.has(row.kind) ? (row.kind as MintEventKind) : "note";
  return {
    id: row.id,
    runId: row.run_id,
    stepName: row.step_name ?? undefined,
    kind,
    data: normalize(row.data),
    ts: row.ts,
  };
}

export function mapChainTx(row: any): ChainTxRecord {
  const status = TX_STATUSES.has(row.status) ? (row.status as ChainTxStatus) : "pending";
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
    args: normalize(row.args),
    replacesTxHash: row.replaces_tx_hash ?? undefined,
    replacedByTxHash: row.replaced_by_tx_hash ?? undefined,
    firstConfirmedAt: row.first_confirmed_at ?? undefined,
    firstSeen: row.first_seen,
    lastUpdated: row.last_updated,
  };
}
