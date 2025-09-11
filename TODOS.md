# TODOs

Authoritative task list for this repo. Keep this file current. New work must be added here and marked done only after testing is implemented and passes.

## How To Use
- Add tasks under the relevant section (Backlog, In Progress, Done).
- Use checkboxes: `- [ ]` open, `- [x]` done.
- Do not mark done until the feature/fix is tested and correct; leave a short test note.
- Include owner and package(s) to scope work in this monorepo.

## Task Template
```
- [ ] Short, imperative title
  - Owner: @username
  - Package(s): client | server | shared | root
  - Description: one or two lines on goal/scope
  - Acceptance Criteria: bullet list of observable outcomes
  - Test Plan: how this is verified (commands, manual steps)
  - Notes: links to PR/issue, decisions
```

## Backlog
- [ ] Agent: scaffold workspace
  - Owner: @agent.base.eth
  - Package(s): agent, root
  - Description: Create `agent/` workspace (Bun + TS), add to root workspaces and Turbo, with scripts (`dev`, `build`, `start`). Install deps: `@xmtp/node-sdk@^2.0.2`, `ai`, `@ai-sdk/openai`, `zod`, `@supabase/supabase-js`, `viem`.
  - Acceptance Criteria: `bun run --cwd agent dev` starts without errors.
  - Test Plan: Type-check and run a no-op main that loads env.

- [ ] Agent: shared helpers + alias
  - Owner: @agent.base.eth
  - Package(s): shared
  - Description: Add `shared/src/helpers/client.ts` with `createSigner`, `getEncryptionKeyFromHex`. Add TS path alias `@helpers/*` → `shared/src/helpers/*` in root + package tsconfigs.
  - Acceptance Criteria: Agent imports from `@helpers/client` without relative paths.
  - Test Plan: Type-check agent build using helpers.

- [ ] Agent: env validation
  - Owner: @agent.base.eth
  - Package(s): agent
  - Description: Validate `WALLET_KEY`, `DB_ENCRYPTION_KEY`, `XMTP_ENV`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` at startup (zod).
  - Acceptance Criteria: Missing/invalid env throws descriptive errors.
  - Test Plan: Run with/without vars; assert failure/success.

- [ ] Agent: XMTP init + stream loop
  - Owner: @agent.base.eth
  - Package(s): agent
  - Description: Initialize `Client.create` with signer/encryption key; `await client.conversations.sync()`; `for await (const msg of client.conversations.streamAllMessages())` loop.
  - Acceptance Criteria: Loop receives messages; self-messages filtered; only `contentType.typeId === 'text'` processed.
  - Test Plan: Log message ids; confirm no self-echo.

- [ ] Agent: intent parsing with AI SDK
  - Owner: @agent.base.eth
  - Package(s): agent
  - Description: Configure AI SDK provider (OpenAI) with default model `gpt-5-mini`. Implement `streamText` with tools for group ops.
  - Acceptance Criteria: Given text commands, model emits tool calls; multi-step enabled via `stopWhen`.
  - Test Plan: Unit test prompts that trigger each tool.

- [ ] Agent: tools for group management
  - Owner: @agent.base.eth
  - Package(s): agent
  - Description: Implement tools: `create_group`, `add_members` (by inboxId and by Ethereum address via `addMembersByIdentifiers`), `update_group_metadata`, `send_message`.
  - Acceptance Criteria: Tools execute against `@xmtp/node-sdk` Group/Dm; errors surfaced as tool-error parts.
  - Test Plan: Local XMTP dev env; verify group created and members added.

- [ ] Agent: Supabase persistence
  - Owner: @agent.base.eth
  - Package(s): agent
  - Description: Upsert `rooms` (by `conversation_id`), upsert `room_members`, insert `messages`, update `last_message_at` using service role key.
  - Acceptance Criteria: UI reflects new rooms/messages via Realtime.
  - Test Plan: Send a message; observe UI update without reload.

- [ ] Agent: routing and safety
  - Owner: @agent.base.eth
  - Package(s): agent
  - Description: Only act on DMs to the agent or messages mentioning `agent.base.eth`. Rate-limit actions and add try/catch logging with narrowed error types.
  - Acceptance Criteria: No unintended actions on unrelated chats; structured logs on errors.
  - Test Plan: Send unrelated chat; ensure no action; send targeted command; tool executes.

- [ ] Agent: persistence of display metadata
  - Owner: @agent.base.eth
  - Package(s): agent
  - Description: Resolve sender address via `client.preferences.inboxStateFromInboxIds` and store `basename`/`ens_name` when known.
  - Acceptance Criteria: Trollbox and room views show Basename→ENS→address.
  - Test Plan: Verify stored fields in `room_members` and messages join.

- [ ] Agent: deployment + storage
  - Owner: @agent.base.eth
  - Package(s): agent
  - Description: Add Bun start script, configure persistent volume for XMTP db path, and production env docs.
  - Acceptance Criteria: Process restarts cleanly; db reused across restarts.
  - Test Plan: Restart container; stream resumes; no data loss.
- [ ] Apply Supabase schema
  - Owner: @agent.base.eth
  - Package(s): root
  - Description: Run `supabase/schema.sql` in your Supabase project (SQL editor) to create tables, indexes, RLS, and the room_search_index MV.
  - Acceptance Criteria: All tables exist; policies enabled; no SQL errors.
  - Test Plan: Query each table with anon key (read), confirm inserts blocked except trollbox via server.

- [ ] Enable Realtime on tables
  - Owner: @agent.base.eth
  - Package(s): supabase
  - Description: In Supabase Realtime settings, enable changes for `rooms`, `messages`, and `trollbox_messages`.
  - Acceptance Criteria: Frontend receives live updates when inserting rows manually.
  - Test Plan: Insert a `messages` row; check UI updates without reload.

- [ ] Configure environment variables
  - Owner: @agent.base.eth
  - Package(s): client, server
  - Description: Populate `.env` from `.env.example` with Supabase URL/keys and OnchainKit API key.
  - Acceptance Criteria: `bun run dev` starts; no missing env warnings.
  - Test Plan: Load app, verify wallet connect renders, rooms list loads.

- [ ] Refresh strategy for search index
  - Owner: @agent.base.eth
  - Package(s): supabase
  - Description: Add cron or trigger to refresh `room_search_index` periodically.
  - Acceptance Criteria: New member metadata appears in search within refresh window.
  - Test Plan: Update room_members and verify search results after refresh.

- [ ] Trollbox end-to-end
  - Owner: @agent.base.eth
  - Package(s): client, server
  - Description: Verify signature flow and server insert to `trollbox_messages`.
  - Acceptance Criteria: Message appears in right panel realtime after POST.
  - Test Plan: Connect wallet, post message; observe realtime insert.

- [ ] Rooms/messages seed
  - Owner: @agent.base.eth
  - Package(s): supabase
  - Description: Seed minimal `rooms` and `messages` rows to exercise UI while agent is built.
  - Acceptance Criteria: Recent and All rooms populate; Chat view renders messages.
  - Test Plan: Insert rows via SQL; verify UI.

## In Progress
- [ ] Frontend polish and error states
  - Owner: @agent.base.eth
  - Package(s): client
  - Description: Add loading/empty states, error banners, and skeletons.

## Done
- [x] Add AGENTS.md and TODOS.md
  - Notes: Contributor guide and task list scaffolding committed.
