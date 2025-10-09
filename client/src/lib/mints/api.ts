import { apiFetch, resolveApiUrl } from "../api";
import type { MintEventRecord, MintRunSnapshot } from "shared";

export async function fetchMintRun(runId: string): Promise<MintRunSnapshot> {
  const response = await apiFetch(`/api/mints/${runId}`);
  if (!response.ok) {
    throw new Error(`Failed to load mint run: ${response.status}`);
  }
  const data = (await response.json()) as MintRunSnapshot;
  return data;
}

function resolveWebSocketUrl(path: string): string {
  const httpUrl = resolveApiUrl(path);
  if (httpUrl.startsWith("https://")) {
    return `wss://${httpUrl.slice("https://".length)}`;
  }
  if (httpUrl.startsWith("http://")) {
    return `ws://${httpUrl.slice("http://".length)}`;
  }
  return httpUrl.replace(/^http(s)?:/, "ws$1:");
}

export type MintStreamMessage =
  | { type: "ready" }
  | { type: "event"; data: MintEventRecord }
  | { type: "run"; data: MintRunSnapshot["run"] }
  | { type: "outbox"; id: number; createdAt: string; payload: Record<string, unknown> };

export function createMintEventSocket(runId: string): WebSocket {
  const url = resolveWebSocketUrl(`/api/mints/${runId}/stream`);
  return new WebSocket(url);
}
