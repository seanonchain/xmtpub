import type { StepStateStore } from "./types";

export function createStepStateStore(): StepStateStore {
  const store = new Map<string, Map<string, unknown>>();

  return {
    get<T = unknown>(runId: string, key: string) {
      const entries = store.get(runId);
      return entries?.get(key) as T | undefined;
    },
    set(runId: string, key: string, value: unknown) {
      let entries = store.get(runId);
      if (!entries) {
        entries = new Map();
        store.set(runId, entries);
      }
      entries.set(key, value);
    },
    clear(runId: string) {
      store.delete(runId);
    },
  };
}
