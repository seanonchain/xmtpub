Multi-step approach to Context Engineering

0. Tasks
- Operating on a task basis. Store all intermediate context in markdown files in tasks/<task-id>/ folders.
- Use semantic task id slugs

1. Research
- Find existing patterns in this codebase
- Search internet if relevant
- Start by asking follow up questions to set the direction of research
- Report findings in research.md file

2. Planning
- Read the research.md in tasks for <task-id>.
- Based on the research come up with a plan for implementing the user request. We should reuse existing patterns, components and code where possible.
- If needed, ask clarifying questions to user to understand the scope of the task
- Write the comprehensive plan to plan.md. The plan should include all context required for an engineer to implement the feature.

3. Implementation
a. Read. plan.md and create a todo-list with all items, then execute on the plan.
b. Go for as long as possible. If ambiguous, leave all questions to the end and group them.

# Repository Guide

## Platform Overview
- Scion lists XMTP groups and their public metadata so people can discover conversations surfaced by the agent.
- Supabase stores rooms, membership rosters, per-room message history, and an open “trollbox” chat that anyone can write to after proving wallet ownership.
- Realtime updates propagate through Supabase channels so the React client reflects new rooms/messages without page reloads.
- An XMTP agent (Bun runtime) listens to incoming conversations, optionally manipulates groups via AI-driven tool calls, and records activity in Supabase for the UI.

## Runtime Architecture
- **Agent → Supabase**: `agent/src/index.ts` streams XMTP traffic, filters text messages, optionally invokes OpenAI tools (create groups, add members, etc.), then persists each XMTP message. TODOs note that room/membership upserts are still pending.
- **Server → Supabase**: `server/src/routes/trollbox.ts` exposes `POST /api/trollbox`. It now reads the Base Account session cookie set during `/api/auth/verify` (no per-message signature) before inserting into `trollbox_messages`.
- **Client ← Supabase**: Frontend queries and subscribes to `rooms`, `messages`, and `trollbox_messages`. Hooks in `client/src/lib` encapsulate pagination, search, and realtime listeners.
- **Wallet Auth**: Wagmi’s `baseAccount` connector plus Coinbase OnchainKit provide Base-only Sign in with Ethereum flows; injected wallets are no longer supported for Trollbox access.

### XMTP SDK Usage
- We standardize on `@xmtp/node-sdk` across surfaces: the agent and server import the Node build, while the web client consumes the browser build from the same package to avoid the legacy `@xmtp/xmtp-js` dependency.

