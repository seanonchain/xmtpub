import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import { useChat, type UIMessage } from "@ai-sdk/react";
import type { ChatTransport } from "ai";
import { useAccount, useWalletClient } from "wagmi";
import type { Address } from "viem";

import type { Room } from "@/lib/types";
import { useRoomMessages } from "@/lib/useRealtime";
import { getXmtpClient } from "@/lib/xmtp";
import { DisplayName } from "./DisplayName";
import { Card, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { Label } from "@/components/ui/label";
import {
  Conversation,
  ConversationContent,
  ConversationScrollButton,
} from "@/components/chat/conversation";
import { Message, MessageAvatar, MessageContent } from "@/components/chat/message";
import { Response } from "@/components/chat/response";
import {
  PromptInput,
  PromptInputButton,
  PromptInputSubmit,
  PromptInputTextarea,
  PromptInputToolbar,
  PromptInputTools,
} from "@/components/chat/prompt-input";

type ChatMessageMetadata = {
  sentAt?: string;
  senderAddress?: string | null;
  senderInboxId?: string;
  pending?: boolean;
  clientMessageId?: string;
  localTimestamp?: string;
  xmtpMessageId?: string | null;
};

type ChatUIMessage = UIMessage<ChatMessageMetadata>;

type PendingMessage = {
  id: string;
  text: string;
  createdAt: number;
};

type ChatViewProps = {
  room: Room | null;
};

const EMPTY_STREAM = () =>
  new ReadableStream({
    start(controller) {
      controller.close();
    },
  });

export default function ChatView({ room }: ChatViewProps) {
  const roomId = room?.id ?? null;
  const conversationId = room?.conversation_id ?? null;
  const { messages: roomMessages, loading } = useRoomMessages(roomId ?? undefined);

  const { address } = useAccount();
  const { data: walletClient } = useWalletClient();
  const normalizedAddress = address?.toLowerCase() ?? null;
  const xmtpEnv = import.meta.env.VITE_XMTP_ENV as string | undefined;

  const [composer, setComposer] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const pendingMessagesRef = useRef<Map<string, PendingMessage>>(new Map());
  const [pendingVersion, setPendingVersion] = useState(0);
  const previousRoomRef = useRef<string | null>(null);

  const transport = useMemo<ChatTransport<ChatUIMessage>>(() => {
    return {
      async sendMessages({ messages, abortSignal }) {
        if (!conversationId) {
          throw new Error("Select a room before sending.");
        }
        if (!walletClient || !address) {
          throw new Error("Connect a wallet to send messages.");
        }

        const lastUserMessage = [...messages].reverse().find((message) => message.role === "user");
        const textPart = lastUserMessage?.parts.find((part) => part.type === "text");
        const content = textPart?.text?.trim();

        if (!content) {
          return EMPTY_STREAM();
        }

        if (abortSignal?.aborted) {
          throw new DOMException("Aborted", "AbortError");
        }

        const client = await getXmtpClient({
          address: address as Address,
          walletClient,
          chainId: walletClient.chain?.id ? BigInt(walletClient.chain.id) : undefined,
          env: xmtpEnv,
        });

        const conversation = await client.conversations.getConversationById(conversationId);
        if (!conversation) {
          throw new Error("XMTP conversation not found for this room.");
        }

        if (abortSignal?.aborted) {
          throw new DOMException("Aborted", "AbortError");
        }

        await conversation.send(content);
        return EMPTY_STREAM();
      },
      async reconnectToStream() {
        return null;
      },
    };
  }, [address, conversationId, walletClient, xmtpEnv]);

  const chatId = conversationId
    ? `room-${conversationId}-${normalizedAddress ?? "anon"}`
    : "room-unselected";

  const {
    messages: chatMessages,
    setMessages,
    sendMessage,
    stop,
    status,
    error: chatError,
    clearError,
  } = useChat<ChatUIMessage>({
    id: chatId,
    messages: [],
    transport,
  });

  useEffect(() => {
    const nextRoom = roomId ?? null;
    if (previousRoomRef.current !== nextRoom) {
      previousRoomRef.current = nextRoom;
      if (pendingMessagesRef.current.size > 0) {
        pendingMessagesRef.current.clear();
        setPendingVersion((value) => value + 1);
      }
      setMessages([]);
      setComposer("");
      setFormError(null);
      clearError?.();
    }
  }, [roomId, setMessages, clearError]);

  const supabaseUiMessages = useMemo<ChatUIMessage[]>(() => {
    return roomMessages
      .filter((message) => Boolean(message.content))
      .map((message) => {
        const senderAddress = message.sender_address?.toLowerCase() ?? null;
        const isUserMessage = senderAddress && normalizedAddress
          ? senderAddress === normalizedAddress
          : false;

        const metadata: ChatMessageMetadata = {
          sentAt: message.sent_at,
          senderAddress: message.sender_address,
          senderInboxId: message.sender_inbox_id,
          xmtpMessageId: message.xmtp_message_id,
        };

        return {
          id: message.id,
          role: isUserMessage ? "user" : "assistant",
          metadata,
          parts: message.content ? [{ type: "text", text: message.content }] : [],
        } satisfies ChatUIMessage;
      });
  }, [roomMessages, normalizedAddress]);

  useEffect(() => {
    if (!roomId) {
      setMessages([]);
      return;
    }

    const pendingEntries = pendingMessagesRef.current;

    if (pendingEntries.size > 0) {
      for (const [pendingId, pending] of Array.from(pendingEntries.entries())) {
        const delivered = supabaseUiMessages.some((uiMessage) => {
          if (uiMessage.role !== "user") return false;
          const textPart = uiMessage.parts.find((part) => part.type === "text");
          return textPart?.text === pending.text;
        });

        if (delivered) {
          pendingEntries.delete(pendingId);
        }
      }
    }

    const pendingUiMessages: ChatUIMessage[] = Array.from(pendingEntries.values()).map(({ id, text, createdAt }) => ({
      id,
      role: "user",
      metadata: {
        pending: true,
        clientMessageId: id,
        senderAddress: address,
        localTimestamp: new Date(createdAt).toISOString(),
      },
      parts: [{ type: "text", text }],
    }));

    const combined = [...supabaseUiMessages, ...pendingUiMessages].sort((a, b) => {
      const aTime = a.metadata?.sentAt ?? a.metadata?.localTimestamp ?? "";
      const bTime = b.metadata?.sentAt ?? b.metadata?.localTimestamp ?? "";
      return aTime.localeCompare(bTime);
    });

    setMessages(combined);
  }, [address, roomId, setMessages, supabaseUiMessages, pendingVersion]);

  const addPendingMessage = useCallback((pending: PendingMessage) => {
    pendingMessagesRef.current.set(pending.id, pending);
    setPendingVersion((value) => value + 1);
  }, []);

  const removePendingMessage = useCallback((id: string) => {
    if (pendingMessagesRef.current.delete(id)) {
      setPendingVersion((value) => value + 1);
    }
  }, []);

  const handleSubmit = useCallback(
    async (event: React.FormEvent<HTMLFormElement>) => {
      event.preventDefault();

      if (!conversationId || !roomId) {
        return;
      }

      const text = composer.trim();
      if (!text) {
        return;
      }

      if (!walletClient || !address) {
        setFormError("Connect a wallet to send messages.");
        return;
      }

      setFormError(null);
      clearError?.();

      const pendingId = typeof crypto !== "undefined" && "randomUUID" in crypto
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
      const createdAt = Date.now();

      addPendingMessage({ id: pendingId, text, createdAt });

      try {
        await sendMessage({
          id: pendingId,
          role: "user",
          metadata: {
            pending: true,
            clientMessageId: pendingId,
            localTimestamp: new Date(createdAt).toISOString(),
            senderAddress: address,
          },
          parts: [{ type: "text", text }],
        });
        setComposer("");
      } catch (error) {
        removePendingMessage(pendingId);
        setFormError((error as Error).message ?? "Failed to send message.");
        setMessages((current) => current.filter((message) => message.id !== pendingId));
      }
    },
    [conversationId, roomId, composer, walletClient, address, clearError, addPendingMessage, sendMessage, removePendingMessage, setMessages],
  );

  const chatErrorMessage = chatError?.message;
  const errorMessage = formError ?? chatErrorMessage ?? null;

  const sending = status === "submitted" || status === "streaming";
  const submitStatus = errorMessage ? "error" : status === "ready" ? "idle" : status;
  const composerDisabled = !roomId || !conversationId || !walletClient || !address || sending;

  const helperText = !address
    ? "Connect a wallet to send messages."
    : !roomId
      ? "Select a room to start chatting."
      : "Enter to send · Shift+Enter for newline";

  const hasMessages = chatMessages.length > 0;

  const title = useMemo(() => {
    if (!room) return "Select a room";
    return room.name?.trim() || "Unnamed conversation";
  }, [room]);

  const description = room?.description?.trim();

  if (!roomId) {
    return (
      <Card className="flex h-full flex-col items-center justify-center border-dashed">
        <CardHeader className="items-center text-center">
          <CardTitle>Select a room</CardTitle>
          <CardDescription>Pick a conversation from the sidebar to view its transcript.</CardDescription>
        </CardHeader>
      </Card>
    );
  }

  return (
    <Card className="flex h-full flex-col">
      <CardHeader>
        <CardTitle className="text-xl font-semibold">{title}</CardTitle>
        {description ? <CardDescription>{description}</CardDescription> : null}
      </CardHeader>
      <Separator />
      <Conversation className="flex-1">
        <ConversationContent className="space-y-4">
          {loading && !hasMessages ? (
            <div className="flex items-center justify-center gap-2 py-10 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              Loading conversation…
            </div>
          ) : hasMessages ? (
            chatMessages.map((message) => {
              const metadata = message.metadata ?? {};
              const isUserMessage = message.role === "user";
              const textContent = message.parts
                .filter((part) => part.type === "text")
                .map((part) => (part.type === "text" ? part.text : ""))
                .filter(Boolean)
                .join("\n");

              if (!textContent) {
                return null;
              }

              const timestampIso = metadata.sentAt ?? metadata.localTimestamp;
              const timestamp = timestampIso ? new Date(timestampIso) : null;
              const pending = Boolean(metadata.pending);

              const messageKey = message.id ?? metadata.clientMessageId ?? `${metadata.localTimestamp ?? textContent}`;

              const senderAddress = metadata.senderAddress ?? (isUserMessage ? address ?? null : null);
              const fallback = senderAddress
                ? senderAddress.slice(2, 4).toUpperCase()
                : metadata.senderInboxId?.slice(0, 2)?.toUpperCase() ?? (isUserMessage ? "You" : "AI");

              const timeLabel = pending
                ? "Sending…"
                : timestamp
                  ? timestamp.toLocaleString()
                  : undefined;

              return (
                <Message from={isUserMessage ? "user" : "assistant"} key={messageKey}>
                  <MessageAvatar name={fallback} />
                  <MessageContent>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                      {isUserMessage ? (
                        <span className="font-medium text-sky-500">You</span>
                      ) : (
                        <DisplayName address={senderAddress ?? undefined} />
                      )}
                      {timeLabel ? <time dateTime={timestamp?.toISOString()}>{timeLabel}</time> : null}
                    </div>
                    <Response>{textContent}</Response>
                    {pending ? (
                      <span className="text-xs italic text-muted-foreground">Sending via XMTP…</span>
                    ) : null}
                  </MessageContent>
                </Message>
              );
            })
          ) : (
            <div className="rounded-lg border border-dashed border-border/80 bg-muted/40 p-10 text-center text-sm text-muted-foreground">
              No messages yet. Once the XMTP agent syncs this conversation, the transcript will appear here.
            </div>
          )}
        </ConversationContent>
        <ConversationScrollButton />
      </Conversation>

      <Separator />
      <CardFooter className="flex w-full flex-col gap-3">
        <Label className="text-xs font-semibold uppercase tracking-[0.3em] text-muted-foreground">
          Send a message to this room
        </Label>
        <PromptInput onSubmit={handleSubmit} className="w-full">
          <PromptInputTextarea
            value={composer}
            onChange={(event) => {
              if (formError) {
                setFormError(null);
              }
              if (chatError) {
                clearError?.();
              }
              setComposer(event.currentTarget.value);
            }}
            placeholder={composerDisabled ? helperText : "Draft a reply or question for this room…"}
            disabled={composerDisabled}
          />
          <PromptInputToolbar>
            <PromptInputTools>
              {errorMessage ? (
                <span className="px-3 text-xs text-destructive">{errorMessage}</span>
              ) : (
                <span className="px-3 text-xs text-muted-foreground">{helperText}</span>
              )}
            </PromptInputTools>
            <div className="flex items-center gap-1 pr-1">
              {sending ? (
                <PromptInputButton onClick={() => stop()} type="button" variant="ghost">
                  Stop
                </PromptInputButton>
              ) : composer ? (
                <PromptInputButton onClick={() => setComposer("")} type="button" variant="ghost">
                  Clear
                </PromptInputButton>
              ) : null}
              <PromptInputSubmit disabled={composerDisabled || !composer.trim()} status={submitStatus} />
            </div>
          </PromptInputToolbar>
        </PromptInput>
      </CardFooter>
    </Card>
  );
}
