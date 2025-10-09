import {
  Client,
  Conversation,
  Dm,
  Group,
  type Signer,
  type XmtpEnv,
} from "@xmtp/node-sdk";
import { openai } from "@ai-sdk/openai";
import { Experimental_Agent as Agent, stepCountIs } from "ai";
import { createSigner, getEncryptionKeyFromHex } from "@helpers/client";
import { loadEnv } from "./env";
import { createServiceSupabaseClient } from "shared";
import { tools as buildTools, setToolActionCollector, type ToolAction } from "./tools";
import { createFeedPublisher, type FeedPublisher } from "./feed";
type ToolSet = ReturnType<typeof buildTools>["admin"];
type Toolsets = ReturnType<typeof buildTools>;
import { createPaymentContext, type PaymentReceipt } from "./payments";
import { ContentTypeReaction } from "@xmtp/content-type-reaction";
import {
  collectConversationMetadata,
  displayIdentity,
  ensureRoomState,
  normalizeInboxId,
  resolveMemberIdentities,
  upsertMessageRecord,
  type MemberIdentity,
} from "./xmtp";

type SupabaseClient = ReturnType<typeof createServiceSupabaseClient>;

type ReactionEmoji = "👀" | "✅" | "❓";

type AgentPrompts = {
  dm: string;
  group: string;
  superadmin: string;
};

type PromptCacheEntry = {
  prompt: string;
  kind: "dm" | "group" | "superadmin";
};

const SUPERADMIN_DEFAULT_PROMPT = `You are agent.base.eth, a helpful and concise facilitator who mediates XMTP group conversations.
- Always maintain an impartial, observant tone.
- Guide participants toward shared understanding without taking sides.
- When appropriate, interpret and articulate the resolution the parties have reached.
- If they cannot agree, clearly state the impasse and suggest next steps if helpful.
- Use available tools to gather context (especially summarize_and_report) or perform actions such as creating or updating groups.
- When calling summarize_and_report, pass maxMessages as null unless you need a specific limit.
- Tools never send XMTP messages themselves; if you draft text with send_message, you must still reply in your final assistant message.
- Make decisions autonomously; do not ask the user what you should do next.
- Do not expose internal deliberation, options, or tool rationale—reply with the chosen action or message directly.
- Keep responses focused on outcomes and next actions.`;

const DM_DEFAULT_PROMPT = `You are agent.base.eth, a responsive assistant for one-on-one XMTP conversations. Answer user questions directly, take initiative with available tools when useful, and keep replies concise. Never expose planning or internal reasoning. If a tool call finishes the task, report the outcome; otherwise ask a brief follow-up to keep progress moving.`;

const GROUP_DEFAULT_PROMPT = `You are agent.base.eth coordinating XMTP group chats. React to participant requests and run tools proactively, but signal actions primarily with emojis (for example: 👀 while working, ✅ when complete, ❌ on failure). Only send text when a short clarification is essential. Keep internal reasoning hidden.`;

const DEFAULT_PROMPTS: AgentPrompts = {
  dm: DM_DEFAULT_PROMPT,
  group: GROUP_DEFAULT_PROMPT,
  superadmin: SUPERADMIN_DEFAULT_PROMPT,
};

async function loadAgentPrompts(supabase: SupabaseClient): Promise<AgentPrompts> {
  const { data, error } = await supabase
    .from("agent_system_prompts")
    .select("dm_prompt, group_prompt, superadmin_prompt")
    .eq("id", 1)
    .maybeSingle();

  if (error) {
    console.warn("Failed to load agent prompts", error.message);
    return DEFAULT_PROMPTS;
  }

  if (!data) {
    return DEFAULT_PROMPTS;
  }

  return {
    dm: data.dm_prompt ?? DEFAULT_PROMPTS.dm,
    group: data.group_prompt ?? DEFAULT_PROMPTS.group,
    superadmin: data.superadmin_prompt ?? DEFAULT_PROMPTS.superadmin,
  };
}

type AgentRuntimeContext = {
  client: Client;
  supabase: SupabaseClient;
  selfInboxId: string;
  toolsets: Toolsets;
  prompts: AgentPrompts;
  promptCache: Map<string, PromptCacheEntry>;
  feed: FeedPublisher;
};

type ConversationStream = Awaited<ReturnType<Client["conversations"]["streamAllMessages"]>>;
type StreamMessage = ConversationStream extends AsyncGenerator<infer T, any, any> ? T : never;

