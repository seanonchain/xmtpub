import type { SupabaseClient } from "@supabase/supabase-js";
import {
  Client,
  Conversation,
  Dm,
  Group,
  type Identifier,
} from "@xmtp/node-sdk";

export type MemberIdentity = {
  inboxId: string;
  address: string | null;
  basename: string | null;
  ensName: string | null;
};

export type RoomRecord = {
  id: string;
  kind: "default" | "superadmin" | null;
  created: boolean;
};

const ADDRESS_REGEX = /^0x[0-9a-f]{40}$/i;
const BASENAME_SUFFIX = ".base.eth";

export const normalizeInboxId = (value: string | undefined | null) =>
  (value ?? "").toLowerCase();

const parseIdentifierValue = (identifier: string) => {
  const trimmed = identifier.trim();
  if (!trimmed) {
    return { address: null, basename: null, ensName: null };
  }

  const parts = trimmed.split(":");
  const value = parts[parts.length - 1] ?? trimmed;
  const lowerValue = value.toLowerCase();

  let address: string | null = null;
  if (ADDRESS_REGEX.test(lowerValue)) {
    address = lowerValue;
  } else {
    const maybeAddress = lowerValue.split("/").pop() ?? "";
    if (ADDRESS_REGEX.test(maybeAddress)) {
      address = maybeAddress;
    }
  }

  let basename: string | null = null;
  let ensName: string | null = null;
  if (lowerValue.endsWith(BASENAME_SUFFIX)) {
    basename = value;
  } else if (lowerValue.endsWith(".eth")) {
    ensName = value;
  }

  return { address, basename, ensName };
};

export const extractIdentity = (identifiers: Identifier[] | undefined) => {
  let address: string | null = null;
  let basename: string | null = null;
  let ensName: string | null = null;

  for (const entry of identifiers ?? []) {
    const { address: parsedAddress, basename: parsedBasename, ensName: parsedEns } =
      parseIdentifierValue(entry.identifier ?? "");
    if (!address && parsedAddress) address = parsedAddress;
    if (!basename && parsedBasename) basename = parsedBasename;
    if (!ensName && parsedEns) ensName = parsedEns;
  }

  return { address, basename, ensName };
};

export const mergeIdentity = (
  existing: MemberIdentity,
  update: Partial<MemberIdentity>,
): MemberIdentity => ({
  inboxId: existing.inboxId,
  address: update.address ?? existing.address,
  basename: update.basename ?? existing.basename,
  ensName: update.ensName ?? existing.ensName,
});

export const displayIdentity = (identity: MemberIdentity | undefined | null) => {
  if (!identity) return "unknown";
  return (
    identity.basename ??
    identity.ensName ??
    (identity.address ? `${identity.address.slice(0, 6)}...${identity.address.slice(-4)}` : null) ??
    identity.inboxId ??
    "unknown"
  );
};

type RoomRecordOptions = {
  lastMessageId?: string | null;
  participantInboxIds?: string[];
  originatingConversationId?: string | null;
};

const arraysEqual = (a: string[] = [], b: string[] = []) => {
  if (a.length !== b.length) return false;
  return a.every((value, index) => value === b[index]);
};

export async function ensureRoomRecord(
  supabase: SupabaseClient,
  conversationId: string,
  metadata: { name?: string; description?: string; imageUrl?: string },
  lastMessageAt: string,
  options: RoomRecordOptions = {},
): Promise<RoomRecord | null> {
  const normalizedParticipants = Array.from(
    new Set(
      (options.participantInboxIds ?? [])
        .map(normalizeInboxId)
        .filter((value): value is string => Boolean(value)),
    ),
  );
  const lastMessageId = options.lastMessageId ?? null;
  const originatingConversationId = options.originatingConversationId ?? null;

  const existing = await supabase
    .from("rooms")
    .select(
      "id, name, description, image_url, last_message_at, kind, participant_inbox_ids, last_message_xmtp_id, originating_conversation_id",
    )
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
        participant_inbox_ids: normalizedParticipants,
        last_message_xmtp_id: lastMessageId,
        originating_conversation_id: originatingConversationId,
      })
      .select("id, kind")
      .single();

    if (insert.error) {
      console.error("supabase rooms insert error:", insert.error.message);
      return null;
    }

    return {
      id: insert.data.id,
      kind: (insert.data.kind as RoomRecord["kind"]) ?? null,
      created: true,
    };
  }

  const updates: Record<string, string | null | string[]> = {};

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

  if (normalizedParticipants.length > 0) {
    const existingParticipants = (existing.data.participant_inbox_ids ?? []) as string[];
    if (!arraysEqual(existingParticipants, normalizedParticipants)) {
      updates.participant_inbox_ids = normalizedParticipants;
    }
  }

  if (
    lastMessageId &&
    lastMessageId !== (existing.data.last_message_xmtp_id as string | null | undefined)
  ) {
    updates.last_message_xmtp_id = lastMessageId;
  }

  if (
    options.originatingConversationId !== undefined &&
    originatingConversationId !== existing.data.originating_conversation_id
  ) {
    updates.originating_conversation_id = originatingConversationId;
  }

  if (Object.keys(updates).length > 0) {
    const update = await supabase
      .from("rooms")
      .update(updates)
      .eq("id", existing.data.id)
      .select("id, kind")
      .single();

    if (update.error) {
      console.error("supabase rooms update error:", update.error.message);
      return {
        id: existing.data.id,
        kind: (existing.data.kind as RoomRecord["kind"]) ?? null,
        created: false,
      };
    }
    return {
      id: update.data.id,
      kind: (update.data.kind as RoomRecord["kind"]) ?? null,
      created: false,
    };
  }

  return {
    id: existing.data.id,
    kind: (existing.data.kind as RoomRecord["kind"]) ?? null,
    created: false,
  };
}

