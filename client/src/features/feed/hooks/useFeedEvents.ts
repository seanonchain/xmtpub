import { useEffect, useMemo, useRef, useState } from "react";
import type { AgentFeedEventRecord } from "shared";

export type ConnectionState = "connecting" | "open" | "closed";

export interface FeedStreamOptions {
  agentId?: string;
}

const MAX_EVENTS = 500;

export function useFeedEvents(initial: AgentFeedEventRecord[], options: FeedStreamOptions = {}) {
  const [events, setEvents] = useState<AgentFeedEventRecord[]>(() => sortEvents(initial));
  const [connectionState, setConnectionState] = useState<ConnectionState>("closed");
  const retryRef = useRef(0);
  const wsRef = useRef<WebSocket | null>(null);

  useEffect(() => {
    setEvents(sortEvents(initial));
  }, [initial]);

  useEffect(() => {
    let isActive = true;
    setConnectionState("connecting");

    function connect() {
      if (!isActive) return;
      try {
        const url = buildFeedWsUrl(options.agentId);
        const socket = new WebSocket(url);
        wsRef.current = socket;

        socket.onopen = () => {
          if (!isActive) return;
          retryRef.current = 0;
          setConnectionState("open");
        };

        socket.onmessage = (event) => {
          if (!isActive) return;
          try {
            const parsed = JSON.parse(event.data);
            if (parsed?.type === "event" && parsed.data) {
              const record = normalizeRecord(parsed.data as AgentFeedEventRecord);
              setEvents((prev) => insertEvent(prev, record));
            }
          } catch (err) {
            console.warn("Failed to parse feed event", err);
          }
        };

        socket.onclose = () => {
          if (!isActive) return;
          setConnectionState("closed");
          const retryDelay = Math.min(1000 * 2 ** retryRef.current, 10000);
          retryRef.current += 1;
          setTimeout(connect, retryDelay);
        };

        socket.onerror = () => {
          socket.close();
        };
      } catch (error) {
        console.warn("Feed websocket error", error);
        const retryDelay = Math.min(1000 * 2 ** retryRef.current, 10000);
        retryRef.current += 1;
        setTimeout(connect, retryDelay);
      }
    }

    connect();

    return () => {
      isActive = false;
      setConnectionState("closed");
      wsRef.current?.close();
    };
  }, [options.agentId]);

  const latest = useMemo(() => sortEvents(events), [events]);

  return { events: latest, connectionState };
}

export function buildFeedWsUrl(agentId?: string) {
  const base = resolveWsBase();
  const url = new URL("/api/feed/ws/feed", base);
  if (agentId) url.searchParams.set("agentId", agentId);
  return url.toString();
}

export function resolveWsBase(): string {
  const envBase = (import.meta.env.VITE_WS_BASE as string | undefined)?.trim();
  if (envBase) {
    try {
      return new URL(envBase).toString();
    } catch {
      // fall through
    }
  }

  if (typeof window !== "undefined" && window.location) {
    const { protocol, host } = window.location;
    const wsProtocol = protocol === "https:" ? "wss:" : "ws:";
    return `${wsProtocol}//${host}`;
  }

  return "ws://localhost:3000";
}

export function normalizeRecord(record: AgentFeedEventRecord): AgentFeedEventRecord {
  return {
    ...record,
    createdAt: record.createdAt ?? record.timestamp ?? new Date().toISOString(),
    timestamp: record.timestamp ?? record.createdAt ?? new Date().toISOString(),
    payload: record.payload ?? {},
  };
}

export function insertEvent(events: AgentFeedEventRecord[], next: AgentFeedEventRecord) {
  const existsIndex = events.findIndex((event) => event.id === next.id);
  if (existsIndex >= 0) {
    const updated = [...events];
    updated[existsIndex] = normalizeRecord(next);
    return sortAndTrim(updated);
  }
  return sortAndTrim([...events, normalizeRecord(next)]);
}

export function sortEvents(events: AgentFeedEventRecord[]) {
  return [...events].sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
}

export function sortAndTrim(events: AgentFeedEventRecord[]) {
  const sorted = sortEvents(events);
  if (sorted.length <= MAX_EVENTS) return sorted;
  return sorted.slice(sorted.length - MAX_EVENTS);
}
