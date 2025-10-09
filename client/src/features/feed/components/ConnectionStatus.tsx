import type { ConnectionState } from "../hooks/useFeedEvents";

interface ConnectionStatusProps {
  state: ConnectionState;
}

export function ConnectionStatus({ state }: ConnectionStatusProps) {
  const statusMap: Record<ConnectionState, { label: string; className: string }> = {
    connecting: { label: "Connecting", className: "bg-yellow-500" },
    open: { label: "Live", className: "bg-emerald-500" },
    closed: { label: "Disconnected", className: "bg-red-500" },
  };
  const status = statusMap[state];

  return (
    <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-background/70 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
      <span className={`h-2 w-2 rounded-full ${status.className}`} />
      {status.label}
    </div>
  );
}