## Workspaces
- **client/** (Vite + React 19)
  - Routes in `client/src/routes` render a three-column layout: room lists, the active chat transcript, and the Trollbox panel.
  - `useInfiniteRooms`, `useRoomMessages`, and `useTrollboxRealtime` provide Supabase-backed data with realtime updates.
  - Coinbase OnchainKit handles identity display (`DisplayName`, header wallet dropdown) while the `baseAccount` connector supplies Sign in with Base capabilities to Wagmi.
  - Chat transcripts and composers reuse conversation/prompt components adapted from Vercel’s x402 AI starter for consistent styling across rooms and the Trollbox.
  - Searching uses the `room_search_index` materialized view (FTS) with fallback to `ILIKE`.
  - Successful Base sign-in now seeds an XMTP v3 identity via `ensureXmtpIdentity` and establishes a session cookie used for Trollbox posts (no per-message signatures).

- **server/** (Hono API)
- `server/src/index.ts` bootstraps Hono with CORS, a hello route, configures the session store, and mounts `trollboxRoute` when Supabase creds exist, exporting the configured app + runtime env.
  - `env.ts`/`env.test.ts` enforce required Supabase env vars; defaults let basic routes run without Supabase during dev.
  - `serverSupabase` creates a service-role Supabase client for server-only writes.
  - `server/src/serve.ts` is the Bun entry that `bun run dev` watches; it reuses a cached `Bun.serve` handle (`globalThis.__scionPlatformServer`) so hot reloads don’t trip `EADDRINUSE`.
- `trollboxRoute` now trusts the Base Account session cookie set during `/api/auth/verify`; per-message EOA signatures are no longer required.
- Sessions persist to Supabase (`public.auth_sessions`) with a 7-day TTL. The server prunes expired rows on write, and an hourly pg_cron job (`cleanup_auth_sessions`) removes anything stale.

- **agent/** (XMTP automation)
  - Validates env for XMTP keys, Supabase, and OpenAI (`agent/src/env.ts`).
  - Creates an XMTP client with encrypted local db, syncs history, streams messages, and pipes content through the Vercel AI SDK (`streamText`) using GPT-5 mini.
  - Tooling (`agent/src/tools.ts`) supports group creation, membership changes, metadata updates, and sending replies. Logs tool usage per step.
  - Persists rooms, membership rosters, and message history into Supabase; remaining TODOs focus on smarter routing/response behaviour. Supabase service-role credentials are required.
  - Emits normalized feed events (`agent_feed_events`) for every inbound user message, agent response, and queued tool send via `createFeedPublisher` (`agent/src/feed.ts`), which powers the `/feed` dashboard without exposing Supabase keys to the client.
  - Core identity helpers (`normalizeInboxId`, `resolveMemberIdentities`, `ensureRoomRecord`, etc.) live in `agent/src/xmtp.ts` and are shared between the main loop and tools.

- **shared/**
  - Exposes `createSigner` and encryption-key helpers for XMTP along with shared types (e.g., `ApiResponse`).
  - `shared/src/x402/` centralizes Coinbase CDP wallet bootstrap, `wrapFetchWithPayment`/`withPaymentClient`, and uniform receipt parsing for all packages.
  - Bun tests cover signer compatibility with Viem and encryption key validation.

## Supabase Schema Highlights (`supabase/schema.sql`)
- `rooms`, `room_members`, and `messages` capture the XMTP graph; `last_message_at` powers the “Recent” and infinite lists.
- `trollbox_messages` stores signed submissions from the web client.
- `auth_sessions` persists Base Account session cookies with a 7-day TTL so the server can share auth across restarts.
- `room_search_index` materialized view drives FTS-based search across room names + member identities. We rebuild it when the agent runs or via Supabase cron if freshness is critical.
- RLS policies allow public read-only access while service-role keys perform inserts/updates.

### Working with Supabase via MCP
- Codex exposes a Supabase MCP server (`npx -y @supabase/mcp-server-supabase@latest`). Tools cover migrations, SQL, logs, and project metadata.
- Typical schema workflow: run `/mcp`, choose the Supabase server, then call `apply_migration` with `project_id: kmgpksdrzmawjrxzupih` and the SQL from `supabase/schema.sql`. This handles tables, indexes, RLS, and adds `rooms`, `room_members`, `messages`, `trollbox_messages`, `auth_sessions` to `supabase_realtime`.
- After schema apply, use `list_tables`/`list_migrations` to verify structure, `execute_sql` for read/update tasks, and `generate_typescript_types` if new columns are added.
- Assumptions baked into the agent/client:
  - `rooms.last_message_at` is maintained by the agent and drives ordering.
  - `messages.sent_at` is the canonical XMTP timestamp (UTC ISO strings).
  - `room_members` upserts are idempotent; rows can be deleted when someone leaves.
  - `trollbox_messages` is append-only; server verifies signatures before inserting.
- Realtime relies on the tables being in the `supabase_realtime` publication (MCP script above ensures this).
- `cleanup_auth_sessions` pg_cron job deletes expired sessions hourly; re-run the migration if the job needs to be recreated after a reset.
  - Public clients use the anon key (read-only); server and agent use the service role for inserts.

## Environment Contracts
- Client expects `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, and `VITE_PUBLIC_ONCHAINKIT_API_KEY`. HTTPS is still required for wallet WebAuthn during dev (see TODO about `vite-plugin-mkcert`).
- Server requires `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, and optional `PORT`.
- Agent requires XMTP wallet + DB encryption keys, Supabase creds, OpenAI key, and `XMTP_ENV` selection.

## Operational Notes
- Realtime must be enabled in Supabase on `rooms`, `messages`, `trollbox_messages`, and `auth_sessions` for the UI to live-update.
- Trollbox posts rely on the Base Account session cookie; after sign-in the client sends messages directly without re-signing each submission.
- The server prunes expired sessions on each write, but pg_cron also runs `cleanup_auth_sessions` every hour to keep the table tidy.
- Agent currently responds to every inbound text; TODOs call out the need for DM/mention routing and richer persistence.
- `TODOS.md` enumerates remaining scoped tasks—keep it authoritative when reprioritising work.

## x402 Payments Integration
- See `client/vercel-labs-x402-ai-starter-example.txt` for a comprehensive pattern: Coinbase CDP wallets, `x402-next` middleware, and payment metadata surfaced to the UI via `_meta["x402.payment-response"]`.
- `shared/src/x402/index.ts` provisions purchaser/seller CDP accounts, wraps `wrapFetchWithPayment`, and normalises receipts—always pull your payment context from there so agent/server logic stays in sync.
- Agents should call `createPaymentContext(env)` (re-exported via `agent/src/payments.ts`) to obtain `wrapFetch`, `withPaymentClient`, and receipt subscribers. Add `CDP_API_KEY_ID`, `CDP_API_KEY_SECRET`, `CDP_WALLET_SECRET`, and `NETWORK` to the agent env contract.
- For paid MCP/agent tools, wrap clients with `withPayment` (exposed via the shared helper) and propagate the payment metadata into the tool result before handing it back to the model.
- On successful payment, persist/log the receipt (tx hash, network, amount) and trigger the agreed follow-up action (e.g., call an API or internal tool). Handlers must be idempotent to cope with AI retries.

## Agent Reactions & Status Signals
- Reactions let the agent acknowledge work without adding chat noise. Upon receiving any actionable message, the agent immediately reacts with `👀` to the source message.
- Default prompts include a stitched summary of the last 25 messages from Supabase; if the model still needs context it can invoke the `full_history` tool (available for all room kinds) to stream the complete transcript.
- In group conversations where the agent owns or has been promoted, a successful action replaces the `👀` reaction with `✅`. Failures swap it for `❓` and trigger a DM to the requester summarizing the issue.
- Reactions use `@xmtp/content-type-reaction`; make sure the codec is registered when instantiating the XMTP client. Messages store their reaction metadata locally so UI surfaces can render the status without extra queries.
- For follow-up DM notifications, the agent opens or reuses a DM with the requester’s inbox ID (falls back to the original DM if already in one).

## Repository Guidelines

### Project Structure & Module Organization
- Monorepo managed by Turbo and Bun workspaces: `client/` (Vite + React), `server/` (Hono), `shared/` (types/utilities).
- Source lives under `src/` in each package; build outputs to `dist/` where applicable.
- Path aliases: client uses `@/*` (e.g., `import Header from '@/components/Header'`); root aliases include `@client/*`, `@server/*`, `@shared/*`.
- Shared exports via `shared/src/index.ts` (e.g., `export * from './types'`).

### Build, Test, and Development Commands
- Install: `bun install` (root; builds `shared` and `server` postinstall).
- Dev (all): `bun run dev` (preferred startup command) • Client only: `bun run dev:client` • Server only: `bun run dev:server`.
- Build (all): `bun run build` • Client: `bun run build:client` • Server: `bun run build:server`.
- Lint: `bun run lint` • Type-check: `bun run type-check` • Tests: `bun run test`.

# CRITICAL: Use ripgrep, not grep
NEVER use grep for project-wide searches (slow, ignores .gitignore). ALWAYS use rg.
- `rg "pattern"` # to search content
- `rg --files | rg "name"` # to find files
- `rg -t python "def"` # language filters
## File finding
- Prefer `fd` (or `fdfind` on Debian/Ubuntu). Respects .gitignore.
## JSON
- Use `jq` for parsing and transformations.

> **Note:** The Codex CLI runs Bun commands directly; pass `--filter` flags or change directories instead of using `bun --cwd ...` to prevent sandbox issues.

### Coding Style & Naming Conventions
- Language: TypeScript (strict). Prefer named exports in `shared/`.
- React: PascalCase component names; keep file names lowercase or kebab-case (e.g., `button.tsx`).
- Routing (client): TanStack Router file-based routes under `client/src/routes/` (e.g., `__root.tsx`, `index.tsx`).
- Linting: ESLint configured in `client/` (`eslint.config.js`). Run `bun run lint` before PRs.

### Testing Guidelines
- No tests included yet. Turbo tracks common patterns: `**/*.test.ts(x)`, `**/*.spec.ts(x)`, `__tests__/`.
- Recommendation: use Vitest for `client/`, and Vitest or Bun’s test runner for `server/`.
- Run all tests via `bun run test` (wired through Turbo). Keep tests colocated near code.

### Commit & Pull Request Guidelines
- Use Conventional Commits (e.g., `feat: add typed API client`, `fix: handle CORS error`).
- PRs: include a clear description, linked issues, and screenshots for UI. Note env/config changes.
- Required: `bun run lint`, `bun run type-check`, and `bun run build` pass for changed packages.

### Security & Configuration Tips
- Environment: client reads `VITE_*` (e.g., `VITE_SERVER_URL`); set in `.env.local`.
- Do not commit `.env*`. Turbo watches env files but they should remain local.
- Validate server endpoints locally at `http://localhost:3000` (default) or your configured port.
- After any code change, run `bun run update:changelog` (or edit `CHANGELOG.md` manually) so the changelog stays current.

### Task Tracking (TODOS.md)
- Read and maintain `TODOS.md` at the repo root.
- Add all new tasks there. Only mark tasks done after the related feature/fix is tested and correct.
- Use checkboxes: `- [ ]` open, `- [x]` done; include owner, package(s), and brief test notes.
- See `TODOS.md` for the task template and sections.

### AI SDK (Vercel) – Agent Basics
- Core functions: `generateText` and `streamText` (text + tool calls), `generateObject` and `streamObject` (typed data via Zod). Prefer `streamText` for interactive, `generateText` for jobs/automation.
- Tools: define with `tool({ description, inputSchema, execute })`. Pass as `tools: { name: tool(..) }`. Model may emit a tool call; your `execute` returns the result.
- Multi-step: enable loops with `stopWhen(...)`. The SDK re-invokes the model with tool results until stop. Use `onStepFinish` for logging/metrics; `prepareStep` to adjust model, tool choice, or messages.
- Controls: `toolChoice` (`auto|required|none|{tool}`), `activeTools`, dynamic tools via `dynamicTool`, generator `execute` for streaming tool results. Access `response.messages` to append assistant/tool messages to history.

### XMTP Agent Guidelines (Node SDK v2)
- Use `@xmtp/node-sdk` (v2.0.2+), ESM TypeScript only. Do not use `@xmtp/xmtp-js`. Validate env early (`WALLET_KEY`, `DB_ENCRYPTION_KEY`, `XMTP_ENV`).
- Init pattern: `const signer = createSigner(WALLET_KEY); const dbKey = getEncryptionKeyFromHex(DB_ENCRYPTION_KEY); const client = await Client.create(signer, { dbEncryptionKey: dbKey, env: XMTP_ENV });` Never use “topics”.
- Sync + stream: `await client.conversations.sync(); const stream = client.conversations.streamAllMessages();` Always filter self: `if (msg.senderInboxId.toLowerCase() === client.inboxId.toLowerCase()) continue;` Gate on text: `msg.contentType?.typeId === 'text'`.
- Conversations: DMs and Groups both support `members()`. Use `instanceof Group` / `Dm` for specifics. Resolve addresses via `client.preferences.inboxStateFromInboxIds([inboxId])` (not `message.sender()`). Use `toLowerCase()` for all id/address comparisons.
- Groups: create with `client.conversations.newGroup(inboxIds, { groupName, groupDescription, groupImageUrlSquare })`. Add by address with `addMembersByIdentifiers([{ identifier, identifierKind: IdentifierKind.Ethereum }])`. Manage admins with `addAdmin/removeAdmin`.
- Errors: use `try/catch (e: unknown)` and narrow. Keys: prefer built-in `yarn gen:keys` to produce `WALLET_KEY` and `DB_ENCRYPTION_KEY`.

### October 2025 Updates — Sidebar & Worker
- Sidebar polish: `client/src/components/ui/sidebar.tsx` now derives active state via TanStack Router, retints icons, and exposes eager prefetch; `AppSidebar` sets `prefetch` for `/grid` and highlights Trollbox via `?panel=trollbox`.
- Home layout simplified: room lists moved into the main column (`client/src/routes/index.tsx`); Trollbox remains the secondary column on large viewports.
- Chat composer now uses `@ai-sdk/react` `useChat` with XMTP transport; pending XMTP sends merge with Supabase history until the agent confirms.
- `client/src/lib/xmtp.ts` caches XMTP clients per wallet, reusing the signer and avoiding duplicate registration prompts.
- Worker startup guard: `worker/src/index.ts` skips orchestrator boot during dev when Supabase env vars are undefined, logging a warning instead of crashing `turbo dev`.
- Type safety fixes applied to Bun WebSocket handlers (`server/src/routes/feed.ts`, `server/src/routes/mints.ts`), ensuring `readyState` comparisons use `globalThis.WebSocket.OPEN` and callback args are typed.
