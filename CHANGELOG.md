# recent changes at the top

## Unreleased
- Added Supabase-backed system prompts for DM, group, and superadmin contexts with dynamic selection inside the agent runtime.
- Extended room metadata to persist participant inbox IDs, last XMTP message ids, and an optional originating conversation link for group chats.
- Cached per-conversation prompts in the agent runtime to avoid repeated Supabase lookups during message handling.
- Switched Trollbox posting to rely on the Base Account session (no per-message signatures) and style author badges consistently.
- Added XMTP v3 identity bootstrapping to the Base sign-in flow and introduced a shared SCW signer helper for wallet-backed registrations.
- Removed the legacy Base sign-in button from the header to prepare for a fresh implementation while keeping existing wallet session handling intact.
- Ensured Trollbox API requests carry cookies across origins by default and enabled CORS credentials on the server to keep Base-authenticated sessions valid when posting.
- Adjusted agent Supabase history queries to pull newest messages first and rebuild chronological context.
- Simplified reaction helpers to avoid redundant remove/add operations and skip empty removals.
- Replaced custom tool wrapper with direct `tool()` usage for cleaner configuration.
- Centralized room/member/message persistence helpers in `xmtp.ts` and reused them for inbound and queued actions.
- Split the agent main loop into composable helpers (`processMessageStream`, `handleIncomingMessage`, `createMediatorAgent`).
