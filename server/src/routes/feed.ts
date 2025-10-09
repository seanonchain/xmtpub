import { Hono } from "hono";
import type { Env } from "../env";
import { createServiceSupabaseClient } from "shared";
import type { SupabaseClient, RealtimeChannel } from "@supabase/supabase-js";
import type { AgentFeedEventRecord } from "shared";
import { FEED_EVENT_TYPES } from "shared";
import { z } from "zod";
import type { ServerWebSocket } from "bun";

const EVENT_TYPES = FEED_EVENT_TYPES as readonly string[];

const EventBody = z.object({
  agentId: z.string().min(1),
  sessionId: z.string().optional(),
  actorType: z.enum(["human", "agent", "system"] as const),
  actorId: z.string().optional(),
  sourceApp: z.string().min(1),
  eventType: z.enum(EVENT_TYPES as [string, ...string[]]),
  summary: z.string().optional(),
  payload: z.record(z.string(), z.unknown()).optional().default({}),
  transcript: z.string().optional(),
  artifactUrl: z.string().min(1).optional(),
  dealId: z.string().optional(),
  timestamp: z.coerce.date().optional(),
});

type FeedFilters = {
  agentId?: string;
  eventType?: string;
  since?: Date;
};

type WsClient = {
  socket: ServerWebSocket<any>;
  filters: FeedFilters;
};

let supabaseClient: SupabaseClient | null = null;
let realtimeInitialized = false;
let realtimeChannel: RealtimeChannel | null = null;
const clients = new Set<WsClient>();

export function mapRowToRecord(raw: any): AgentFeedEventRecord {
  const payload = raw.payload ?? {};
  return {
    id: raw.id,
    agentId: raw.agent_id,
    sessionId: raw.session_id ?? undefined,
    actorType: raw.actor_type,
    actorId: raw.actor_id ?? undefined,
    sourceApp: raw.source_app,
    eventType: raw.event_type,
    summary: raw.summary ?? undefined,
    payload: typeof payload === "object" && payload !== null ? payload : {},
    transcript: raw.transcript ?? undefined,
    artifactUrl: raw.artifact_url ?? undefined,
    dealId: raw.deal_id ?? undefined,
    timestamp: raw.created_at,
    createdAt: raw.created_at,
  };
}

export function matchesFilters(record: AgentFeedEventRecord, filters: FeedFilters): boolean {
  if (filters.agentId && record.agentId !== filters.agentId) return false;
  if (filters.eventType && record.eventType !== filters.eventType) return false;
  if (filters.since && new Date(record.createdAt) < filters.since) return false;
  return true;
}

function initRealtime(client: SupabaseClient) {
  if (realtimeInitialized) return;
  realtimeChannel = client
    .channel("feed-events")
    .on(
      "postgres_changes",
      { event: "INSERT", schema: "public", table: "agent_feed_events" },
      (payload) => {
        if (!payload.new) return;
        const record = mapRowToRecord(payload.new);
        for (const entry of Array.from(clients)) {
          if (entry.socket.readyState !== globalThis.WebSocket.OPEN) {
            clients.delete(entry);
            continue;
          }
          if (!matchesFilters(record, entry.filters)) continue;
          entry.socket.send(JSON.stringify({ type: "event", data: record }));
        }
      },
    );

  realtimeChannel.subscribe((status) => {
    if (status === "SUBSCRIBED") {
      realtimeInitialized = true;
    }
  });
}

function parseFilters(input: string | URL): FeedFilters {
  const url = typeof input === "string" ? new URL(input) : input;
  const agentId = url.searchParams.get("agentId") || undefined;
  const eventType = url.searchParams.get("eventType") || undefined;
  const sinceParam = url.searchParams.get("since");
  const since = sinceParam ? new Date(sinceParam) : undefined;
  return { agentId, eventType, since };
}

export function queryToRecord(row: any): AgentFeedEventRecord {
  return mapRowToRecord(row);
}

