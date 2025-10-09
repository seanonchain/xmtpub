import type { SupabaseClient } from "@supabase/supabase-js";
import {
  type ChainTxRecord,
  type ChainTxStatus,
  type MintEventKind,
  type MintRunRecord,
  type MintRunStatus,
  type MintStepRecord,
  type MintStepStatus,
  type WorkflowStepRecord,
} from "shared";
import { mapChainTx, mapRun, mapStep } from "./mappers";

function nowIso(): string {
  return new Date().toISOString();
}

export class MintRepository {
  constructor(private readonly client: SupabaseClient) {}

  async claimRunnableRun(
    workerId: string,
    leaseSeconds: number,
    filterRunId?: string,
  ): Promise<MintRunRecord | null> {
    if (filterRunId) {
      const now = nowIso();
      const leaseExpiry = new Date(Date.now() + Math.max(leaseSeconds, 5) * 1000).toISOString();
      const query = this.client
        .from("mint_runs")
        .update({
          leased_by: workerId,
          lease_expires_at: leaseExpiry,
          updated_at: now,
        })
        .eq("id", filterRunId)
        .eq("dead_letter", false)
        .in("status", ["pending", "running", "awaiting_input"])
        .or(`lease_expires_at.is.null,lease_expires_at.lt.${now}`)
        .select("*")
        .maybeSingle();

      const { data, error } = await query;
      if (error) throw error;
      return data ? mapRun(data) : null;
    }

    const { data, error } = await this.client.rpc("claim_next_mint_run", {
      p_worker: workerId,
      p_lease_seconds: leaseSeconds,
    });
    if (error) throw error;
    if (!data) return null;
    return mapRun(data as Record<string, unknown>);
  }

  async extendLease(runId: string, workerId: string, leaseSeconds: number): Promise<MintRunRecord | null> {
    const { data, error } = await this.client.rpc("extend_mint_run_lease", {
      p_run_id: runId,
      p_worker: workerId,
      p_lease_seconds: leaseSeconds,
    });
    if (error) throw error;
    return data ? mapRun(data as Record<string, unknown>) : null;
  }

  async releaseLease(runId: string, workerId: string): Promise<void> {
    const { error } = await this.client
      .from("mint_runs")
      .update({ leased_by: null, lease_expires_at: null, updated_at: nowIso() })
      .eq("id", runId)
      .or(`leased_by.is.null,leased_by.eq.${workerId}`);
    if (error) throw error;
  }

  async refreshRun(runId: string): Promise<MintRunRecord | null> {
    const { data, error } = await this.client.from("mint_runs").select("*").eq("id", runId).maybeSingle();
    if (error) throw error;
    return data ? mapRun(data) : null;
  }

  async listWorkflowSteps(version: number): Promise<WorkflowStepRecord[]> {
    const { data, error } = await this.client
      .from("workflow_steps")
      .select("*")
      .eq("workflow_version", version)
      .order("ordinal", { ascending: true });
    if (error) throw error;
    return (data ?? []).map((row: any) => ({
      workflowVersion: row.workflow_version,
      ordinal: row.ordinal,
      name: row.name,
      dependsOn: Array.isArray(row.depends_on) ? row.depends_on : [],
    }));
  }

  async listSteps(runId: string): Promise<MintStepRecord[]> {
    const { data, error } = await this.client
      .from("mint_steps")
      .select("*")
      .eq("run_id", runId)
      .order("started_at", { ascending: true });
    if (error) throw error;
    return (data ?? []).map(mapStep);
  }

  async listChainTxs(runId: string): Promise<ChainTxRecord[]> {
    const { data, error } = await this.client
      .from("chain_txs")
      .select("*")
      .eq("run_id", runId)
      .order("first_seen", { ascending: true });
    if (error) throw error;
    return (data ?? []).map(mapChainTx);
  }

  async appendEvent(params: {
    runId: string;
    kind: MintEventKind;
    data: Record<string, unknown>;
    stepName?: string;
  }): Promise<void> {
    const { error } = await this.client.from("mint_events").insert({
      run_id: params.runId,
      kind: params.kind,
      data: params.data,
      step_name: params.stepName ?? null,
    });
    if (error) throw error;
  }

  async enqueueOutbox(runId: string, payload: Record<string, unknown>): Promise<void> {
    const { error } = await this.client.from("event_outbox").insert({
      stream: `mint:${runId}`,
      payload,
    });
    if (error) throw error;
  }

