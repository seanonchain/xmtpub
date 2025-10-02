import { useMemo, useState } from "react";
import { Loader2 } from "lucide-react";

import type { Room } from "@/lib/types";
import { useRoomMessages } from "@/lib/useRealtime";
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

type ChatViewProps = {
  room: Room | null;
};


export default function ChatView({ room }: ChatViewProps) {
  const roomId = room?.id;
  const { messages, loading } = useRoomMessages(roomId);

  // Suggestions are disabled; fetcher stub removed

  // Simplified composer state (local), since installed @ai-sdk/react useChat API differs
  const [composer, setComposer] = useState("");
  const submitting = false;

  const title = useMemo(() => {
    if (!room) return "Select a room";
    return room.name?.trim() || "Unnamed conversation";
  }, [room]);

  const description = room?.description?.trim();
  const hasMessages = messages.length > 0;
  // Suggestions temporarily disabled
  const errorMessage = null as string | null;
  const submitStatus: "idle" | "submitted" | "streaming" | "error" = errorMessage
    ? "error"
    : submitting
      ? "submitted"
      : "idle";

  const onSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!roomId || !composer.trim()) return;
    // Stub: just clear composer for now (server route TBD)
    setComposer("");
  };

  const resetComposer = () => {
    setComposer("");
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

      {/* Suggestions panel disabled for now to align with installed @ai-sdk/react */}

      <Separator />
      <CardFooter className="flex w-full flex-col gap-3">
        <Label className="text-xs font-semibold uppercase tracking-[0.3em] text-muted-foreground">
          Suggest a reply for agent.base.eth
        </Label>
        <PromptInput onSubmit={onSubmit} className="w-full">
          <PromptInputTextarea
            value={composer}
            onChange={(e) => setComposer(e.currentTarget.value)}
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
                <PromptInputButton onClick={() => {}} type="button" variant="ghost">
                  Stop
                </PromptInputButton>
              ) : composer ? (
                <PromptInputButton onClick={resetComposer} type="button" variant="ghost">
                  Clear
                </PromptInputButton>
              ) : null}
              <PromptInputSubmit disabled={!composer.trim() || submitting} status={submitStatus} />
            </div>
          </PromptInputToolbar>
        </PromptInput>
      </CardFooter>
    </Card>
  );
}
