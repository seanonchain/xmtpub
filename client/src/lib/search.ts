import { supabase } from "./supabase";
import type { Room } from "./types";

export async function searchRooms(q: string): Promise<Room[]> {
  const query = q.trim();
  if (!query) return [];

  // Try FTS over materialized view if present
  const fts = await supabase
    .from("room_search_index")
    .select("room_id, name")
    .textSearch("document", query, { type: "websearch" });

  if (!fts.error && fts.data && fts.data.length >= 0) {
    const ids = fts.data.map((r: any) => r.room_id);
    if (ids.length === 0) return [];
    const { data } = await supabase
      .from("rooms")
      .select("*")
      .in("id", ids)
      .order("last_message_at", { ascending: false })
      .limit(100);
    return (data ?? []) as Room[];
  }

  // Fallback: simple ILIKE on name
  const { data } = await supabase
    .from("rooms")
    .select("*")
    .or(`name.ilike.%${query}%`)
    .order("last_message_at", { ascending: false })
    .limit(100);

  return (data ?? []) as Room[];
}