export function feedRoute(app: Hono, env: Env) {
  if (!supabaseClient) {
    supabaseClient = createServiceSupabaseClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY);
    initRealtime(supabaseClient);
  }

  const r = new Hono();

  r.post("/events", async (c) => {
    if (!supabaseClient) return c.json({ error: "Supabase unavailable" }, 503);

    let body: unknown;
    try {
      body = await c.req.json();
    } catch {
      return c.json({ error: "Invalid JSON" }, 400);
    }

    const parsed = EventBody.safeParse(body);
    if (!parsed.success) {
      return c.json({ error: "Invalid payload", details: parsed.error.flatten() }, 400);
    }

    const data = parsed.data;
    const timestamp = data.timestamp ?? new Date();

    const { error, data: inserted } = await supabaseClient
      .from("agent_feed_events")
      .insert({
        agent_id: data.agentId,
        session_id: data.sessionId ?? null,
        actor_type: data.actorType,
        actor_id: data.actorId ?? null,
        source_app: data.sourceApp,
        event_type: data.eventType,
        summary: data.summary ?? null,
        payload: data.payload ?? {},
        transcript: data.transcript ?? null,
        artifact_url: data.artifactUrl ?? null,
        deal_id: data.dealId ?? null,
        created_at: timestamp.toISOString(),
      })
      .select()
      .single();

    if (error) {
      return c.json({ error: error.message }, 500);
    }

    return c.json(queryToRecord(inserted));
  });

  r.get("/events", async (c) => {
    if (!supabaseClient) return c.json({ error: "Supabase unavailable" }, 503);

    const url = new URL(c.req.url);
    const limit = Number.parseInt(url.searchParams.get("limit") ?? "100", 10);
    const agentId = url.searchParams.get("agentId");
    const eventType = url.searchParams.get("eventType");
    const since = url.searchParams.get("since");

    let query = supabaseClient
      .from("agent_feed_events")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(Number.isFinite(limit) ? Math.min(limit, 500) : 100);

    if (agentId) query = query.eq("agent_id", agentId);
    if (eventType) query = query.eq("event_type", eventType);
    if (since) query = query.gte("created_at", since);

    const { data: rows, error } = await query;
    if (error) return c.json({ error: error.message }, 500);

    const records = rows?.map(queryToRecord) ?? [];
    return c.json(records);
  });

  r.get("/events/:agentId", async (c) => {
    if (!supabaseClient) return c.json({ error: "Supabase unavailable" }, 503);

    const agentId = c.req.param("agentId");
    const url = new URL(c.req.url);
    const limit = Number.parseInt(url.searchParams.get("limit") ?? "100", 10);

    const { data: rows, error } = await supabaseClient
      .from("agent_feed_events")
      .select("*")
      .eq("agent_id", agentId)
      .order("created_at", { ascending: false })
      .limit(Number.isFinite(limit) ? Math.min(limit, 500) : 100);

    if (error) return c.json({ error: error.message }, 500);

    const records = rows?.map(queryToRecord) ?? [];
    return c.json(records);
  });

  r.get("/filter-options", async (c) => {
    if (!supabaseClient) return c.json({ error: "Supabase unavailable" }, 503);

    const [{ data: agentRows }, { data: sourceRows }, { data: typeRows }] = await Promise.all([
      supabaseClient.from("agent_feed_events").select("agent_id").order("agent_id"),
      supabaseClient.from("agent_feed_events").select("source_app").order("source_app"),
      supabaseClient.from("agent_feed_events").select("event_type").order("event_type"),
    ]);

    const agents = Array.from(new Set(agentRows?.map((row) => row.agent_id).filter(Boolean))) as string[];
    const sources = Array.from(new Set(sourceRows?.map((row) => row.source_app).filter(Boolean))) as string[];
    const eventTypes = Array.from(new Set(typeRows?.map((row) => row.event_type).filter(Boolean))) as string[];

    return c.json({ agents, sources, eventTypes });
  });

  r.get("/ws/feed", (c) => {
    const filters = parseFilters(c.req.url);

  return c.upgrade({
      onOpen(socket: ServerWebSocket<unknown>) {
        const client: WsClient = { socket, filters };
        clients.add(client);
        socket.send(JSON.stringify({ type: "ready" }));
      },
      onClose(socket: ServerWebSocket<unknown>) {
        for (const entry of Array.from(clients)) {
          if (entry.socket === socket) {
            clients.delete(entry);
            break;
          }
        }
      },
      onError(socket: ServerWebSocket<unknown>) {
        for (const entry of Array.from(clients)) {
          if (entry.socket === socket) {
            clients.delete(entry);
            break;
          }
        }
      },
      onMessage(socket: ServerWebSocket<unknown>, message: string | ArrayBuffer | Uint8Array) {
        if (typeof message === "string" && message === "ping") {
          socket.send("pong");
        }
      },
    });
  });

  app.route("/api/feed", r);
}
