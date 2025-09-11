import { tool } from "ai";
import { z } from "zod";
import type { Client } from "@xmtp/node-sdk";
import { Group } from "@xmtp/node-sdk";

export const tools = (client: Client) => ({
  create_group: tool({
    description: "Create a group with members and optional metadata",
    inputSchema: z.object({
      inboxIds: z.array(z.string()).min(1),
      name: z.string().optional(),
      description: z.string().optional(),
      imageUrl: z.string().url().optional(),
    }),
    execute: async ({ inboxIds, name, description, imageUrl }) => {
      const group = await client.conversations.newGroup(inboxIds, {
        groupName: name,
        groupDescription: description,
        groupImageUrlSquare: imageUrl,
      });
      return { id: group.id, name: group.name };
    },
  }),

  add_members: tool({
    description: "Add members to an existing group by inboxIds",
    inputSchema: z.object({ groupId: z.string(), inboxIds: z.array(z.string()).min(1) }),
    execute: async ({ groupId, inboxIds }) => {
      const conv = await client.conversations.getConversationById(groupId);
      if (!conv) throw new Error("Group not found");
      if (!(conv instanceof Group)) throw new Error("Conversation is not a group");
      await conv.addMembers(inboxIds);
      return { ok: true };
    },
  }),

  update_group_metadata: tool({
    description: "Update group metadata (name, description, image)",
    inputSchema: z.object({ groupId: z.string(), name: z.string().optional(), description: z.string().optional(), imageUrl: z.string().url().optional() }),
    execute: async ({ groupId, name, description, imageUrl }) => {
      const conv = await client.conversations.getConversationById(groupId);
      if (!conv) throw new Error("Group not found");
      if (!(conv instanceof Group)) throw new Error("Conversation is not a group");
      const group = conv;
      if (name) await group.updateName(name);
      if (description) await group.updateDescription(description);
      if (imageUrl) await group.updateImageUrl(imageUrl);
      return { ok: true };
    },
  }),

  send_message: tool({
    description: "Send a text message to a conversation (group or DM)",
    inputSchema: z.object({ conversationId: z.string(), text: z.string().min(1) }),
    execute: async ({ conversationId, text }) => {
      const conv = await client.conversations.getConversationById(conversationId);
      if (!conv) throw new Error("Conversation not found");
      await conv.send(text);
      return { ok: true };
    },
  }),
});
