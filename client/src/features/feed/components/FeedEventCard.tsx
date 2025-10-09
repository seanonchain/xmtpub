import { formatDistanceToNow } from "date-fns";
import type { AgentFeedEventRecord } from "shared";
import { Badge } from "@/components/ui/badge";

interface FeedEventCardProps {
  event: AgentFeedEventRecord;
  onAgentClick?: (agentId: string) => void;
}

export function FeedEventCard({ event, onAgentClick }: FeedEventCardProps) {
  const timestamp = event.createdAt || event.timestamp;
  const relative = timestamp ? formatDistanceToNow(new Date(timestamp), { addSuffix: true }) : "";
  const payloadEntries = Object.entries(event.payload ?? {});

  return (
    <article className="group relative rounded-xl border border-white/10 bg-background/80 p-4 shadow-md backdrop-blur transition hover:border-primary/50 hover:shadow-lg">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs uppercase tracking-wide text-muted-foreground">
          <span>{relative}</span>
          <span className="inline-flex items-center gap-1">
            <span className="h-1 w-1 rounded-full bg-primary" />
            {event.sourceApp}
          </span>
        </div>
        <Badge variant="secondary" className="text-[10px] uppercase tracking-wide">
          {event.eventType}
        </Badge>
      </div>
      <div className="mt-3 space-y-2">
        <div className="text-sm font-semibold text-foreground">
          <button
            type="button"
            className="underline-offset-2 hover:underline"
            onClick={() => onAgentClick?.(event.agentId)}
          >
            {event.agentId}
          </button>{" "}
          <span className="text-muted-foreground">as {event.actorType}</span>
        </div>
        {event.summary ? (
          <p className="text-sm text-foreground/80">{event.summary}</p>
        ) : null}
        {event.transcript ? (
          <pre className="max-h-40 overflow-auto rounded-md border border-white/10 bg-background/70 p-2 text-xs text-muted-foreground">
            {event.transcript}
          </pre>
        ) : null}
        {payloadEntries.length > 0 ? (
          <div className="rounded-md border border-white/5 bg-background/60 p-2 text-xs text-muted-foreground">
            <dl className="grid grid-cols-2 gap-1">
              {payloadEntries.slice(0, 6).map(([key, value]) => (
                <div key={key} className="truncate">
                  <dt className="font-semibold text-foreground/70">{key}</dt>
                  <dd className="truncate text-foreground/60">
                    {typeof value === "string" ? value : JSON.stringify(value)}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        ) : null}
      </div>
      {event.artifactUrl ? (
        <a
          href={event.artifactUrl}
          target="_blank"
          rel="noreferrer"
          className="mt-3 inline-flex text-xs text-primary hover:underline"
        >
          View Artifact
        </a>
      ) : null}
    </article>
  );
}
