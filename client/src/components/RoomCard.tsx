import type { Room } from "../lib/types";

export function RoomCard({ room, onClick }: { room: Room; onClick?: () => void }) {
  return (
    <div className="card" onClick={onClick} role="button">
      <div className="section-title">{room.name ?? "Untitled group"}</div>
      <div style={{ color: "#8a94a6", fontSize: 12 }}>
        {room.last_message_at ? new Date(room.last_message_at).toLocaleString() : "—"}
      </div>
    </div>
  );
}

