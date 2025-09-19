import { useCallback, useEffect, useState } from "react";
import { supabase } from "./supabase";
import type { Message, TrollboxMessage } from "./types";

export function useRoomMessages(roomId?: string) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [loading, setLoading] = useState(false);

  const loadInitial = useCallback(async () => {
    if (!roomId) {
      setMessages([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      const { data, error } = await supabase
        .from("messages")
        .select("*")
        .eq("room_id", roomId)
        .order("sent_at", { ascending: false })
        .limit(100);

      if (error) {
        console.error("Failed to load room messages", error.message);
        setMessages([]);
        return;
      }

      setMessages((data ?? []).reverse());
    } catch (error) {
      console.error("Unexpected error loading room messages", error);
      setMessages([]);
    } finally {
      setLoading(false);
    }
  }, [roomId]);

  useEffect(() => {
    void loadInitial();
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
  }, [loadInitial, roomId]);

  return { messages, loading };
}

export function useTrollboxRealtime() {
  const [messages, setMessages] = useState<TrollboxMessage[]>([]);

  useEffect(() => {
    (async () => {
      const { data } = await supabase
        .from("trollbox_messages")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(200);
      setMessages(((data ?? []) as TrollboxMessage[]).reverse());
    })();

    const channel = supabase
      .channel("trollbox")
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "trollbox_messages" },
        (payload) => {
          setMessages((prev) => [...prev, payload.new as TrollboxMessage]);
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  return { messages };
}