  async updateRunStatus(
    runId: string,
    status: MintRunStatus,
    patch: Partial<{
      currentStep: string | null;
      errorCode: string | null;
      errorContext: Record<string, unknown>;
      chosenName: string | null;
      deadLetter: boolean;
    }> = {},
  ): Promise<MintRunRecord> {
    const updatePayload: Record<string, unknown> = {
      status,
      updated_at: nowIso(),
    };

    if (Object.prototype.hasOwnProperty.call(patch, "currentStep")) {
      updatePayload.current_step = patch.currentStep ?? null;
    }
    if (Object.prototype.hasOwnProperty.call(patch, "errorCode")) {
      updatePayload.error_code = patch.errorCode ?? null;
    }
    if (Object.prototype.hasOwnProperty.call(patch, "errorContext")) {
      updatePayload.error_context = patch.errorContext ?? {};
    }
    if (Object.prototype.hasOwnProperty.call(patch, "chosenName")) {
      updatePayload.chosen_name = patch.chosenName ?? null;
    }
    if (Object.prototype.hasOwnProperty.call(patch, "deadLetter")) {
      updatePayload.dead_letter = patch.deadLetter ?? false;
    }

    const { data, error } = await this.client
      .from("mint_runs")
      .update(updatePayload)
      .eq("id", runId)
      .select("*")
      .single();

    if (error) throw error;
    return mapRun(data);
  }

  async recordStepRunning(params: {
    runId: string;
    stepName: string;
    idempotencyKey: string;
    attempt: number;
    attemptCount: number;
  }): Promise<MintStepRecord> {
    const payload = {
      run_id: params.runId,
      step_name: params.stepName,
      attempt: params.attempt,
      attempt_count: params.attemptCount,
      status: "running" as MintStepStatus,
      idempotency_key: params.idempotencyKey,
      started_at: nowIso(),
      finished_at: null,
      error: null,
      error_context: {},
      backoff_until: null,
      timeout_at: null,
    };

    const { data, error } = await this.client
      .from("mint_steps")
      .upsert(payload, { onConflict: "idempotency_key" })
      .select("*")
      .single();

    if (error) throw error;
    return mapStep(data);
  }

  async recordStepCompletion(params: {
    stepId?: string;
    runId: string;
    stepName: string;
    idempotencyKey: string;
    attempt: number;
    attemptCount: number;
    status: MintStepStatus;
    outputs?: Record<string, unknown>;
    error?: string | null;
    errorContext?: Record<string, unknown>;
    backoffUntil?: string | null;
    timeoutAt?: string | null;
  }): Promise<MintStepRecord> {
    const payload: Record<string, unknown> = {
      run_id: params.runId,
      step_name: params.stepName,
      attempt: params.attempt,
      attempt_count: params.attemptCount,
      status: params.status,
      idempotency_key: params.idempotencyKey,
      outputs: params.outputs ?? {},
      error: params.error ?? null,
      error_context: params.errorContext ?? {},
      backoff_until: params.backoffUntil ?? null,
      timeout_at: params.timeoutAt ?? null,
      finished_at: nowIso(),
    };

    if (params.stepId) {
      payload.id = params.stepId;
    }

    const { data, error } = await this.client
      .from("mint_steps")
      .upsert(payload, { onConflict: "idempotency_key" })
      .select("*")
      .single();

    if (error) throw error;
    return mapStep(data);
  }

  async markStepBackoff(params: {
    runId: string;
    stepName: string;
    backoffUntil: string;
    error: string;
    errorContext?: Record<string, unknown>;
  }): Promise<void> {
    const { error } = await this.client
      .from("mint_steps")
      .update({
        backoff_until: params.backoffUntil,
        error: params.error,
        error_context: params.errorContext ?? {},
      })
      .eq("run_id", params.runId)
      .eq("step_name", params.stepName);
    if (error) throw error;
  }

  async upsertChainTx(params: {
    runId: string;
    stepId?: string;
    chainId: number;
    txHash: string;
    status: ChainTxStatus;
    confirmations?: number;
    to?: string;
    from?: string;
    functionSig?: string;
    args?: Record<string, unknown>;
    replacesTxHash?: string;
    replacedByTxHash?: string;
    firstConfirmedAt?: string | null;
  }): Promise<ChainTxRecord> {
    const payload = {
      run_id: params.runId,
      step_id: params.stepId ?? null,
      chain_id: params.chainId,
      tx_hash: params.txHash,
      status: params.status,
      confirmations: params.confirmations ?? 0,
      to_addr: params.to ?? null,
      from_addr: params.from ?? null,
      function_sig: params.functionSig ?? null,
      args: params.args ?? {},
      replaces_tx_hash: params.replacesTxHash ?? null,
      replaced_by_tx_hash: params.replacedByTxHash ?? null,
      first_confirmed_at: params.firstConfirmedAt ?? null,
      last_updated: nowIso(),
    };

    const { data, error } = await this.client
      .from("chain_txs")
      .upsert(payload, { onConflict: "tx_hash" })
      .select("*")
      .single();

    if (error) throw error;
    return mapChainTx(data);
  }
}
