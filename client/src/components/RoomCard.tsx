import type { Room } from "../lib/types";

export function RoomCard({ room, onClick }: { room: Room; onClick?: () => void }) {
  const last = room.last_message_at
    ? new Date(room.last_message_at).toLocaleString()
    : "Awaiting first activity";
  const subtitle = room.description?.trim() || `XMTP · ${truncate(room.conversation_id)}`;

  return (
    <button
      type="button"
      onClick={onClick}
      className="w-full rounded-lg border border-border bg-card p-4 text-left shadow-sm transition hover:border-primary/40 hover:shadow"
    >
      <div className="flex items-center justify-between gap-3">
        <span className="text-sm font-semibold text-foreground">
          {room.name?.trim() || "Untitled room"}
        </span>
        <span className="text-[11px] font-medium uppercase tracking-[0.25em] text-muted-foreground">
          {last}
        </span>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">{subtitle}</p>
    </button>
  );
}

function truncate(value: string, length = 10) {
  if (value.length <= length) return value;
  const head = value.slice(0, Math.max(4, Math.floor(length / 2)));
  const tail = value.slice(-Math.max(4, Math.floor(length / 2)));
  return `${head}…${tail}`;
}
