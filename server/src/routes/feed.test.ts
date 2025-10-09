import { describe, expect, test } from "bun:test";
import { mapRowToRecord, matchesFilters } from "./feed";

describe("mapRowToRecord", () => {
  test("maps snake_case row to camelCase record", () => {
    const record = mapRowToRecord({
      id: "abc",
      agent_id: "agent-1",
      session_id: "session-1",
      actor_type: "agent",
      actor_id: "agent-1",
      source_app: "scion",
      event_type: "message.sent",
      summary: "Agent sent a message",
      payload: { foo: "bar" },
      transcript: "hi",
      artifact_url: "https://example.com/artifact",
      deal_id: "deal-123",
      created_at: "2025-10-03T00:00:00.000Z",
    });

    expect(record).toEqual({
      id: "abc",
      agentId: "agent-1",
      sessionId: "session-1",
      actorType: "agent",
      actorId: "agent-1",
      sourceApp: "scion",
      eventType: "message.sent",
      summary: "Agent sent a message",
      payload: { foo: "bar" },
      transcript: "hi",
      artifactUrl: "https://example.com/artifact",
      dealId: "deal-123",
      timestamp: "2025-10-03T00:00:00.000Z",
      createdAt: "2025-10-03T00:00:00.000Z",
    });
  });

  test("coerces missing optional fields", () => {
    const record = mapRowToRecord({
      id: "def",
      agent_id: "agent-2",
      actor_type: "human",
      source_app: "cli",
      event_type: "deal.proposed",
      created_at: "2025-10-03T00:00:00.000Z",
    });

    expect(record).toEqual({
      id: "def",
      agentId: "agent-2",
      sessionId: undefined,
      actorType: "human",
      actorId: undefined,
      sourceApp: "cli",
      eventType: "deal.proposed",
      summary: undefined,
      payload: {},
      transcript: undefined,
      artifactUrl: undefined,
      dealId: undefined,
      timestamp: "2025-10-03T00:00:00.000Z",
      createdAt: "2025-10-03T00:00:00.000Z",
    });
  });
});

describe("matchesFilters", () => {
  const baseRecord = mapRowToRecord({
    id: "ghi",
    agent_id: "agent-3",
    actor_type: "agent",
    source_app: "scion",
    event_type: "message.received",
    created_at: "2025-10-03T12:00:00.000Z",
  });

  test("accepts when filters are empty", () => {
    expect(matchesFilters(baseRecord, {})).toBe(true);
  });

  test("filters by agent", () => {
    expect(matchesFilters(baseRecord, { agentId: "agent-3" })).toBe(true);
    expect(matchesFilters(baseRecord, { agentId: "agent-4" })).toBe(false);
  });

  test("filters by event type", () => {
    expect(matchesFilters(baseRecord, { eventType: "message.received" })).toBe(true);
    expect(matchesFilters(baseRecord, { eventType: "deal.proposed" })).toBe(false);
  });

  test("filters by since timestamp", () => {
    expect(matchesFilters(baseRecord, { since: new Date("2025-10-03T11:00:00.000Z") })).toBe(true);
    expect(matchesFilters(baseRecord, { since: new Date("2025-10-03T13:00:00.000Z") })).toBe(false);
  });
});
