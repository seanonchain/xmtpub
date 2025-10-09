import { useCallback, useEffect, useState } from "react";
import { supabase } from "./supabase";
import type { Message, TrollboxMessage } from "./types";

const MAX_ROOM_MESSAGES = 500;
const MAX_TROLLBOX_MESSAGES = 400;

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

      const initialMessages = (data ?? []).reverse();
      setMessages(
        initialMessages.length > MAX_ROOM_MESSAGES
          ? initialMessages.slice(initialMessages.length - MAX_ROOM_MESSAGES)
          : initialMessages,
      );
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
          setMessages((prev) => {
            const next = [...prev, m];
            return next.length > MAX_ROOM_MESSAGES
              ? next.slice(next.length - MAX_ROOM_MESSAGES)
              : next;
          });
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
      const initialMessages = ((data ?? []) as TrollboxMessage[]).reverse();
      setMessages(
        initialMessages.length > MAX_TROLLBOX_MESSAGES
          ? initialMessages.slice(initialMessages.length - MAX_TROLLBOX_MESSAGES)
          : initialMessages,
      );
    })();

    const channel = supabase
      .channel("trollbox")
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "trollbox_messages" },
        (payload) => {
          setMessages((prev) => {
            const next = [...prev, payload.new as TrollboxMessage];
            return next.length > MAX_TROLLBOX_MESSAGES
              ? next.slice(next.length - MAX_TROLLBOX_MESSAGES)
              : next;
          });
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  return { messages };
}
