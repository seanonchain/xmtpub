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

## Backlog (Prioritized)

### P0 – Launch Blockers
- [x] Agent: add x402 wallet + payment plumbing
  - Owner: @agent.base.eth
  - Package(s): agent
  - Description: Port the reference `x402` wallet workflow (Coinbase CDP purchaser/seller accounts, env wiring) so the agent can settle paywalled HTTP/tool calls.
  - Acceptance Criteria: Agent loads CDP credentials from env, provisions/funds purchaser wallet on Base or Base Sepolia, and wraps outbound fetch/MCP clients with `x402-fetch`/`x402-mcp` helpers.
  - Test Plan: Run agent build; inspect startup logs for purchaser/seller addresses and confirm payment context creation.
  - Notes: Reference `client/vercel-labs-x402-ai-starter-example.txt` for canonical setup.

- [x] Agent: post-payment action hook
  - Owner: @agent.base.eth
  - Package(s): agent
  - Description: After a successful `x402` payment, invoke a deterministic handler that logs the receipt and triggers the agreed API/tool action.
  - Acceptance Criteria: Receipt includes tx hash/network/amount, follow-up handler executes exactly once per settlement, and downstream Supabase/tool effects are observable.
  - Test Plan: Use the new payment context `wrapFetch` helper with a mocked paywalled response containing an `x402-payment-response` header; verify the handler logs the receipt and writes a Trollbox message.
  - Notes: Payment metadata surfaces via `_meta["x402.payment-response"]` (see reference repo ToolOutput component).
- [x] Apply Supabase schema
  - Owner: @agent.base.eth
  - Package(s): root
  - Description: Run `supabase/schema.sql` in the Supabase project to create tables, indexes, policies, and the `room_search_index` materialized view.
  - Acceptance Criteria: All objects exist; RLS policies enabled; no SQL errors.
  - Test Plan: Query each table with anon key (read) and verify service-role can insert into `trollbox_messages` only via API.
  - Notes: Added `bun run supabase:apply` script (requires `SUPABASE_DB_URL`) to execute schema + realtime setup.

- [x] Enable Realtime on tables
  - Owner: @agent.base.eth
  - Package(s): supabase
  - Description: Turn on `postgres_changes` for `rooms`, `messages`, and `trollbox_messages` so the client subscriptions receive events.
  - Acceptance Criteria: Manual inserts trigger realtime payloads visible in the client console.
  - Test Plan: Insert a `messages` row; observe UI update without reload.
  - Notes: `supabase/apply.ts` automatically adds the tables to `supabase_realtime` publication.

- [x] Configure environment variables
  - Owner: @agent.base.eth
  - Package(s): client, server
  - Description: Populate `.env` files with Supabase URL/keys and OnchainKit API key for local dev.
  - Acceptance Criteria: `bun run dev` starts without missing env warnings; client loads rooms data.
  - Test Plan: Launch dev stack; verify wallet connect renders and Supabase queries succeed.

- [ ] Base sign-in QA
  - Owner: @agent.base.eth
  - Package(s): client
  - Description: Exercise the Base Account + OnchainKit flow end-to-end to confirm Sign in with Base requests a fresh nonce, verifies on the server, registers an XMTP identity, and the wallet can post to the Trollbox without another signature prompt.
  - Acceptance Criteria: Base Account shows as a connect option, completes SIWB, Trollbox submission succeeds without an extra `signMessage` prompt, and Supabase records the post with the expected basename/address.
  - Test Plan: `bun --cwd client run dev`, connect via Base Account, complete SIWB, send Trollbox message, confirm realtime update and absence of a second signature dialog.

- [ ] Enable HTTPS for dev (WebAuthn)
  - Owner: @agent.base.eth
  - Package(s): client
  - Description: Add `vite-plugin-mkcert` (or similar) and serve Vite over HTTPS so wallet flows relying on WebAuthn succeed.
  - Acceptance Criteria: Dev server runs on HTTPS; wallet connect + signature succeed.
  - Test Plan: `bun --cwd client run dev` with HTTPS enabled; accept cert; complete Trollbox post.

- [ ] Trollbox end-to-end
  - Owner: @agent.base.eth
  - Package(s): client, server
  - Description: Verify the signed POST flow and Supabase insert for `trollbox_messages` from the UI.
  - Acceptance Criteria: Message appears in right panel realtime after submit; invalid signature is rejected.
  - Test Plan: Connect wallet, post valid + invalid signatures; observe results.

- [ ] Agent: Supabase persistence
  - Owner: @agent.base.eth
  - Package(s): agent
  - Description: Upsert `rooms`/`room_members` by conversation, insert `messages`, and keep `last_message_at` current in Supabase from the agent loop.
  - Acceptance Criteria: UI updates automatically when XMTP traffic arrives; duplicate inserts avoided.
  - Test Plan: Send message in XMTP dev env; observe room + message rows update live.

