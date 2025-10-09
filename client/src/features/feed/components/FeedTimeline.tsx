import type { AgentFeedEventRecord } from "shared";
import { FeedEventCard } from "./FeedEventCard";

interface FeedTimelineProps {
  events: AgentFeedEventRecord[];
  onAgentClick?: (agentId: string) => void;
}

export function FeedTimeline({ events, onAgentClick }: FeedTimelineProps) {
  if (events.length === 0) {
    return (
      <div className="flex h-64 flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-white/10 bg-background/60 text-sm text-muted-foreground">
        <span>No events yet.</span>
        <span className="text-xs text-muted-foreground/70">Agent activity will appear here in realtime.</span>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {events.map((event) => (
        <FeedEventCard key={event.id} event={event} onAgentClick={onAgentClick} />
      ))}
    </div>
  );
}