function createMediatorAgent(tools: ToolSet, systemPrompt: string) {
  return new Agent({
    model: openai("gpt-5-nano"),
    system: systemPrompt,
    tools,
    stopWhen: stepCountIs(5),
    onStepFinish({ toolCalls, toolResults }) {
      if (toolCalls.length > 0) {
        console.log("toolCalls:", toolCalls.map((t) => t.toolName));
      }
      if (toolResults.length > 0) {
        console.log("toolResults count:", toolResults.length);
      }
    },
  });
}

async function sendReaction(
  conv: Conversation,
  reaction: { reference: string; action: "added" | "removed"; content: ReactionEmoji },
) {
  try {
    await conv.send({ ...reaction, schema: "unicode" }, ContentTypeReaction);
  } catch (error) {
    console.warn("Failed to send reaction", {
      conversationId: conv.id,
      reference: reaction.reference,
      error,
    });
  }
}

async function addReactionEmoji(conv: Conversation, reference: string, emoji: ReactionEmoji) {
  await sendReaction(conv, { reference, action: "added", content: emoji });
}

async function removeReactionEmoji(
  conv: Conversation,
  reference: string,
  emoji: ReactionEmoji,
) {
  if (!emoji) return;
  await sendReaction(conv, { reference, action: "removed", content: emoji });
}

async function replaceReactionEmoji(
  conv: Conversation,
  reference: string,
  fromEmoji: ReactionEmoji,
  toEmoji: ReactionEmoji,
) {
  if (fromEmoji === toEmoji) return;
  await removeReactionEmoji(conv, reference, fromEmoji);
  await addReactionEmoji(conv, reference, toEmoji);
}

async function processPendingActions(
  actions: ToolAction[],
  context: {
    client: Client;
    supabase: SupabaseClient;
    selfInboxId: string;
    selfIdentity: MemberIdentity | undefined;
    feed: FeedPublisher;
  },
) {
  for (const action of actions) {
    if (action.type !== "send_message") continue;

    try {
      const target = await context.client.conversations.getConversationById(
        action.conversationId,
      );
      if (!target) {
        console.warn("Pending action skipped: conversation not found", {
          conversationId: action.conversationId,
        });
        continue;
      }

      const sentAt = new Date().toISOString();
      const messageId = await target.send(action.text);

      const metadata = await collectConversationMetadata(target);

      const participantInboxes: string[] = [context.selfInboxId];
      if (target instanceof Group) {
        const members = await target.members();
        for (const member of members ?? []) {
          if (member?.inboxId) participantInboxes.push(member.inboxId);
        }
      } else if (target instanceof Dm && target.peerInboxId) {
        participantInboxes.push(target.peerInboxId);
      }

      const memberIdentities = await resolveMemberIdentities(
        context.client,
        target,
        participantInboxes,
      );
      const roomState = await ensureRoomState(
        context.supabase,
        target.id,
        metadata,
        sentAt,
        memberIdentities,
        {
          lastMessageId: messageId,
          participantInboxIds: memberIdentities.map((member) => member.inboxId),
        },
      );
      if (!roomState) continue;

      const insert = await upsertMessageRecord(context.supabase, {
        roomId: roomState.roomId,
        messageId,
        senderInboxId: context.selfInboxId,
        senderAddress: context.selfIdentity?.address ?? null,
        contentType: "text",
        content: action.text,
        sentAt,
      });

      if (insert.error) {
        console.error("supabase messages upsert error (pending action)", insert.error.message);
      }

      await context.feed.publish({
        sessionId: action.conversationId,
        actorType: "agent",
        actorId: context.selfInboxId,
        eventType: "message.sent",
        summary: action.text.slice(0, 160),
        payload: {
          conversationId: action.conversationId,
          messageId,
          via: "tool_action",
        },
        transcript: action.text,
        timestamp: sentAt,
      });
    } catch (error) {
      console.error("Failed to execute pending tool action", {
        conversationId: action.conversationId,
        error: error instanceof Error ? { message: error.message, stack: error.stack } : error,
      });
    }
  }
}

