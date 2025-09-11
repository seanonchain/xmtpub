import { useEffect, useState } from "react";
import { supabase } from "./supabase";
import type { Message } from "./types";

export function useRoomMessages(roomId?: string) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [loading, setLoading] = useState(false);

  async function loadInitial() {
    if (!roomId) return;
    setLoading(true);
    const { data } = await supabase
      .from("messages")
      .select("*")
      .eq("room_id", roomId)
      .order("sent_at", { ascending: false })
      .limit(100);
    setMessages((data ?? []).reverse());
    setLoading(false);
  }

  useEffect(() => {
    loadInitial();
    if (!roomId) return;

    const channel = supabase
      .channel(`messages_${roomId}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "messages", filter: `room_id=eq.${roomId}` },
        (payload) => {
          const m = payload.new as Message;
          setMessages((prev) => [...prev, m]);
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [roomId]);

  return { messages, loading };
}

export function useTrollboxRealtime() {
  const [messages, setMessages] = useState<any[]>([]);

  useEffect(() => {
    (async () => {
      const { data } = await supabase
        .from("trollbox_messages")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(200);
      setMessages((data ?? []).reverse());
    })();

    const channel = supabase
      .channel("trollbox")
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "trollbox_messages" },
        (payload) => {
          setMessages((prev) => [...prev, payload.new]);
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  return { messages };
}

