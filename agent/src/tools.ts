import { tool } from "ai";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Client } from "@xmtp/node-sdk";
import { Group } from "@xmtp/node-sdk";
import { ensureRoomRecord, normalizeInboxId, resolveMemberIdentities, syncRoomMembers } from "./xmtp";

type RoomKind = "default" | "superadmin" | "agent_created" | "agent_promoted";

type RoomMemberRow = {
  inbox_id: string | null;
  address: string | null;
  basename: string | null;
  ens_name: string | null;
};

type MessageRow = {
  sender_inbox_id: string | null;
  content: string | null;
  sent_at: string | null;
};

type DefinedTool = ReturnType<typeof tool>;
type ToolSet = Record<string, DefinedTool>;

export type ToolAction = {
  type: "send_message";
  conversationId: string;
  text: string;
};

let actionCollector: ((action: ToolAction) => void) | null = null;

export function setToolActionCollector(collector: ((action: ToolAction) => void) | null) {
  actionCollector = collector;
}

function queueMessageAction(conversationId: string, text: string) {
  const trimmed = text.trim();
  const truncated = trimmed.slice(0, 2000);
  if (!truncated) {
    return { queued: false as const, reason: "Empty message after trimming" };
  }

  actionCollector?.({
    type: "send_message",
    conversationId,
    text: truncated,
  });

  return { queued: true as const, preview: truncated.slice(0, 160) };
}

const HTTP_URL_REGEX = /^https?:\/\//i;

const truncateAddress = (value: string | null | undefined) => {
  if (!value) return "unknown";
  const lower = value.toLowerCase();
  if (!lower.startsWith("0x") || lower.length <= 10) return lower;
  return `${lower.slice(0, 6)}...${lower.slice(-4)}`;
};

const resolveDisplayName = (member?: RoomMemberRow) =>
  member?.basename ??
  member?.ens_name ??
  (member?.address ? truncateAddress(member.address) : truncateAddress(member?.inbox_id ?? null));

async function getRoomKind(
  supabase: SupabaseClient,
  conversationId: string,
): Promise<RoomKind> {
  const { data, error } = await supabase
    .from("rooms")
    .select("kind")
    .eq("conversation_id", conversationId)
    .maybeSingle();
  if (error) {
    console.warn("Failed to fetch room kind", { conversationId, error: error.message });
    return "default";
  }
  return (data?.kind as RoomKind | null) ?? "default";
}

async function assertRoomKind(
  supabase: SupabaseClient,
  conversationId: string,
  allowed: RoomKind[],
) {
  const kind = await getRoomKind(supabase, conversationId);
  const normalizedKind: RoomKind =
    kind === "agent_created" || kind === "agent_promoted" ? "superadmin" : kind;
  if (!allowed.includes(normalizedKind)) {
    throw new Error(
      `Tool unavailable for room kind '${kind}'. Allowed kinds: ${allowed.join(", ")}`,
    );
  }
}

