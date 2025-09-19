import { useEffect, useState } from "react";
import { searchRooms } from "../lib/search";
import { RoomCard } from "./RoomCard";
import { Input } from "@/components/ui/input";
import type { Room } from "../lib/types";

export default function SearchRooms({ onOpen }: { onOpen: (room: Room) => void }) {
  const [q, setQ] = useState("");
  const [results, setResults] = useState<Room[]>([]);
  const debounced = useDebounce(q, 250);

  useEffect(() => {
    if (!debounced) {
      setResults([]);
      return;
    }

    let cancelled = false;
    const run = async () => {
      try {
        const data = await searchRooms(debounced);
        if (!cancelled) setResults(data);
      } catch (error) {
        if (!cancelled) {
          console.error("Room search failed", error);
          setResults([]);
        }
      }
    };

    void run();

    return () => {
      cancelled = true;
    };
  }, [debounced]);

  return (
    <div className="space-y-3">
      <Input
        placeholder="Search by room name, member name, wallet address, or XMTP inbox ID"
        value={q}
        onChange={(e) => setQ(e.target.value)}
      />
      <div className="space-y-2">
        {results.map((r) => (
          <RoomCard key={r.id} room={r} onClick={() => onOpen(r)} />
        ))}
      </div>
    </div>
  );
}

function useDebounce<T>(value: T, delay: number) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), delay);
    return () => clearTimeout(t);
  }, [value, delay]);
  return v;
}
