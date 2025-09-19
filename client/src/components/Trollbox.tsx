import { useState } from "react";
import { MessageCircleDashed } from "lucide-react";
import { useTrollboxRealtime } from "../lib/useRealtime";
import { useAccount } from "wagmi";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { apiFetch } from "@/lib/api";
import { useDisplayName } from "@/lib/name";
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

export default function Trollbox() {
  const { messages } = useTrollboxRealtime();
  const { address } = useAccount();
  const { name: displayName, resolved: resolvedName } = useDisplayName(address);
  const [value, setValue] = useState("");

  const disabled = !address || !value.trim();

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (disabled) return;

    const baseName = resolvedName?.endsWith(".base.eth") ? resolvedName : undefined;
    const ensName =
      resolvedName && !resolvedName.endsWith(".base.eth") && resolvedName.endsWith(".eth")
        ? resolvedName
        : undefined;

    const payload = {
      message: value.trim(),
      basename: baseName ?? undefined,
      ens_name: ensName ?? undefined,
    };

    try {
      const res = await apiFetch("/api/trollbox", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error(await res.text());
      setValue("");
    } catch (err) {
      alert("Failed to send: " + (err as Error).message);
    }
  }

  return (
    <Card className="flex h-full flex-col rounded-none border-0 bg-background">
      <CardHeader className="flex flex-col space-y-2 border-b pb-4">
        <div className="flex items-center gap-2 text-muted-foreground">
          <MessageCircleDashed className="h-4 w-4" />
          <CardTitle className="text-sm font-semibold uppercase tracking-[0.3em] text-muted-foreground">
            Trollbox
          </CardTitle>
        </div>
        <p className="text-xs text-muted-foreground">
          Open chat for everyone connected with a wallet. Messages are public and stored in Supabase.
        </p>
      </CardHeader>
      <Conversation className="flex-1">
        <ConversationContent className="space-y-3">
          {messages.length === 0 ? (
            <div className="rounded-lg border border-dashed border-border/80 bg-muted/40 p-10 text-center text-sm text-muted-foreground">
              No messages yet. Sign a message with your wallet to kick things off.
            </div>
          ) : (
            messages.map((m) => {
              const name = shortName(m.basename ?? m.ens_name ?? m.sender_address);
              const timestamp = new Date(m.created_at);
              return (
                <Message from="assistant" key={m.id}>
                  <MessageAvatar name={name.slice(0, 2)} />
                  <MessageContent>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                      <span className="font-medium text-sky-500">{name}</span>
                      <time dateTime={timestamp.toISOString()}>{timestamp.toLocaleString()}</time>
                    </div>
                    <Response>{m.content}</Response>
                  </MessageContent>
                </Message>
              );
            })
          )}
        </ConversationContent>
        <ConversationScrollButton />
      </Conversation>
      <Separator />
      <PromptInput onSubmit={submit} className="space-y-0 border-0 p-4 shadow-none">
        <PromptInputTextarea
          placeholder={address ? "Say something constructive." : "Connect a wallet to post in Trollbox"}
          value={value}
          onChange={(event) => setValue(event.target.value)}
          disabled={!address}
        />
        <PromptInputToolbar>
          <PromptInputTools>
            <span className="px-3 text-xs text-muted-foreground">
              {address ? `Signed in as ${displayName}` : "Wallet signature required before posting."}
            </span>
          </PromptInputTools>
          <div className="flex items-center gap-1 pr-1">
            {value ? (
              <PromptInputButton onClick={() => setValue("")} type="button" variant="ghost">
                Clear
              </PromptInputButton>
            ) : null}
            <PromptInputSubmit disabled={disabled} status="idle">
              Send
            </PromptInputSubmit>
          </div>
        </PromptInputToolbar>
      </PromptInput>
    </Card>
  );
}

function shortName(s: string | null | undefined) {
  if (!s) return "anon";
  if (s.startsWith("0x") && s.length === 42) return `0x...${s.slice(-4)}`;
  return s;
}