- [ ] Agent: routing and safety
  - Owner: @agent.base.eth
  - Package(s): agent
  - Description: Only respond to DMs or mentions (e.g., `agent.base.eth`), add rate limiting, and harden logging/error surfaces.
  - Acceptance Criteria: No actions on unrelated conversations; tool usage throttled; structured error logs emitted.
  - Test Plan: Send unrelated chatter; confirm agent ignores; send targeted command; tool executes once.

### P1 – Next Up
- [ ] Agent: persistence of display metadata
  - Owner: @agent.base.eth
  - Package(s): agent
  - Description: Resolve sender address via `client.preferences.inboxStateFromInboxIds` and store `basename`/`ens_name` alongside Supabase rows.
  - Acceptance Criteria: Trollbox + room views show Basename→ENS→address ordering when data is available.
  - Test Plan: Send XMTP message from known Basename/ENS user; verify UI shows enriched identity.

- [ ] Agent: tools for group management polish
  - Owner: @agent.base.eth
  - Package(s): agent
  - Description: Extend toolset to support adding members by Ethereum address (`addMembersByIdentifiers`) and surface tool errors clearly to the model.
  - Acceptance Criteria: Model can add addresses without prior inbox IDs; failures bubble up as tool errors.
  - Test Plan: Prompt agent to add a user by address in dev env; confirm membership change.

- [ ] Agent: deployment + storage
  - Owner: @agent.base.eth
  - Package(s): agent
  - Description: Document production Bun start command and configure persistent volume for XMTP sqlite DB.
  - Acceptance Criteria: Agent restarts cleanly with preserved state.
  - Test Plan: Restart process/container; ensure stream resumes without resync issues.

- [ ] Rooms/messages seed
  - Owner: @agent.base.eth
  - Package(s): supabase
  - Description: Seed minimal data so the UI is usable before the agent is live.
  - Acceptance Criteria: Recent + All rooms populate with sample rows; Chat view renders history.
  - Test Plan: Insert rows via SQL; verify UI displays seeded data.

### P2 – Polish
- [ ] Refresh strategy for search index
  - Owner: @agent.base.eth
  - Package(s): supabase
  - Description: Automate `room_search_index` refresh (cron/trigger) to keep FTS results current.
  - Acceptance Criteria: New member metadata appears in search within defined window.
  - Test Plan: Update `room_members`, run refresh job, confirm search hits.

- [ ] Frontend polish and error states
  - Owner: @agent.base.eth
  - Package(s): client
  - Description: Add loading/empty states, error banners, and skeletons across room, chat, and trollbox panels.
  - Acceptance Criteria: Each view displays friendly loading + empty UI; Supabase errors surface toasts.
  - Test Plan: Simulate slow network + Supabase failures; observe UI feedback.

## In Progress
- [x] Adopt Vercel chat theming
  - Owner: @agent.base.eth
  - Package(s): client
  - Description: Port `globals.css` theme variables from `vercel-labs-x402-ai-starter` into our Tailwind setup.
  - Acceptance Criteria: Tailwind tokens match the example; dark/light palette renders identically.
  - Test Plan: `bun --cwd client run dev`, visually confirm theme across chat layout.
  - Notes: Imported font/color tokens into `client/src/index.css`; set default font fallbacks.
- [x] Integrate Conversation & Message shells
  - Owner: @agent.base.eth
  - Package(s): client
  - Description: Replace chat transcript rendering with the example’s `Conversation`, `Message`, and related components.
  - Acceptance Criteria: Room chat scrolls with stick-to-bottom behaviour; XMTP messages display with new bubble styles.
  - Test Plan: Load a room, send/receive message, ensure scroll button + bubbles look correct.
  - Notes: Added chat components under `client/src/components/chat` and wired `ChatView` to use them.
- [x] Add Response renderer & Prompt composer
  - Owner: @agent.base.eth
  - Package(s): client
  - Description: Use `Response` for rich content and swap our composer for `PromptInput` variants.
  - Acceptance Criteria: Markdown renders like the example; composer handles enter-to-send and toolbar layout.
  - Test Plan: Send messages with formatting; verify composer interactions.
  - Notes: Added chat `Response` + prompt components and updated `ChatView` to render them.
- [x] Align read-only views with chat style
  - Owner: @agent.base.eth
  - Package(s): client
  - Description: Apply the new components to read-only XMTP history (e.g., Trollbox panel) and update documentation.
  - Acceptance Criteria: All chat transcripts share styling; AGENTS.md documents the usage.
  - Test Plan: Load Trollbox + rooms; confirm consistent appearance; review docs locally.
  - Notes: Updated Trollbox to use shared chat components and documented the change in `AGENTS.md`.

## Done
- [x] Add AGENTS.md and TODOS.md
  - Notes: Contributor guide and task list scaffolding committed.