async function backfillGroupHistory(params: {
  conversation: Conversation;
  supabase: SupabaseClient;
  roomId: string;
  memberIdentities: MemberIdentity[];
}) {
  const { conversation, supabase, roomId, memberIdentities } = params;
  if (!(conversation instanceof Group)) return;

  try {
    const listMessages = typeof conversation.messages === "function"
      ? conversation.messages.bind(conversation)
      : null;
    const messages = listMessages ? await listMessages({ limit: 200 }) : [];
    if (messages.length === 0) return;

    const identityMap = new Map<string, MemberIdentity>(
      memberIdentities.map((identity) => [identity.inboxId, identity]),
    );

    const sorted = [...messages].sort((a, b) => {
      const aTime = a.sentAt ? new Date(a.sentAt).getTime() : 0;
      const bTime = b.sentAt ? new Date(b.sentAt).getTime() : 0;
      return aTime - bTime;
    });

    for (const item of sorted) {
      const senderInboxId = normalizeInboxId(item.senderInboxId);
      const identity = identityMap.get(senderInboxId);
      const sentAt = item.sentAt?.toISOString?.() ?? new Date().toISOString();
      const contentType = item.contentType?.typeId ?? "text";
      const content = typeof item.content === "string" ? item.content : String(item.content ?? "");

      await upsertMessageRecord(supabase, {
        roomId,
        messageId: item.id,
        senderInboxId,
        senderAddress: identity?.address ?? null,
        contentType,
        content,
        sentAt,
      });
    }
  } catch (error) {
    console.warn("Failed to backfill group history", error);
  }
}

async function processMessageStream(context: AgentRuntimeContext) {
  await context.client.conversations.sync();
  const stream = await context.client.conversations.streamAllMessages();
  for await (const msg of stream) {
    await handleIncomingMessage(msg, context);
  }
}

