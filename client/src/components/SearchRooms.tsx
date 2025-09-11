import { useEffect, useState } from "react";
import { searchRooms } from "../lib/search";
import { RoomCard } from "./RoomCard";
import type { Room } from "../lib/types";

export default function SearchRooms({ onOpen }: { onOpen: (room: Room) => void }) {
  const [q, setQ] = useState("");
  const [results, setResults] = useState<Room[]>([]);
  const debounced = useDebounce(q, 250);

  useEffect(() => {
    (async () => {
      if (!debounced) return setResults([]);
      const data = await searchRooms(debounced);
      setResults(data);
    })();
  }, [debounced]);

  return (
    <div>
      <div className="searchbar">
        <input
          placeholder="Search by room name, member name, wallet address, or XMTP inbox ID"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      </div>
      <div className="scroller" style={{ height: "calc(50vh - 56px)" }}>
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

