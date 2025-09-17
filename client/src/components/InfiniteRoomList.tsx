import React, { useRef } from "react";
import { useInfiniteRooms } from "../lib/useInfiniteRooms";
import { RoomCard } from "./RoomCard";
import type { Room } from "../lib/types";

export default function InfiniteRoomList({ onOpen }: { onOpen: (room: Room) => void }) {
  const { rooms, hasMore, loadMore } = useInfiniteRooms();
  const sentinel = useRef<HTMLDivElement | null>(null);

  React.useEffect(() => {
    if (!sentinel.current) return;
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting) && hasMore) loadMore();
    });
    io.observe(sentinel.current);
    return () => io.disconnect();
  }, [hasMore, loadMore]);

  return (
    <div className="space-y-3">
      <p className="text-xs font-semibold uppercase text-muted-foreground">All rooms</p>
      <div className="space-y-2">
        {rooms.map((r) => (
          <RoomCard key={r.id} room={r} onClick={() => onOpen(r)} />
        ))}
        <div ref={sentinel} className="h-4" />
      </div>
    </div>
  );
}
