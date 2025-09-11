import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import type { Room } from "../lib/types";
import { RoomCard } from "./RoomCard";

export default function RecentRooms({ onOpen }: { onOpen: (room: Room) => void }) {
  const [rooms, setRooms] = useState<Room[]>([]);

  useEffect(() => {
    (async () => {
      const { data } = await supabase
        .from("rooms")
        .select("*")
        .order("last_message_at", { ascending: false })
        .limit(3);
      setRooms(data ?? []);
    })();
  }, []);

  return (
    <div>
      <div className="section-title" style={{ padding: "12px 16px" }}>
        Recent rooms
      </div>
      <div>
        {rooms.map((r) => (
          <RoomCard key={r.id} room={r} onClick={() => onOpen(r)} />
        ))}
      </div>
    </div>
  );
}