export async function syncRoomMembers(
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

export type RoomState = {
  roomId: string;
  roomKind: RoomRecord["kind"] | null;
  created: boolean;
};

export type MessageRecordInput = {
  roomId: string;
  messageId: string;
  senderInboxId: string;
  senderAddress: string | null;
  contentType: string;
  content: string;
  sentAt: string;
};

export async function ensureRoomState(
  supabase: SupabaseClient,
  conversationId: string,
  metadata: { name?: string; description?: string; imageUrl?: string },
  lastMessageAt: string,
  members: MemberIdentity[],
  options: RoomRecordOptions = {},
): Promise<RoomState | null> {
  const record = await ensureRoomRecord(
    supabase,
    conversationId,
    metadata,
    lastMessageAt,
    {
      ...options,
      participantInboxIds: options.participantInboxIds ?? members.map((member) => member.inboxId),
    },
  );
  if (!record) return null;

  await syncRoomMembers(supabase, record.id, members);

  return { roomId: record.id, roomKind: record.kind ?? null, created: record.created };
}

export async function upsertMessageRecord(
  supabase: SupabaseClient,
  payload: MessageRecordInput,
) {
  return supabase
    .from("messages")
    .upsert(
      {
        room_id: payload.roomId,
        xmtp_message_id: payload.messageId,
        sender_inbox_id: payload.senderInboxId,
        sender_address: payload.senderAddress,
        content_type: payload.contentType,
        content: payload.content,
        sent_at: payload.sentAt,
      },
      { onConflict: "xmtp_message_id", ignoreDuplicates: true },
    );
}

export async function resolveMemberIdentities(
  client: Client,
  conversation: Conversation,
  inboxIds: string[],
) {
  const unique = new Set(inboxIds);

  const normalizedBase = inboxIds.map((id) => normalizeInboxId(id)).filter(Boolean) as string[];
  const cacheEntry = memberIdentityCache.get(conversation.id);
  const now = Date.now();

  if (cacheEntry && cacheEntry.expiresAt > now) {
    const hasAllBase = normalizedBase.every((id) =>
      cacheEntry.members.some((member) => member.inboxId === id),
    );
    if (hasAllBase) {
      return cacheEntry.members;
    }
  }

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
      const existingIdentity =
        identityMap.get(normalizedInboxId) ??
        ({
          inboxId: normalizedInboxId,
          address: null,
          basename: null,
          ensName: null,
        } as MemberIdentity);
      identityMap.set(normalizedInboxId, mergeIdentity(existingIdentity, identity));
    }
  } catch (error) {
    console.warn("failed to resolve inbox identities", error);
  }

  const members = uniqueRaw.map((rawId) => {
    const normalized = lowerMap.get(rawId) ?? normalizeInboxId(rawId);
    const fallbackLower = typeof rawId === "string" ? rawId.toLowerCase() : undefined;
    const lookupKey = normalized || fallbackLower;
    const existingIdentity = lookupKey ? identityMap.get(lookupKey) : undefined;
    return (
      existingIdentity ?? {
        inboxId: lookupKey ?? normalized ?? (typeof rawId === "string" ? rawId : ""),
        address: null,
        basename: null,
        ensName: null,
      }
    );
  });

  memberIdentityCache.set(conversation.id, {
    expiresAt: now + MEMBER_CACHE_TTL_MS,
    members,
  });

  return members;
}

const MEMBER_CACHE_TTL_MS = 30_000;
const memberIdentityCache = new Map<
  string,
  { expiresAt: number; members: MemberIdentity[] }
>();

export async function collectConversationMetadata(conversation: Conversation) {
  if (conversation instanceof Group) {
    return {
      name: conversation.name ?? undefined,
      description: conversation.description ?? undefined,
      imageUrl: conversation.imageUrl ?? undefined,
    };
  }

  if (conversation instanceof Dm) {
    return { name: undefined, description: undefined, imageUrl: undefined };
  }

  return { name: undefined, description: undefined, imageUrl: undefined };
}