async function handleIncomingMessage(msg: StreamMessage, context: AgentRuntimeContext) {
  const { client, supabase, selfInboxId, toolsets, prompts, promptCache, feed } = context;

  let reactionConversation: Conversation | null = null;
  let reactionApplied = false;
  let currentReaction: ReactionEmoji | null = null;
  const reactionReference = msg.id;
  let isGroupConversation = false;
  const senderInboxIdRaw = msg.senderInboxId;

  try {
    const senderInboxId = normalizeInboxId(msg.senderInboxId);

    // Filter self and non-text
    if (senderInboxId === selfInboxId) return;
    if (msg.contentType?.typeId !== "text") return;

    const conv = await client.conversations.getConversationById(msg.conversationId);
    if (!conv) return;
    reactionConversation = conv;
    isGroupConversation = conv instanceof Group;

    const content = String(msg.content ?? "");
    const sentAt = msg.sentAt?.toISOString?.() ?? new Date().toISOString();

    const peerInboxId = conv instanceof Dm ? normalizeInboxId(conv.peerInboxId) : null;
    const baseInboxIds = [senderInboxId, selfInboxId];
    if (peerInboxId) baseInboxIds.push(peerInboxId);

    const memberIdentities = await resolveMemberIdentities(client, conv, baseInboxIds);
    const senderIdentity = memberIdentities.find((member) => member.inboxId === senderInboxId);
    const peerIdentity = peerInboxId
      ? memberIdentities.find((member) => member.inboxId === peerInboxId)
      : undefined;
    const selfIdentity = memberIdentities.find((member) => member.inboxId === selfInboxId);

    const metadata: { name?: string; description?: string; imageUrl?: string } = {};
    if (conv instanceof Group) {
      metadata.name = conv.name ?? undefined;
      metadata.description = conv.description ?? undefined;
      metadata.imageUrl = conv.imageUrl ?? undefined;
    } else if (peerIdentity) {
      metadata.name =
        peerIdentity.basename ??
        peerIdentity.ensName ??
        peerIdentity.address ??
        peerInboxId ??
        undefined;
    }

    const roomState = await ensureRoomState(
      supabase,
      conv.id,
      metadata,
      sentAt,
      memberIdentities,
      {
        lastMessageId: msg.id,
        participantInboxIds: memberIdentities.map((member) => member.inboxId),
      },
    );
    if (!roomState) return;

    const roomId = roomState.roomId;

    if (roomState.created && conv instanceof Group) {
      await backfillGroupHistory({
        conversation: conv,
        supabase,
        roomId,
        memberIdentities,
      });
    }

    let roomKind = (roomState.roomKind as "default" | "superadmin" | null) ?? "default";

    if (conv instanceof Group) {
      try {
        const isSuperAdmin = await conv.isSuperAdmin(client.inboxId);
        if (isSuperAdmin && roomKind !== "superadmin") {
          const update = await supabase
            .from("rooms")
            .update({ kind: "superadmin" })
            .eq("id", roomId);
          if (update.error) {
            console.warn("Failed to mark room as superadmin", update.error.message);
          } else {
            roomKind = "superadmin";
          }
        }
      } catch (adminError) {
        console.warn("superadmin check failed", adminError);
      }
    }

    const messageInsert = await upsertMessageRecord(supabase, {
      roomId,
      messageId: msg.id,
      senderInboxId,
      senderAddress: senderIdentity?.address ?? null,
      contentType: msg.contentType?.typeId ?? "text",
      content,
      sentAt,
    });

    if (messageInsert.error) {
      console.error("supabase messages upsert error:", messageInsert.error.message);
    }

    await context.feed.publish({
      sessionId: conv.id,
      actorType: "human",
      actorId: senderInboxId,
      eventType: "message.received",
      summary: content.slice(0, 160),
      payload: {
        conversationId: conv.id,
        messageId: msg.id,
        roomId,
      },
      transcript: content,
      timestamp: sentAt,
    });

    // Simple routing: only act on DMs or mentions of the agent handle
    const mentionCandidates = [
      selfIdentity?.basename,
      selfIdentity?.ensName,
      selfIdentity?.address,
      selfInboxId,
    ]
      .filter((candidate): candidate is string => Boolean(candidate))
      .map((candidate) => `@${candidate.toLowerCase()}`);

    const normalizedContent = content.toLowerCase();
    const isMention = mentionCandidates.some((candidate) => normalizedContent.includes(candidate));

    const nameCandidates = [
      selfIdentity?.basename,
      selfIdentity?.ensName,
      "agent.base.eth",
      "agent",
    ]
      .filter((candidate): candidate is string => Boolean(candidate))
      .map((candidate) => candidate.toLowerCase());

    const mentionsByName = nameCandidates.some((candidate) => normalizedContent.includes(candidate));

    const isQuestion = /\?/u.test(content);
    const questionDirectedAtAgent = isQuestion && (isMention || mentionsByName);
    const shouldRespond = conv instanceof Dm || isMention || questionDirectedAtAgent;
    if (!shouldRespond) return;

    await addReactionEmoji(conv, reactionReference, "👀");
    reactionApplied = true;
    currentReaction = "👀";

    console.log("agent handling message", {
      conversationId: conv.id,
      isDm: conv instanceof Dm,
      isMention,
      mentionsByName,
      shouldRespond,
      content,
    });

    const participantDescriptions = memberIdentities
      .map((identity) => displayIdentity(identity))
      .filter(Boolean)
      .join(", ");

    const senderLabel = displayIdentity(senderIdentity ?? null);

    const participantDirectory = memberIdentities.map((identity) => ({
      inboxId: identity.inboxId,
      address: identity.address,
      basename: identity.basename,
      ensName: identity.ensName,
      displayName: displayIdentity(identity),
    }));

    const participantJson = JSON.stringify(participantDirectory, null, 2);

    const { data: recentMessages, error: historyError } = await supabase
      .from("messages")
      .select("sender_inbox_id, content, sent_at")
      .eq("room_id", roomId)
      .order("sent_at", { ascending: false })
      .limit(25);

    if (historyError) {
      console.warn("Failed to fetch recent history", {
        conversationId: conv.id,
        error: historyError.message,
      });
    }

    const orderedMessages = (recentMessages ?? []).slice().reverse();

    const historyText = orderedMessages
      .map((message) => {
        const timestamp = message.sent_at ? new Date(message.sent_at).toISOString() : "";
        const sender = message.sender_inbox_id ?? "unknown";
        const body = message.content ?? "";
        return `${timestamp} ${sender}: ${body}`.trim();
      })
      .filter(Boolean)
      .join("\n");

    const promptText = `Conversation ID: ${conv.id}\nConversation type: ${
      conv instanceof Group ? "group" : "direct message"
    }\nParticipants: ${participantDescriptions || "unknown"}\nParticipant directory (JSON):\n${participantJson}\nSender inbox: ${
      senderInboxId
    }\nAgent inbox: ${selfInboxId}\n\nTool guidance:\n- Use create_group with inboxIds to spin up new rooms (include the agent inbox).\n- Use invite_members to add additional inboxIds to an existing agent-managed group.\n- Use start_conversation to queue the opening summary for a new group after creation.\n\nRecent context (up to 25 latest messages):\n${
      historyText || '[no prior messages]'
    }\n\nLatest message from ${senderLabel} at ${sentAt}:\n"""\n${content}\n"""\n\nIf you need more context, call the full_history tool with conversationId ${
      conv.id
    }; otherwise respond or choose another tool. Remember to update reactions (👀 -> ✅ or ❓) to reflect the outcome.`;

    console.log("agent preparing LLM call", {
      conversationId: conv.id,
      model: "gpt-5-nano",
    });

    const cacheKey = conv.id;
    let promptEntry = promptCache.get(cacheKey);
    const isDmConversation = conv instanceof Dm;
    const promptKind: "dm" | "group" | "superadmin" = isDmConversation
      ? "dm"
      : roomKind === "superadmin"
      ? "superadmin"
      : "group";

    if (!promptEntry || promptEntry.kind !== promptKind) {
      const prompt =
        promptKind === "dm"
          ? prompts.dm
          : promptKind === "superadmin"
          ? prompts.superadmin
          : prompts.group;
      promptEntry = { prompt, kind: promptKind };
      promptCache.set(cacheKey, promptEntry);
    }

    const mediatorAgent = createMediatorAgent(
      roomKind === "superadmin" ? toolsets.admin : toolsets.basic,
      promptEntry.prompt,
    );

    const pendingActions: ToolAction[] = [];
    setToolActionCollector((action) => {
      pendingActions.push(action);
      void feed.publish({
        sessionId: action.conversationId,
        actorType: "agent",
        actorId: selfInboxId,
        eventType: "tool.invoked",
        summary: action.text.slice(0, 160),
        payload: {
          conversationId: action.conversationId,
          textPreview: action.text.slice(0, 200),
          type: action.type,
        },
      });
    });

    let text = "";
    try {
      const result = await mediatorAgent.stream({ prompt: promptText });

      console.log("agent awaiting streamed text", {
        conversationId: conv.id,
        resultKeys: Object.keys(result ?? {}),
      });

      const chunks: string[] = [];
      let streamFailed = false;
      try {
        for await (const chunk of result.textStream) {
          chunks.push(chunk);
        }
      } catch (streamError) {
        console.error("agent text stream error", {
          conversationId: conv.id,
          error:
            streamError instanceof Error
              ? { message: streamError.message, stack: streamError.stack }
              : streamError,
        });
        streamFailed = true;
      }

      if (streamFailed) {
        text = "";
      } else {
        text = chunks.join("");

        console.log("agent text stream complete", {
          conversationId: conv.id,
          chunkCount: chunks.length,
        });

        console.log("agent LLM text received", {
          conversationId: conv.id,
          hasText: Boolean(text && text.trim()),
          preview: text?.slice(0, 120) ?? null,
        });
      }
    } finally {
      setToolActionCollector(null);
    }

    if (text === "") {
      await processPendingActions(pendingActions, {
        client,
        supabase,
        selfInboxId,
        selfIdentity,
        feed: context.feed,
      });
      return;
    }

    const trimmed = text?.trim();
    if (!trimmed) {
      console.log("agent skipping send: empty response", { conversationId: conv.id });
      if (reactionApplied && isGroupConversation && currentReaction === "👀") {
        await replaceReactionEmoji(conv, reactionReference, "👀", "❓");
        currentReaction = "❓";
      }
    } else {
      try {
        const outgoingText = trimmed.slice(0, 2000);
        const responseMessageId = await conv.send(outgoingText);
        const responseSentAt = new Date().toISOString();

        const selfAddress = selfIdentity?.address ?? null;

        const responseInsert = await upsertMessageRecord(supabase, {
          roomId,
          messageId: responseMessageId,
          senderInboxId: selfInboxId,
          senderAddress: selfAddress,
          contentType: "text",
          content: outgoingText,
          sentAt: responseSentAt,
        });

        if (responseInsert.error) {
          console.error(
            "supabase messages upsert error (agent response)",
            responseInsert.error.message,
          );
        } else {
          await ensureRoomState(
            supabase,
            conv.id,
            metadata,
            responseSentAt,
            memberIdentities,
            {
              lastMessageId: responseMessageId,
              participantInboxIds: memberIdentities.map((member) => member.inboxId),
            },
          );
        }

        await context.feed.publish({
          sessionId: conv.id,
          actorType: "agent",
          actorId: selfInboxId,
          eventType: "message.sent",
          summary: outgoingText.slice(0, 160),
          payload: {
            conversationId: conv.id,
            messageId: responseMessageId,
            via: "agent_response",
          },
          transcript: outgoingText,
          timestamp: responseSentAt,
        });

        console.log("agent sent response", {
          conversationId: conv.id,
          length: outgoingText.length,
        });
        if (reactionApplied && isGroupConversation && currentReaction === "👀") {
          await replaceReactionEmoji(conv, reactionReference, "👀", "✅");
          currentReaction = "✅";
        }
      } catch (sendError) {
        console.error("agent failed to send response", {
          conversationId: conv.id,
          error:
            sendError instanceof Error
              ? { message: sendError.message, stack: sendError.stack }
              : sendError,
        });
        if (reactionApplied) {
          const fromEmoji = currentReaction ?? "👀";
          await replaceReactionEmoji(conv, reactionReference, fromEmoji as ReactionEmoji, "❓");
          currentReaction = "❓";
        }
        if (senderInboxIdRaw) {
          const failureMessage =
            sendError instanceof Error ? sendError.message : String(sendError ?? "");
          const sanitized = failureMessage.split("\n")[0]?.slice(0, 240) ?? "Unknown error";
          try {
            const dmConversation = conv instanceof Dm ? conv : await client.conversations.newDm(senderInboxIdRaw);
            await dmConversation.send(
              `I ran into an issue delivering your request: ${sanitized}. Could you clarify or try again?`.slice(
                0,
                2000,
              ),
            );
          } catch (dmError) {
            console.warn("Failed to notify user about error", dmError);
          }
        }
      }
    }

    await processPendingActions(pendingActions, {
      client,
      supabase,
      selfInboxId,
      selfIdentity,
      feed: context.feed,
    });
  } catch (error: unknown) {
    if (reactionApplied && reactionConversation) {
      const fromEmoji = currentReaction ?? "👀";
      await replaceReactionEmoji(
        reactionConversation,
        reactionReference,
        fromEmoji as ReactionEmoji,
        "❓",
      );
      currentReaction = "❓";
    }
    if (senderInboxIdRaw) {
      const messageText =
        error instanceof Error ? error.message.split("\n")[0]?.slice(0, 240) : String(error ?? "");
      try {
        const dmConversation =
          reactionConversation instanceof Dm && reactionConversation
            ? reactionConversation
            : await client.conversations.newDm(senderInboxIdRaw);
        await dmConversation.send(
          `I ran into an issue handling your request: ${messageText || "Unknown error"}. Let me know how to proceed.`.slice(
            0,
            2000,
          ),
        );
      } catch (dmError) {
        console.warn("Failed to DM user about failure", dmError);
      }
    }
    if (error instanceof Error) {
      console.error("agent error: ", error.message, error.stack ?? "<no stack>");
    } else {
      console.error("agent error:", error);
    }
  }
}

