import { apiFetch } from "@/lib/api";
import type { AgentFeedEventRecord, AgentFeedFilterOptions } from "shared";

export interface FetchFeedEventsArgs {
  agentId?: string;
  eventType?: string;
  since?: string;
  limit?: number;
}

async function parseJson<T>(response: Response): Promise<T> {
  if (!response.ok) {
    const body = await response.text().catch(() => "");
    throw new Error(`Feed API request failed (${response.status}): ${body}`);
  }
  return response.json() as Promise<T>;
}

export async function fetchFeedEvents(args: FetchFeedEventsArgs = {}): Promise<AgentFeedEventRecord[]> {
  const params = new URLSearchParams();
  if (args.agentId) params.set("agentId", args.agentId);
  if (args.eventType) params.set("eventType", args.eventType);
  if (args.since) params.set("since", args.since);
  params.set("limit", String(args.limit ?? 100));

  const queryString = params.toString();
  const response = await apiFetch(`/api/feed/events${queryString ? `?${queryString}` : ""}`);
  const records = await parseJson<AgentFeedEventRecord[]>(response);
  return sortByTimestamp(records);
}

export async function fetchAgentFeedEvents(agentId: string, limit = 100): Promise<AgentFeedEventRecord[]> {
  const response = await apiFetch(`/api/feed/events/${encodeURIComponent(agentId)}?limit=${limit}`);
  const records = await parseJson<AgentFeedEventRecord[]>(response);
  return sortByTimestamp(records);
}

export async function fetchFeedFilterOptions(): Promise<AgentFeedFilterOptions> {
  const response = await apiFetch("/api/feed/filter-options");
  return parseJson<AgentFeedFilterOptions>(response);
}

function sortByTimestamp(records: AgentFeedEventRecord[]): AgentFeedEventRecord[] {
  return [...records].sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
}
