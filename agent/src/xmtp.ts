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

const extractIdentity = (identifiers: Identifier[] | undefined) => {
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

const mergeIdentity = (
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

export async function ensureRoomRecord(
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

export async function resolveMemberIdentities(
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