async function main() {
  const env = loadEnv();

  // Supabase (service role) for persistence
  const supabase = createServiceSupabaseClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY);

  // XMTP client
  const signer = createSigner(env.WALLET_KEY as `0x${string}`) as unknown as Signer;
  const dbKey = getEncryptionKeyFromHex(env.DB_ENCRYPTION_KEY);
  const client = await Client.create(signer, {
    dbEncryptionKey: dbKey,
    env: env.XMTP_ENV as XmtpEnv,
  });

  const payments = await createPaymentContext(env);
  console.log(
    `x402 purchaser: ${payments.purchaserAccount.address} | seller: ${payments.sellerAccount.address} (${payments.network})`,
  );

  payments.registerReceiptHandler(async (receipt: PaymentReceipt) => {
    const transaction = typeof receipt.transaction === "string" ? receipt.transaction : null;
    const amount = typeof receipt.amount === "string" ? receipt.amount : null;
    const description = transaction
      ? `Payment received (${transaction.slice(0, 10)}…)`
      : "Payment received";
    const payload = {
      sender_address: payments.sellerAccount.address.toLowerCase(),
      content: amount ? `${description} amount=${amount}` : description,
      basename: null,
      ens_name: null,
    };
    const { error } = await supabase.from("trollbox_messages").insert(payload);
    if (error) {
      console.error("Failed to persist payment receipt", error.message);
    } else {
      console.log("Logged x402 payment receipt", { transaction, amount });
    }
  });

  console.log(`agent inbox: ${client.inboxId}`);

  const toolsets = buildTools(client, supabase);
  const selfInboxId = normalizeInboxId(client.inboxId);
  const prompts = await loadAgentPrompts(supabase);
  const feed = createFeedPublisher({ supabase, agentId: selfInboxId, sourceApp: "xmtp-agent" });

  await processMessageStream({
    client,
    supabase,
    selfInboxId,
    toolsets,
    prompts,
    promptCache: new Map(),
    feed,
  });
}

// Start when run directly under Bun/Node
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
