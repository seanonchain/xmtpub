import { useRoomMessages } from "../lib/useRealtime";
import { DisplayName } from "./DisplayName";

export default function ChatView({ roomId }: { roomId?: string }) {
  const { messages, loading } = useRoomMessages(roomId);

  if (!roomId) return <div style={{ padding: 16 }}>Select a room</div>;
  if (loading) return <div style={{ padding: 16 }}>Loading…</div>;

  return (
    <div className="scroller">
      {messages.map((m) => (
        <div key={m.id} className="msg">
          <div className="meta">
            <DisplayName address={m.sender_address ?? undefined} /> · {new Date(m.sent_at).toLocaleString()}
          </div>
          <div className="content">{m.content}</div>
        </div>
      ))}
    </div>
  );
}

