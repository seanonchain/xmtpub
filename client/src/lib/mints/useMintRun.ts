import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { MintEventRecord, MintRunRecord, MintRunSnapshot, MintStepRecord } from "shared";
import { createMintEventSocket, fetchMintRun, type MintStreamMessage } from "./api";

export interface UseMintRunResult {
  run?: MintRunRecord;
  steps: MintStepRecord[];
  events: MintEventRecord[];
  isLoading: boolean;
  error?: Error;
  refresh: () => Promise<void>;
}

const OUTBOX_REFRESH_TYPES: Set<string> = new Set([
  "step_started",
  "step_succeeded",
  "step_failed",
  "awaiting_input",
  "run_started",
  "run_succeeded",
  "run_failed",
  "tx_submitted",
  "tx_confirmed",
  "admin_retry",
  "admin_unblock",
  "admin_skip",
  "run_canceled",
]);

export function useMintRun(runId: string | null | undefined): UseMintRunResult {
  const [snapshot, setSnapshot] = useState<MintRunSnapshot | undefined>();
  const [events, setEvents] = useState<MintEventRecord[]>([]);
  const [error, setError] = useState<Error | undefined>();
  const [loading, setLoading] = useState(false);
  const socketRef = useRef<WebSocket | null>(null);
  const refreshInFlight = useRef(false);

  const refresh = useCallback(async () => {
    if (!runId) return;
    try {
      refreshInFlight.current = true;
      setLoading(true);
      const data = await fetchMintRun(runId);
      setSnapshot(data);
      setEvents(data.events);
      setError(undefined);
    } catch (err) {
      setError(err instanceof Error ? err : new Error(String(err)));
    } finally {
      setLoading(false);
      refreshInFlight.current = false;
    }
  }, [runId]);

  useEffect(() => {
    if (!runId) {
      setSnapshot(undefined);
      setEvents([]);
      return;
    }
    void refresh();
  }, [runId, refresh]);

  useEffect(() => {
    if (!runId) return () => undefined;

    const socket = createMintEventSocket(runId);
    socketRef.current = socket;

    socket.addEventListener("message", (event) => {
      try {
        const payload = JSON.parse(event.data) as MintStreamMessage;
        if (payload.type === "ready") {
          return;
        }
        if (payload.type === "event") {
          setEvents((prev) => {
            const exists = prev.some((item) => item.id === payload.data.id);
            if (exists) return prev;
            return [...prev, payload.data].sort((a, b) => new Date(a.ts).getTime() - new Date(b.ts).getTime());
          });
          if (!refreshInFlight.current) {
            void refresh();
          }
        } else if (payload.type === "run") {
          setSnapshot((prev) =>
            prev ? { ...prev, run: payload.data } : ({ run: payload.data, steps: [], events: [], chainTxs: [] } as MintRunSnapshot),
          );
        } else if (payload.type === "outbox") {
          const eventType = typeof payload.payload?.type === "string" ? (payload.payload.type as string) : undefined;
          if (eventType && OUTBOX_REFRESH_TYPES.has(eventType) && !refreshInFlight.current) {
            void refresh();
          }
        }
      } catch (err) {
        console.warn("mint stream parse error", err);
      }
    });

    socket.addEventListener("error", (err) => {
      console.warn("mint stream error", err);
    });

    return () => {
      socketRef.current = null;
      socket.close();
    };
  }, [runId, refresh]);

  const run = snapshot?.run;
  const steps = useMemo(() => snapshot?.steps ?? [], [snapshot]);

  return {
    run,
    steps,
    events,
    isLoading: loading && !snapshot,
    error,
    refresh,
  };
}
