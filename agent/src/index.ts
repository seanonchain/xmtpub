import { Client, type XmtpEnv } from "@xmtp/node-sdk";
import { openai } from "@ai-sdk/openai";
import { streamText, stepCountIs } from "ai";
import { createSigner, getEncryptionKeyFromHex } from "@helpers/client";
import { loadEnv } from "./env";
import { serverSupabase } from "./supabase";
import { tools as buildTools } from "./tools";

async function main() {
  const env = loadEnv();

  // Supabase (service role) for persistence
  const supabase = serverSupabase(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY);

  // XMTP client
  const signer = createSigner(env.WALLET_KEY as `0x${string}`);
  const dbKey = getEncryptionKeyFromHex(env.DB_ENCRYPTION_KEY);
  const client = await Client.create(signer, {
    dbEncryptionKey: dbKey,
    env: env.XMTP_ENV as XmtpEnv,
  });

  console.log(`agent inbox: ${client.inboxId}`);
  await client.conversations.sync();
  const stream = await client.conversations.streamAllMessages();

  // Toolset bound to current XMTP client
  const tools = buildTools(client);

  for await (const msg of stream) {
    try {
      // Filter self and non-text
      if (msg.senderInboxId.toLowerCase() === client.inboxId.toLowerCase()) continue;
      if (msg.contentType?.typeId !== "text") continue;

      const content = String(msg.content ?? "");

      // Simple routing: only act on DMs or mentions of the agent handle
      const isDmOrMention = true; // TODO: narrow with conversation type and mentions
      if (!isDmOrMention) continue;

      const result = await streamText({
        model: openai("gpt-5-mini"),
        tools,
        stopWhen: stepCountIs(5),
        prompt: `You are an XMTP group assistant. When appropriate, call tools to manage groups. User said: ${content}`,
        onStepFinish({ toolCalls, toolResults }) {
          if (toolCalls.length > 0) console.log("toolCalls:", toolCalls.map(t => t.toolName));
          if (toolResults.length > 0) console.log("toolResults count:", toolResults.length);
        },
      });

      const text = await result.text;
      const conv = await client.conversations.getConversationById(msg.conversationId);
      if (conv && text) await conv.send(text.slice(0, 2000));

      // Persist original message minimally (room and message insert)
      await supabase.from("messages").insert({
        room_id: null, // TODO: resolve to rooms.id via conversation mapping
        xmtp_message_id: msg.id,
        sender_inbox_id: msg.senderInboxId,
        sender_address: null, // optional: resolve via preferences.inboxStateFromInboxIds
        content_type: msg.contentType?.typeId ?? "text",
        content: content,
        sent_at: msg.sentAt?.toISOString?.() ?? new Date().toISOString(),
      });
    } catch (error: unknown) {
      const err = error instanceof Error ? error.message : String(error);
      console.error("agent error:", err);
    }
  }
}

// Start when run directly under Bun/Node
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