export const tools = (
  client: Client,
  supabase: SupabaseClient,
) => {
  const sendMessageTool = tool({
    description:
      "Queue a message for delivery to the specified conversation after the current turn completes.",
    inputSchema: z.object({
      conversationId: z.string(),
      text: z.string().min(1),
    }),
    execute: async ({ conversationId, text }: { conversationId: string; text: string }) =>
      queueMessageAction(conversationId, text),
  });

  const summarizeTool = tool({
    description:
      "Summarize an XMTP conversation by retrieving recent messages and participant context so you can mediate fairly.",
    inputSchema: z.object({
      conversationId: z.string(),
      maxMessages: z.number().int().min(1).max(500).nullable(),
    }),
    execute: async ({
      conversationId,
      maxMessages,
    }: {
      conversationId: string;
      maxMessages: number | null;
    }) => {
      await assertRoomKind(supabase, conversationId, ["superadmin"]);

      const effectiveLimit = maxMessages ?? 200;

      const room = await supabase
        .from("rooms")
        .select("id")
        .eq("conversation_id", conversationId)
        .maybeSingle();

      if (room.error) {
        throw new Error(`Failed to load room for ${conversationId}: ${room.error.message}`);
      }

      if (!room.data) {
        return {
          conversationId,
          messageCount: 0,
          participants: [],
          transcript: "",
          resolutionSignal: "no_records",
          note: "No stored messages for this conversation yet.",
        };
      }

      const members = await supabase
        .from("room_members")
        .select("inbox_id, address, basename, ens_name")
        .eq("room_id", room.data.id);

      if (members.error) {
        throw new Error(`Failed to load members for ${conversationId}: ${members.error.message}`);
      }

      const membersData = (members.data ?? []) as RoomMemberRow[];
      const memberMap = new Map<string, RoomMemberRow>(
        membersData.map((member) => [member.inbox_id?.toLowerCase() ?? "", member]),
      );

      const history = await supabase
        .from("messages")
        .select("sender_inbox_id, content, sent_at")
        .eq("room_id", room.data.id)
        .order("sent_at", { ascending: true })
        .limit(effectiveLimit);

      if (history.error) {
        throw new Error(
          `Failed to load messages for ${conversationId}: ${history.error.message}`,
        );
      }

      const messages = (history.data ?? []) as MessageRow[];
      const transcriptLines: string[] = [];
      const participantSet = new Set<string>();

      for (const message of messages) {
        const normalizedSender = message.sender_inbox_id?.toLowerCase() ?? "";
        const member = memberMap.get(normalizedSender) ?? {
          inbox_id: normalizedSender,
          address: null,
          basename: null,
          ens_name: null,
        };
        const label = resolveDisplayName(member);
        participantSet.add(label);
        const timestamp = message.sent_at
          ? new Date(message.sent_at).toISOString()
          : new Date().toISOString();
        transcriptLines.push(`[${timestamp}] ${label}: ${message.content ?? ""}`);
      }

      const transcript = transcriptLines.join("\n");
      const lowerTranscript = transcript.toLowerCase();
      const hasAgreement = /\bagree(?:d|ment)?\b|\bresolved\b|\bresolution\b/.test(
        lowerTranscript,
      );
      const hasConflict =
        /\bdisagree\b|\bno agreement\b|\bstalemate\b|\bdeadlock\b/.test(
          lowerTranscript,
        );

      const resolutionSignal = hasAgreement
        ? "agreement_indicated"
        : hasConflict
        ? "unresolved_signalled"
        : messages.length === 0
        ? "no_messages"
        : "unclear";

      const participants = Array.from(participantSet);

      const start = messages[0]?.sent_at ?? null;
      const end = messages[messages.length - 1]?.sent_at ?? null;

      return {
        conversationId,
        messageCount: messages.length,
        participants,
        timeRange: start && end ? { start, end } : null,
        transcript,
        resolutionSignal,
        limited: messages.length === effectiveLimit,
      };
    },
  });

  const startConversationTool = tool({
    description:
      "Schedule an opening message to a conversation (typically a newly created group). Message is delivered after this turn completes.",
    inputSchema: z.object({
      conversationId: z.string(),
      text: z.string().min(1),
    }),
    execute: async ({ conversationId, text }: { conversationId: string; text: string }) =>
      queueMessageAction(conversationId, text),
  });

  const inviteMembersTool = tool({
    description:
      "Invite additional inbox IDs to an existing agent-managed group and update Supabase membership records.",
    inputSchema: z.object({ groupId: z.string(), inboxIds: z.array(z.string()).min(1) }),
    execute: async ({ groupId, inboxIds }: { groupId: string; inboxIds: string[] }) => {
      await assertRoomKind(supabase, groupId, ["superadmin"]);
      const conv = await client.conversations.getConversationById(groupId);
      if (!conv) throw new Error("Group not found");
      if (!(conv instanceof Group)) throw new Error("Conversation is not a group");

      const sanitized = Array.from(
        new Map(
          inboxIds
            .map((id) => id.trim())
            .filter(Boolean)
            .map((value) => [normalizeInboxId(value), value]),
        ).values(),
      );

      if (sanitized.length === 0) {
        throw new Error("No valid inboxIds provided");
      }

      await conv.addMembers(sanitized);

      const room = await supabase
        .from("rooms")
        .select("id")
        .eq("conversation_id", groupId)
        .maybeSingle();

      if (!room.error && room.data) {
        const identities = await resolveMemberIdentities(
          client,
          conv,
          sanitized.concat([client.inboxId]),
        );
        await syncRoomMembers(supabase, room.data.id, identities);
      }

      return { added: sanitized.length };
    },
  });


  const fullHistoryTool = tool({
    description: "Fetch the entire conversation history from Supabase when the agent needs more context.",
    inputSchema: z.object({ conversationId: z.string() }),
    execute: async ({ conversationId }: { conversationId: string }) => {
      const room = await supabase
        .from("rooms")
        .select("id")
        .eq("conversation_id", conversationId)
        .maybeSingle();

      if (room.error) {
        throw new Error(`Failed to load room for ${conversationId}: ${room.error.message}`);
      }

      if (!room.data) {
        return { conversationId, messages: [] };
      }

      const history = await supabase
        .from("messages")
        .select("sender_inbox_id, sender_address, content_type, content, sent_at")
        .eq("room_id", room.data.id)
        .order("sent_at", { ascending: true });

      if (history.error) {
        throw new Error(`Failed to load messages for ${conversationId}: ${history.error.message}`);
      }

      return {
        conversationId,
        messages: (history.data ?? []).map((message) => ({
          senderInboxId: message.sender_inbox_id,
          senderAddress: message.sender_address,
          contentType: message.content_type,
          content: message.content,
          sentAt: message.sent_at,
        })),
      };
    },
  });

  const checkSuperAdminTool = tool({
    description:
      "Check whether an inbox ID has super admin permissions for a group, promoting the room when needed.",
    inputSchema: z.object({ conversationId: z.string(), inboxId: z.string().optional() }),
    execute: async ({ conversationId, inboxId }: { conversationId: string; inboxId?: string }) => {
      const conv = await client.conversations.getConversationById(conversationId);
      if (!conv) throw new Error("Conversation not found");
      if (!(conv instanceof Group)) throw new Error("Conversation is not a group");
      const targetInboxId = (inboxId ?? client.inboxId)?.toLowerCase();
      if (!targetInboxId) throw new Error("Inbox ID required");
      const isSuperAdmin = await conv.isSuperAdmin(targetInboxId);
      if (isSuperAdmin) {
        const { data, error } = await supabase
          .from("rooms")
          .select("id, kind")
          .eq("conversation_id", conversationId)
          .maybeSingle();
        if (!error && data && data.kind !== "superadmin") {
          const update = await supabase
            .from("rooms")
            .update({ kind: "superadmin" })
            .eq("id", data.id);
          if (update.error) {
            console.warn("Failed to mark room as superadmin", update.error.message);
          }
        }
      }
      return { inboxId: targetInboxId, isSuperAdmin };
    },
  });


  const adminTools: ToolSet = {
    full_history: fullHistoryTool,
    check_super_admin: checkSuperAdminTool,
    create_group: tool({
      description:
        "Create a new XMTP group conversation. Provide inboxIds for all initial members (the agent is included automatically).",
      inputSchema: z.object({
        inboxIds: z.array(z.string()).min(1),
        name: z.string().nullable(),
        description: z.string().nullable(),
        image: z
          .string()
          .regex(HTTP_URL_REGEX, "Expected an http(s) URL")
          .nullable(),
        originatingConversationId: z.string().nullable().optional(),
      }),
      execute: async ({
        inboxIds,
        name,
        description,
        image,
        originatingConversationId,
      }: {
        inboxIds: string[];
        name: string | null;
        description: string | null;
        image: string | null;
        originatingConversationId?: string | null;
      }) => {
        const normalizedSelf = normalizeInboxId(client.inboxId);
        const unique = new Map<string, string>();
        for (const id of inboxIds ?? []) {
          const trimmed = id.trim();
          if (!trimmed) continue;
          const normalized = normalizeInboxId(trimmed);
          if (!normalized) continue;
          if (!unique.has(normalized)) unique.set(normalized, trimmed);
        }
        if (!unique.has(normalizedSelf)) {
          unique.set(normalizedSelf, client.inboxId);
        }
        const memberIds = Array.from(unique.values());

        const group = await client.conversations.newGroup(memberIds, {
          groupName: name ?? undefined,
          groupDescription: description ?? undefined,
          groupImageUrlSquare: image ?? undefined,
        });

        const createdAt = new Date().toISOString();
        const roomRecord = await ensureRoomRecord(
          supabase,
          group.id,
          {
            name: group.name ?? undefined,
            description: group.description ?? undefined,
            imageUrl: group.imageUrl ?? undefined,
          },
          createdAt,
          {
            participantInboxIds: memberIds.map(normalizeInboxId),
            originatingConversationId: originatingConversationId ?? null,
          },
        );

        if (roomRecord) {
          const markKind = await supabase
            .from("rooms")
            .update({ kind: "superadmin" })
            .eq("id", roomRecord.id);
          if (markKind.error) {
            console.warn("Failed to mark room as superadmin", markKind.error.message);
          }

          const groupMembers = await group.members();
          const baseInboxes = groupMembers
            .map((member) => member?.inboxId)
            .filter((value): value is string => Boolean(value));
          if (!baseInboxes.includes(client.inboxId)) {
            baseInboxes.push(client.inboxId);
          }
          const identities = await resolveMemberIdentities(client, group, baseInboxes);
          await syncRoomMembers(supabase, roomRecord.id, identities);
        }

        return {
          conversationId: group.id,
          roomId: roomRecord?.id ?? null,
          name: group.name ?? null,
          originatingConversationId: originatingConversationId ?? null,
        };
      },
    }),

    invite_members: inviteMembersTool,
    add_members: inviteMembersTool,

    summarize_and_report: summarizeTool,
    start_conversation: startConversationTool,

    update_group_metadata: tool({
        description: "Update group metadata (name, description, image)",
        inputSchema: z.object({
          groupId: z.string(),
          name: z.string().nullable(),
          description: z.string().nullable(),
      image: z
        .string()
        .regex(HTTP_URL_REGEX, "Expected an http(s) URL")
        .nullable(),
    }),
        execute: async ({
          groupId,
          name,
          description,
          image,
        }: {
          groupId: string;
          name: string | null;
          description: string | null;
          image: string | null;
        }) => {
          await assertRoomKind(supabase, groupId, ["superadmin"]);
          const conv = await client.conversations.getConversationById(groupId);
          if (!conv) throw new Error("Group not found");
          if (!(conv instanceof Group)) throw new Error("Conversation is not a group");
          const group = conv;
          if (name) await group.updateName(name);
          if (description) await group.updateDescription(description);
          if (image) await group.updateImageUrl(image);
          return { ok: true };
        },
      }),

    send_message: sendMessageTool,
  };

  const basicTools: ToolSet = {
    full_history: fullHistoryTool,
    check_super_admin: checkSuperAdminTool,
    send_message: sendMessageTool,
    start_conversation: startConversationTool,
  };

  return { admin: adminTools, basic: basicTools };
};
