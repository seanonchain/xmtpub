import type { SupabaseClient } from "@supabase/supabase-js";
import type { AgentFeedEventDTO } from "shared";

export type FeedPublisher = ReturnType<typeof createFeedPublisher>;

export function createFeedPublisher(params: {
  supabase: SupabaseClient;
  agentId: string;
  sourceApp?: string;
}) {
  const { supabase, agentId, sourceApp = "xmtp-agent" } = params;

  async function publish(event: Omit<AgentFeedEventDTO, "agentId" | "sourceApp"> & {
    agentId?: string;
    sourceApp?: string;
  }) {
    try {
      const record = {
        agent_id: event.agentId ?? agentId,
        session_id: event.sessionId ?? null,
        actor_type: event.actorType,
        actor_id: event.actorId ?? null,
        source_app: event.sourceApp ?? sourceApp,
        event_type: event.eventType,
        summary: event.summary ?? null,
        payload: event.payload ?? {},
        transcript: event.transcript ?? null,
        artifact_url: event.artifactUrl ?? null,
        deal_id: event.dealId ?? null,
        created_at: event.timestamp ? new Date(event.timestamp).toISOString() : undefined,
      } as const;

      const { error } = await supabase.from("agent_feed_events").insert(record);
      if (error) {
        console.warn("feed publish failed", { message: error.message, event });
      }
    } catch (error) {
      console.warn("feed publish threw", error);
    }
  }

  return { publish };
}
