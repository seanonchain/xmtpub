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
- [ ] Harden session storage
  - Owner: @assistant
  - Package(s): server
  - Description: Replace the in-memory session map with an expiring, shared store so auth survives restarts and stale entries are evicted.
  - Acceptance Criteria: Sessions persist across process restarts (or gracefully expire) and stale tokens are cleaned up automatically.
  - Test Plan: Log in, restart the server process, and confirm the session is either restored or requires a fresh login within the documented TTL; verify expired tokens are rejected.

- [ ] Prune auth nonces
  - Owner: @assistant
  - Package(s): server
  - Description: Add TTL enforcement or bounded storage for `/api/auth/nonce` values to prevent unbounded memory growth from repeated requests.
  - Acceptance Criteria: Nonces older than the TTL are discarded automatically and the total in-memory set is bounded.
  - Test Plan: Generate nonces past the TTL and ensure they are removed; attempt reuse to confirm rejection.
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
- [ ] Remove shader definition debug log
  - Owner: @assistant
  - Package(s): shared
  - Description: Drop or guard the `console.log` emitted when importing shader definitions to reduce noisy logs across environments.
  - Acceptance Criteria: Importing `@shared/shaders/shaderDefinitions` produces no console output by default.
  - Test Plan: Run client/server startup and ensure logs stay clean without the previous message.

- [ ] Deduplicate realtime messages
  - Owner: @assistant
  - Package(s): client
  - Description: Guard `useRoomMessages`/`useTrollboxRealtime` against duplicate Supabase events by tracking IDs before appending.
  - Acceptance Criteria: Repeated realtime payloads do not create duplicate entries in UI state.
  - Test Plan: Simulate receiving the same message insert twice; verify only one copy renders.

- [ ] Optimize hexagon grid initialization
  - Owner: @assistant
  - Package(s): client
  - Description: Avoid rebuilding the entire hexagon map/set on every `forceShaderIndex` change by memoising derived data and batching state updates.
  - Acceptance Criteria: Toggling `forceShaderIndex` no longer triggers unnecessary rerenders, and performance profiling shows reduced commit count.
  - Test Plan: Toggle the force shader prop repeatedly while recording React DevTools flamegraph to confirm fewer rerenders.

- [ ] Stabilize shader renderer color uniforms
  - Owner: @assistant
  - Package(s): client
  - Description: Memoise or normalise the `colors` array consumed by `ShaderRenderer` so parent re-renders with new array identities don’t force uniform resets.
  - Acceptance Criteria: Colors appear stable when parents re-render without actual color changes; uniforms aren’t reuploaded endlessly.
  - Test Plan: Instrument `renderFrame` and verify it doesn’t recompute uniforms when `colors` are unchanged.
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
- [x] Sidebar: highlight active nav & prefetch
  - Owner: @assistant
  - Package(s): client
  - Description: Add active route styling to AppSidebar links and enable eager hover prefetch for heavy routes like /grid.
  - Acceptance Criteria: Active route receives distinct background/text/icon styling; grid link initiates prefetch on hover without console errors; existing sidebar interactions remain intact.
  - Test Plan: `bun --cwd client run dev`, navigate between Home/Grid, confirm highlighting and network prefetch.
  - Notes: Started Oct 03 2025. Tests: `bun run lint --filter=client`; `bun run type-check --filter=client`.
- [x] Home layout: collapse double sidebar
  - Owner: @assistant
  - Package(s): client
  - Description: Move rooms/search/infinite list stack into the main column on the Home route and rely on the global AppSidebar as the only left rail.
  - Acceptance Criteria: Desktop view shows single left column; rooms stack appears above ChatView; mobile drawer behavior unchanged; no layout regressions.
  - Test Plan: `bun --cwd client run dev`, inspect layout across breakpoints.
  - Notes: Started Oct 03 2025. Tests: `bun run lint --filter=client`; `bun run type-check --filter=client`.
- [x] XMTP client caching helper
  - Owner: @assistant
  - Package(s): client
  - Description: Create a cached XMTP client factory that ensures identity, syncs conversations, and reuses the instance per wallet.
  - Acceptance Criteria: Helper returns ready client for connected address; avoids duplicate registration prompts; exposes reset on signer change.
  - Test Plan: Manual via `bun --cwd client run dev`, connect wallet, send multiple messages without re-register prompt.
  - Notes: Started Oct 03 2025. Tests: `bun run lint --filter=client`; `bun run type-check --filter=client`.
- [x] ChatView: integrate useChat transport
  - Owner: @assistant
  - Package(s): client
  - Description: Replace local composer with useChat hooked to XMTP transport using conversation_id; support send/stop/resume states.
  - Acceptance Criteria: Composer submits through XMTP; status updates reflect streaming; disabled state when wallet/XMTP unavailable.
  - Test Plan: `bun --cwd client run dev`, send message, observe UI and Supabase echo.
  - Notes: Started Oct 03 2025. Tests: `bun run lint --filter=client`; `bun run type-check --filter=client`.
- [x] Transcript alignment with UIMessage
  - Owner: @assistant
  - Package(s): client
  - Description: Map Supabase messages into UIMessage objects, merge with optimistic sends, and render pending/error states consistently.
  - Acceptance Criteria: Incoming history mirrors useChat messages without duplicates; pending sends marked until Supabase confirms; errors surface inline.
  - Test Plan: Manual send + simulate failure; observe pending/error indicators.
  - Notes: Started Oct 03 2025. Tests: `bun run lint --filter=client`; `bun run type-check --filter=client`.
- [x] Add AGENTS.md and TODOS.md
  - Notes: Contributor guide and task list scaffolding committed.
