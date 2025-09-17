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
import { serverSupabase } from "./supabase";
import { tools as buildTools, setToolActionCollector, type ToolAction } from "./tools";
type ToolSet = ReturnType<typeof buildTools>["admin"];
import { createPaymentContext, type PaymentReceipt } from "./payments";
import { ContentTypeReaction } from "@xmtp/content-type-reaction";
import {
  collectConversationMetadata,
  displayIdentity,
  ensureRoomRecord,
  normalizeInboxId,
  resolveMemberIdentities,
  syncRoomMembers,
  type MemberIdentity,
} from "./xmtp";

type SupabaseClient = ReturnType<typeof serverSupabase>;

type ReactionEmoji = "👀" | "✅" | "❓";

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
  await sendReaction(conv, { reference, action: "removed", content: emoji });
}

async function replaceReactionEmoji(
  conv: Conversation,
  reference: string,
  fromEmoji: ReactionEmoji,
  toEmoji: ReactionEmoji,
) {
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
      const roomId = await ensureRoomRecord(
        context.supabase,
        target.id,
        metadata,
        sentAt,
      );
      if (!roomId) continue;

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
      await syncRoomMembers(context.supabase, roomId, memberIdentities);

      const insert = await context.supabase
        .from("messages")
        .upsert(
          {
            room_id: roomId,
            xmtp_message_id: messageId,
            sender_inbox_id: context.selfInboxId,
            sender_address: context.selfIdentity?.address ?? null,
            content_type: "text",
            content: action.text,
            sent_at: sentAt,
          },
          { onConflict: "xmtp_message_id", ignoreDuplicates: true },
        );

      if (insert.error) {
        console.error("supabase messages upsert error (pending action)", insert.error.message);
      }
    } catch (error) {
      console.error("Failed to execute pending tool action", {
        conversationId: action.conversationId,
        error: error instanceof Error ? { message: error.message, stack: error.stack } : error,
      });
    }
  }
}

const MEDIATOR_SYSTEM_PROMPT = `You are agent.base.eth, a helpful and concise facilitator who mediates XMTP group conversations.
- Always maintain an impartial, observant tone.
- Guide participants toward shared understanding without taking sides.
- When appropriate, interpret and articulate the resolution the parties have reached.
- If they cannot agree, clearly state the impasse and suggest next steps if helpful.
- Use available tools to gather context (especially summarize_and_report) or perform actions such as creating or updating groups.
- When calling summarize_and_report, pass maxMessages as null unless you need a specific limit.
- Tools never send XMTP messages themselves; if you draft text with send_message, you must still reply in your final assistant message.
- Keep responses focused on outcomes and next actions.`;

async function ensureRoomRecord(
  supabase: SupabaseClient,
  conversationId: string,
  metadata: { name?: string; description?: string; imageUrl?: string },
  lastMessageAt: string,
): Promise<string | null> {
  const existing = await supabase
    .from("rooms")
    .select("id, name, description, image_url, last_message_at")
    .eq("conversation_id", conversationId)
    .maybeSingle();

  if (existing.error) {
    console.error("supabase rooms fetch error:", existing.error.message);
    return null;
  }

  if (!existing.data) {
    const insert = await supabase
      .from("rooms")
      .insert({
        conversation_id: conversationId,
        name: metadata.name ?? null,
        description: metadata.description ?? null,
        image_url: metadata.imageUrl ?? null,
        last_message_at: lastMessageAt,
      })
      .select("id")
      .single();

    if (insert.error) {
      console.error("supabase rooms insert error:", insert.error.message);
      return null;
    }

    return insert.data.id;
  }

  const updates: Record<string, string | null> = {};

  if (metadata.name !== undefined && metadata.name !== existing.data.name) {
    updates.name = metadata.name ?? null;
  }
  if (
    metadata.description !== undefined &&
    metadata.description !== existing.data.description
  ) {
    updates.description = metadata.description ?? null;
  }
  if (metadata.imageUrl !== undefined && metadata.imageUrl !== existing.data.image_url) {
    updates.image_url = metadata.imageUrl ?? null;
  }

  const previousLastMessageAt = existing.data.last_message_at
    ? new Date(existing.data.last_message_at)
    : null;
  if (!previousLastMessageAt || previousLastMessageAt < new Date(lastMessageAt)) {
    updates.last_message_at = lastMessageAt;
  }

  if (Object.keys(updates).length > 0) {
    const update = await supabase
      .from("rooms")
      .update(updates)
      .eq("id", existing.data.id)
      .select("id")
      .single();

    if (update.error) {
      console.error("supabase rooms update error:", update.error.message);
      return existing.data.id;
    }
    return update.data.id;
  }

  return existing.data.id;
}

