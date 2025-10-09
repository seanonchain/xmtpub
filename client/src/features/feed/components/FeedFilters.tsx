import { FEED_EVENT_TYPES } from "shared";

export interface FeedFiltersValue {
  agentId: string;
  eventType: string;
}

interface FeedFiltersProps {
  options: {
    agents: string[];
    eventTypes: string[];
    sources: string[];
  };
  value: FeedFiltersValue;
  onChange: (value: FeedFiltersValue) => void;
  agentSelectDisabled?: boolean;
}

export function FeedFilters({ options, value, onChange, agentSelectDisabled = false }: FeedFiltersProps) {
  return (
    <div className="flex flex-wrap items-end gap-3 rounded-xl border border-white/10 bg-background/70 p-4 shadow-lg backdrop-blur">
      <div className="flex flex-col gap-1">
        <label className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Agent</label>
        <select
          className="rounded-md border border-white/15 bg-background/90 px-3 py-2 text-sm"
          value={value.agentId}
          disabled={agentSelectDisabled}
          onChange={(event) => onChange({ ...value, agentId: event.target.value })}
        >
          <option value="">All agents</option>
          {options.agents.map((agent) => (
            <option key={agent} value={agent}>
              {agent}
            </option>
          ))}
        </select>
      </div>
      <div className="flex flex-col gap-1">
        <label className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Event Type</label>
        <select
          className="rounded-md border border-white/15 bg-background/90 px-3 py-2 text-sm"
          value={value.eventType}
          onChange={(event) => onChange({ ...value, eventType: event.target.value })}
        >
          <option value="">All events</option>
          {(options.eventTypes.length > 0 ? options.eventTypes : FEED_EVENT_TYPES).map((type) => (
            <option key={type} value={type}>
              {type}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}
