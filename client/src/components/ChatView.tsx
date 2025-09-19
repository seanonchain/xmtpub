import { useMemo } from "react";
import { Loader2, Sparkles } from "lucide-react";
import { useChat } from "@ai-sdk/react";

import type { Room } from "@/lib/types";
import { useRoomMessages } from "@/lib/useRealtime";
import { DisplayName } from "./DisplayName";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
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

type ChatViewProps = {
  room: Room | null;
};

type SuggestionRequestPayload = {
  messages?: Array<{ role?: string; content?: unknown }>;
};

export default function ChatView({ room }: ChatViewProps) {
  const roomId = room?.id;
  const { messages, loading } = useRoomMessages(roomId);

  const fetcher = useMemo(() => {
    const handler = (async (_input: RequestInfo, init?: RequestInit) => {
      const encoder = new TextEncoder();

      let payload: SuggestionRequestPayload | undefined;
      if (typeof init?.body === "string") {
        try {
          const parsed = JSON.parse(init.body);
          if (parsed && typeof parsed === "object") {
            payload = parsed as SuggestionRequestPayload;
          }
        } catch (error) {
          console.warn("ChatView fetcher failed to parse payload", error);
        }
      }

      const userMessages = Array.isArray(payload?.messages) ? payload.messages : undefined;

      let latestUserMessage: string | undefined;
      if (userMessages) {
        for (let i = userMessages.length - 1; i >= 0; i -= 1) {
          const entry = userMessages[i];
          if (entry?.role === "user" && typeof entry.content === "string") {
            latestUserMessage = entry.content;
            break;
          }
        }
      }

      const trimmed = latestUserMessage?.trim();
      const sanitized = trimmed ? trimmed.replace(/\s+/g, " ") : undefined;
      const summary = sanitized ? sanitized.slice(0, 180) : "";
      const acknowledgment = sanitized
        ? `Suggestion queued for agent.base.eth. We'll relay: "${summary}${
            sanitized.length > 180 ? "…" : ""
          }"`
        : "Suggestion queued for agent.base.eth.";
      const finish = JSON.stringify({ finishReason: "stop", usage: { promptTokens: 0, completionTokens: 0 } });

      const stream = new globalThis.ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(encoder.encode(`0:${acknowledgment}\n`));
          controller.enqueue(encoder.encode(`d:${finish}\n`));
          controller.close();
        },
      });

      return new globalThis.Response(stream, {
        status: 200,
        headers: {
          "Content-Type": "text/event-stream",
          "Cache-Control": "no-cache",
        },
      });
    }) as typeof fetch;

    if (typeof fetch.preconnect === "function") {
      handler.preconnect = fetch.preconnect.bind(fetch);
    } else {
      handler.preconnect = async () => {};
    }

    return handler;
  }, []);

  const {
    messages: suggestions,
    input,
    handleInputChange,
    handleSubmit,
    isLoading: submitting,
    error,
    setInput,
    stop,
  } = useChat({
    api: "/api/agent-suggestions",
    id: roomId ? `room-${roomId}` : undefined,
    body: { roomId, roomName: room?.name ?? null },
    fetch: fetcher,
  });

  const safeInput = typeof input === "string" ? input : "";

  const title = useMemo(() => {
    if (!room) return "Select a room";
    return room.name?.trim() || "Unnamed conversation";
  }, [room]);

  const description = room?.description?.trim();
  const hasMessages = messages.length > 0;
  const hasSuggestions = suggestions.length > 0;
  const errorMessage = error ? (error instanceof Error ? error.message : String(error)) : null;
  const submitStatus: "idle" | "submitted" | "streaming" | "error" = errorMessage
    ? "error"
    : submitting
      ? "submitted"
      : "idle";

  const onSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!roomId || !safeInput.trim()) return;
    handleSubmit(event);
  };

  const resetComposer = () => {
    stop();
    setInput("");
  };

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
          {loading ? (
            <div className="flex items-center justify-center gap-2 py-10 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              Loading conversation…
            </div>
          ) : hasMessages ? (
            messages.map((message) => {
              const fallback =
                message.sender_address?.slice(2, 4).toUpperCase() ??
                message.sender_inbox_id.slice(0, 2).toUpperCase();
              const timestamp = new Date(message.sent_at);

              return (
                <Message from="assistant" key={message.id}>
                  <MessageAvatar name={fallback} />
                  <MessageContent>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                      <DisplayName address={message.sender_address ?? undefined} />
                      <time dateTime={timestamp.toISOString()}>{timestamp.toLocaleString()}</time>
                    </div>
                    {message.content ? <Response>{message.content}</Response> : null}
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

      {hasSuggestions ? (
        <>
          <Separator />
          <CardContent className="space-y-3">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.3em] text-muted-foreground">
              <Sparkles className="h-3.5 w-3.5" />
              Suggestions sent to agent.base.eth
            </div>
            <div className="space-y-3">
              {suggestions.map((message) => (
                <div
                  key={message.id}
                  className={cn("flex", message.role === "user" ? "justify-end" : "justify-start")}
                >
                  <div
                    className={cn(
                      "max-w-[70%] rounded-lg border px-3 py-2 text-sm shadow-sm",
                      message.role === "user"
                        ? "border-primary/20 bg-primary text-primary-foreground"
                        : "border-border bg-muted text-foreground",
                    )}
                  >
                    <Response>{message.content}</Response>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </>
      ) : null}

      <Separator />
      <CardFooter className="flex w-full flex-col gap-3">
        <Label className="text-xs font-semibold uppercase tracking-[0.3em] text-muted-foreground">
          Suggest a reply for agent.base.eth
        </Label>
        <PromptInput onSubmit={onSubmit} className="w-full">
          <PromptInputTextarea
            value={safeInput}
            onChange={handleInputChange}
            placeholder="Draft a reply or question for this room…"
            disabled={!roomId || submitting}
          />
          <PromptInputToolbar>
            <PromptInputTools>
              {errorMessage ? (
                <span className="px-3 text-xs text-destructive">{errorMessage}</span>
              ) : (
                <span className="px-3 text-xs text-muted-foreground">Enter to send · Shift+Enter for newline</span>
              )}
            </PromptInputTools>
            <div className="flex items-center gap-1 pr-1">
              {submitting ? (
                <PromptInputButton onClick={() => stop()} type="button" variant="ghost">
                  Stop
                </PromptInputButton>
              ) : safeInput ? (
                <PromptInputButton onClick={resetComposer} type="button" variant="ghost">
                  Clear
                </PromptInputButton>
              ) : null}
              <PromptInputSubmit disabled={!safeInput.trim() || submitting} status={submitStatus} />
            </div>
          </PromptInputToolbar>
        </PromptInput>
      </CardFooter>
    </Card>
  );
}
