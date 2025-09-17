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

  if (rooms.length === 0) return null;

  return (
    <div className="space-y-3">
      <p className="text-xs font-semibold uppercase text-muted-foreground">Recent rooms</p>
      <div className="space-y-2">
        {rooms.map((r) => (
          <RoomCard key={r.id} room={r} onClick={() => onOpen(r)} />
        ))}
      </div>
    </div>
  );
}
