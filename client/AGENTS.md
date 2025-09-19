# Client Agent Guide

## Room View Flow
1. `client/src/routes/index.tsx` keeps the open room in local state and hands it to `ChatView`. Sidebar components (`RecentRooms`, `SearchRooms`, `InfiniteRoomList`) hand back Supabase room objects (`RoomCard` preserves all fields).
2. `ChatView` pulls `room.id`, loads messages with `useRoomMessages`, and renders the transcript via the chat components. The hook fetches the most recent 100 messages, reverses them to chronological order, then subscribes to realtime inserts so new Supabase rows append in place.
3. The composer uses `useChat` from the Vercel AI SDK. Any helper logic (sanitisation, previews, fallbacks) should tolerate `input` being `undefined` immediately after mount or id changes—guard `input.trim()` accordingly.
4. Transcript avatars fall back to `sender_address` then `sender_inbox_id`. Display names rely on Coinbase OnchainKit (`DisplayName.tsx`) so wallet metadata shows automatically when addresses resolve on Base.

## Client Development Notes
- Supabase client lives in `client/src/lib/supabase.ts`; it disables session persistence. Prefer using the shared instance rather than recreating clients per hook.
- Wallet auth flows rely solely on the Base Account connector. `BaseSignInButton` requests the SIWB capability, verifies through `@/lib/base-auth`, and the header hides the button whenever the connector reports an active session.
- Data hooks (`useInfiniteRooms`, `useRoomMessages`, `useTrollboxRealtime`) already wire realtime subscriptions. When adding hooks ensure you unsubscribe on cleanup—follow the existing pattern with `supabase.removeChannel`.
- Search routes (`searchRooms`) expect the `room_search_index` materialized view to stay fresh. If you add new fields, update the view and the search helper together.
- UI primitives under `client/src/components/chat/` originate from Vercel's x402 starter. When extending conversation UIs, reuse these components so styling stays consistent.
- The Trollbox panel shares the three-column layout; changes to layout should keep the main center pane scrollable (`Conversation` uses `StickToBottom`).

## Testing & Debugging
- Use `bun run dev:client` for isolated client work. Real-time behaviour depends on Supabase publications for `rooms`, `messages`, and `trollbox_messages`—verify the MCP migration has run if data seems stale.
- For staging mock data, insert rows via the Supabase SQL editor or the MCP `execute_sql` tool. Ensure `sent_at` timestamps are UTC ISO strings because sort order depends on them.
- When debugging AI suggestions, remember the local `fetcher` in `ChatView` short-circuits to a stub acknowledgement. Replace it with a real `/api/agent-suggestions` endpoint once the server route exists.