async function syncRoomMembers(
  supabase: SupabaseClient,
  roomId: string,
  members: MemberIdentity[],
) {
  if (members.length === 0) return;

  const records = members.map((member) => ({
    room_id: roomId,
    inbox_id: member.inboxId,
    address: member.address,
    basename: member.basename,
    ens_name: member.ensName,
  }));

  const upsert = await supabase
    .from("room_members")
    .upsert(records, { onConflict: "room_id,inbox_id" });

  if (upsert.error) {
    console.error("supabase room_members upsert error:", upsert.error.message);
    return;
  }

  const inboxIds = members.map((member) => member.inboxId);
  const existing = await supabase
    .from("room_members")
    .select("inbox_id")
    .eq("room_id", roomId);

  if (existing.error || !existing.data) {
    if (existing.error) {
      console.error("supabase room_members fetch error:", existing.error.message);
    }
    return;
  }

  const desired = new Set(inboxIds);
  const toRemove = existing.data
    .map((row) => row.inbox_id)
    .filter((inboxId) => !desired.has(inboxId));

  if (toRemove.length > 0) {
    const remove = await supabase
      .from("room_members")
      .delete()
      .eq("room_id", roomId)
      .in("inbox_id", toRemove);

    if (remove.error) {
      console.error("supabase room_members delete error:", remove.error.message);
    }
  }
}

async function resolveMemberIdentities(
  client: Client,
  conversation: Conversation,
  inboxIds: string[],
) {
  const unique = new Set(inboxIds);

  let conversationMembers: Awaited<ReturnType<Conversation["members"]>> = [];
  try {
    conversationMembers = await conversation.members();
  } catch (error) {
    console.warn("failed to load conversation members", error);
  }

  for (const member of conversationMembers ?? []) {
    if (member?.inboxId) unique.add(member.inboxId);
  }

  const uniqueRaw = Array.from(unique);
  const lowerMap = new Map(uniqueRaw.map((id) => [id, normalizeInboxId(id)]));

  const identityMap = new Map<string, MemberIdentity>();

  for (const member of conversationMembers ?? []) {
    const normalizedInboxId = normalizeInboxId(member.inboxId);
    const identity = extractIdentity(member.accountIdentifiers);
    identityMap.set(normalizedInboxId, {
      inboxId: normalizedInboxId,
      address: identity.address,
      basename: identity.basename,
      ensName: identity.ensName,
    });
  }

  try {
    const states = await client.preferences.inboxStateFromInboxIds(uniqueRaw);
    for (const state of states ?? []) {
      const normalizedInboxId = normalizeInboxId(state.inboxId);
      const identity = extractIdentity(state.identifiers);
      const existing =
        identityMap.get(normalizedInboxId) ??
        ({
          inboxId: normalizedInboxId,
          address: null,
          basename: null,
          ensName: null,
        } as MemberIdentity);
      identityMap.set(normalizedInboxId, mergeIdentity(existing, identity));
    }
  } catch (error) {
    console.warn("failed to resolve inbox identities", error);
  }

  return uniqueRaw.map((rawId) => {
    const normalized = lowerMap.get(rawId) ?? normalizeInboxId(rawId);
    const existing = identityMap.get(normalized);
    return (
      existing ?? {
        inboxId: normalized,
        address: null,
        basename: null,
        ensName: null,
      }
    );
  });
}

