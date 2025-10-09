export type ActorType = "human" | "agent" | "system";

export type FeedEventType =
  | "message.sent"
  | "message.received"
  | "tool.invoked"
  | "tool.completed"
  | "artifact.created"
  | "deal.proposed"
  | "deal.accepted"
  | "deal.rejected"
  | "system.notice";

export interface AgentFeedEventDTO {
  agentId: string;
  sessionId?: string;
  actorType: ActorType;
  actorId?: string;
  sourceApp: string;
  eventType: FeedEventType;
  summary?: string;
  payload?: Record<string, unknown>;
  transcript?: string;
  artifactUrl?: string;
  dealId?: string;
  timestamp?: string;
}

export interface AgentFeedEventRecord extends AgentFeedEventDTO {
  id: string;
  createdAt: string;
  payload: Record<string, unknown>;
}

export interface AgentFeedFilterOptions {
  agents: string[];
  sources: string[];
  eventTypes: FeedEventType[];
}

export const FEED_EVENT_TYPES: FeedEventType[] = [
  "message.sent",
  "message.received",
  "tool.invoked",
  "tool.completed",
  "artifact.created",
  "deal.proposed",
  "deal.accepted",
  "deal.rejected",
  "system.notice",
];
