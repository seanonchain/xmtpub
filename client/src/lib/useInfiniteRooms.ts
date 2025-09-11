import { useEffect, useRef, useState } from "react";
import { supabase } from "./supabase";
import type { Room } from "./types";

const PAGE = 30;

export function useInfiniteRooms() {
  const [rooms, setRooms] = useState<Room[]>([]);
  const [hasMore, setHasMore] = useState(true);
  const pageRef = useRef(0);

  async function load(next = false) {
    const page = next ? pageRef.current + 1 : 0;
    const from = page * PAGE;
    const to = from + PAGE - 1;
    const { data } = await supabase
      .from("rooms")
      .select("*")
      .order("last_message_at", { ascending: false })
      .range(from, to);

    if (!data) return;
    if (next) setRooms((prev) => [...prev, ...data]);
    else setRooms(data);

    pageRef.current = page;
    setHasMore((data ?? []).length === PAGE);
  }

  useEffect(() => {
    load(false);
    const channel = supabase
      .channel("rooms_changes")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "rooms" },
        () => load(false)
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  return { rooms, hasMore, loadMore: () => load(true) };
}