async function main() {
  const env = loadEnv();

  // Supabase (service role) for persistence
  const supabase = serverSupabase(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY);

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
  await client.conversations.sync();
  const stream = await client.conversations.streamAllMessages();

  // Toolset bound to current XMTP client
  const toolsets = buildTools(client, supabase);
  const selfInboxId = normalizeInboxId(client.inboxId);

  const createMediatorAgent = (tools: ToolSet) =>
    new Agent({
      model: openai("gpt-5-nano"),
      system: MEDIATOR_SYSTEM_PROMPT,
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

  const adminAgent = createMediatorAgent(toolsets.admin);
  const basicAgent = createMediatorAgent(toolsets.basic);

  for await (const msg of stream) {
    let reactionConversation: Conversation | null = null;
    let reactionApplied = false;
    let currentReaction: ReactionEmoji | null = null;
    const reactionReference = msg.id;
    let isGroupConversation = false;
    const senderInboxIdRaw = msg.senderInboxId;

    try {
      const senderInboxId = normalizeInboxId(msg.senderInboxId);

      // Filter self and non-text
      if (senderInboxId === selfInboxId) continue;
      if (msg.contentType?.typeId !== "text") continue;

      const conv = await client.conversations.getConversationById(msg.conversationId);
      if (!conv) continue;
      reactionConversation = conv;
      isGroupConversation = conv instanceof Group;

      const content = String(msg.content ?? "");
      const sentAt = msg.sentAt?.toISOString?.() ?? new Date().toISOString();

      const peerInboxId = conv instanceof Dm ? normalizeInboxId(conv.peerInboxId) : null;
      const baseInboxIds = [senderInboxId, selfInboxId];
      if (peerInboxId) baseInboxIds.push(peerInboxId);

      const memberIdentities = await resolveMemberIdentities(client, conv, baseInboxIds);
      const senderIdentity = memberIdentities.find(
        (member) => member.inboxId === senderInboxId,
      );
      const peerIdentity = peerInboxId
        ? memberIdentities.find((member) => member.inboxId === peerInboxId)
        : undefined;
      const selfIdentity = memberIdentities.find(
        (member) => member.inboxId === selfInboxId,
      );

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

      const roomId = await ensureRoomRecord(supabase, conv.id, metadata, sentAt);
      if (!roomId) continue;

      await syncRoomMembers(supabase, roomId, memberIdentities);


      const roomKindResponse = await supabase
        .from("rooms")
        .select("kind")
        .eq("id", roomId)
        .maybeSingle();

      let roomKind = (roomKindResponse.data?.kind as "default" | "superadmin" | null) ?? "default";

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

      const messageInsert = await supabase
        .from("messages")
        .upsert(
          {
            room_id: roomId,
            xmtp_message_id: msg.id,
            sender_inbox_id: senderInboxId,
            sender_address: senderIdentity?.address ?? null,
            content_type: msg.contentType?.typeId ?? "text",
            content,
            sent_at: sentAt,
          },
          { onConflict: "xmtp_message_id", ignoreDuplicates: true },
        );

      if (messageInsert.error) {
        console.error("supabase messages upsert error:", messageInsert.error.message);
      }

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
      const isMention = mentionCandidates.some((candidate) =>
        normalizedContent.includes(candidate),
      );

      const nameCandidates = [
        selfIdentity?.basename,
        selfIdentity?.ensName,
        "agent.base.eth",
        "agent",
      ]
        .filter((candidate): candidate is string => Boolean(candidate))
        .map((candidate) => candidate.toLowerCase());

      const mentionsByName = nameCandidates.some((candidate) =>
        normalizedContent.includes(candidate),
      );

      const isQuestion = /\?/u.test(content);
      const questionDirectedAtAgent = isQuestion && (isMention || mentionsByName);
      const shouldRespond = conv instanceof Dm || isMention || questionDirectedAtAgent;
      if (!shouldRespond) continue;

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
        .order("sent_at", { ascending: true })
        .limit(25);

      if (historyError) {
        console.warn("Failed to fetch recent history", {
          conversationId: conv.id,
          error: historyError.message,
        });
      }

      const historyText = (recentMessages ?? [])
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

      const mediatorAgent = roomKind === "superadmin" ? adminAgent : basicAgent;

      const pendingActions: ToolAction[] = [];
      setToolActionCollector((action) => pendingActions.push(action));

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
        });
        continue;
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

          const responseInsert = await supabase
            .from("messages")
            .upsert(
              {
                room_id: roomId,
                xmtp_message_id: responseMessageId,
                sender_inbox_id: selfInboxId,
                sender_address: selfAddress,
                content_type: "text",
                content: outgoingText,
                sent_at: responseSentAt,
              },
              { onConflict: "xmtp_message_id", ignoreDuplicates: true },
            );

          if (responseInsert.error) {
            console.error(
              "supabase messages upsert error (agent response)",
              responseInsert.error.message,
            );
          } else {
            await ensureRoomRecord(supabase, conv.id, metadata, responseSentAt);
          }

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
              const dmConversation =
                conv instanceof Dm
                  ? conv
                  : await client.conversations.newDm(senderInboxIdRaw);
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
}

// Start when run directly under Bun/Node
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
