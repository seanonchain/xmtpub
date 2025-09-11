# Repository Guidelines

## Project Structure & Module Organization
- Monorepo managed by Turbo and Bun workspaces: `client/` (Vite + React), `server/` (Hono), `shared/` (types/utilities).
- Source lives under `src/` in each package; build outputs to `dist/` where applicable.
- Path aliases: client uses `@/*` (e.g., `import { Button } from '@/components/ui/button'`); root aliases include `@client/*`, `@server/*`, `@shared/*`.
- Shared exports via `shared/src/index.ts` (e.g., `export * from './types'`).

## Build, Test, and Development Commands
- Install: `bun install` (root; builds `shared` and `server` postinstall).
- Dev (all): `bun run dev` • Client only: `bun run dev:client` • Server only: `bun run dev:server`.
- Build (all): `bun run build` • Client: `bun run build:client` • Server: `bun run build:server`.
- Lint: `bun run lint` • Type-check: `bun run type-check` • Tests: `bun run test`.
- Client preview: `bun -C client run preview`.

## Coding Style & Naming Conventions
- Language: TypeScript (strict). Prefer named exports in `shared/`.
- React: PascalCase component names; keep file names lowercase or kebab-case (e.g., `button.tsx`).
- Routing (client): TanStack Router file-based routes under `client/src/routes/` (e.g., `__root.tsx`, `index.tsx`).
- Linting: ESLint configured in `client/` (`eslint.config.js`). Run `bun run lint` before PRs.

## Testing Guidelines
- No tests included yet. Turbo tracks common patterns: `**/*.test.ts(x)`, `**/*.spec.ts(x)`, `__tests__/`.
- Recommendation: use Vitest for `client/`, and Vitest or Bun’s test runner for `server/`.
- Run all tests via `bun run test` (wired through Turbo). Keep tests colocated near code.

## Commit & Pull Request Guidelines
- Use Conventional Commits (e.g., `feat: add typed API client`, `fix: handle CORS error`).
- PRs: include a clear description, linked issues, and screenshots for UI. Note env/config changes.
- Required: `bun run lint`, `bun run type-check`, and `bun run build` pass for changed packages.

## Security & Configuration Tips
- Environment: client reads `VITE_*` (e.g., `VITE_SERVER_URL`); set in `.env.local`.
- Do not commit `.env*`. Turbo watches env files but they should remain local.
- Validate server endpoints locally at `http://localhost:3000` (default) or your configured port.

## Task Tracking (TODOS.md)
- Read and maintain `TODOS.md` at the repo root.
- Add all new tasks there. Only mark tasks done after the related feature/fix is tested and correct.
- Use checkboxes: `- [ ]` open, `- [x]` done; include owner, package(s), and brief test notes.
- See `TODOS.md` for the task template and sections.

## AI SDK (Vercel) – Agent Basics
- Core functions: `generateText` and `streamText` (text + tool calls), `generateObject` and `streamObject` (typed data via Zod). Prefer `streamText` for interactive, `generateText` for jobs/automation.
- Tools: define with `tool({ description, inputSchema, execute })`. Pass as `tools: { name: tool(..) }`. Model may emit a tool call; your `execute` returns the result.
- Multi‑step: enable loops with `stopWhen(...)`. The SDK re‑invokes the model with tool results until stop. Use `onStepFinish` for logging/metrics; `prepareStep` to adjust model, tool choice, or messages.
- Controls: `toolChoice` (`auto|required|none|{tool}`), `activeTools`, dynamic tools via `dynamicTool`, generator `execute` for streaming tool results. Access `response.messages` to append assistant/tool messages to history.

## XMTP Agent Guidelines (Node SDK v2)
- Use `@xmtp/node-sdk` (v2.0.2+), ESM TypeScript only. Do not use `@xmtp/xmtp-js`. Validate env early (`WALLET_KEY`, `DB_ENCRYPTION_KEY`, `XMTP_ENV`).
- Init pattern: `const signer = createSigner(WALLET_KEY); const dbKey = getEncryptionKeyFromHex(DB_ENCRYPTION_KEY); const client = await Client.create(signer, { dbEncryptionKey: dbKey, env: XMTP_ENV });` Never use “topics”.
- Sync + stream: `await client.conversations.sync(); const stream = client.conversations.streamAllMessages();` Always filter self: `if (msg.senderInboxId.toLowerCase() === client.inboxId.toLowerCase()) continue;` Gate on text: `msg.contentType?.typeId === 'text'`.
- Conversations: DMs and Groups both support `members()`. Use `instanceof Group` / `Dm` for specifics. Resolve addresses via `client.preferences.inboxStateFromInboxIds([inboxId])` (not `message.sender()`). Use `toLowerCase()` for all id/address comparisons.
- Groups: create with `client.conversations.newGroup(inboxIds, { groupName, groupDescription, groupImageUrlSquare })`. Add by address with `addMembersByIdentifiers([{ identifier, identifierKind: IdentifierKind.Ethereum }])`. Manage admins with `addAdmin/removeAdmin`.
- Errors: use `try/catch (e: unknown)` and narrow. Keys: prefer built‑in `yarn gen:keys` to produce `WALLET_KEY` and `DB_ENCRYPTION_KEY`.
