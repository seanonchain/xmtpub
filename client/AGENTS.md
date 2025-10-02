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

- Purchase and future dialogs now reuse `@/components/ui/Modal`, which handles overlay styling, escape-to-close, and scroll locking. Hook into it for any new modals so styling stays consistent.

## Grid & Shader System
- All shader metadata and color utilities now live in `shared/src/shaders`. Client code imports them via the `@shared` alias—see `HexagonalAgentGrid.tsx`, `HexagonCellRefactored.tsx`, and `ShaderRenderer.tsx`. Keep this alias (`@shared`: `../shared/src`) in `client/vite.config.ts` whenever we reorganise the shared package.
- `HexagonalAgentGrid` maps each active tile to a shader definition from `shaderDefinitions`. The randomiser respects the per-shader `weight` and requests the correct number of color phases (`colorCount`). Hex sizes are still 288 px by default, with 360 px canvases reserved for indices 0 (Blank), 7 (Orbital), and 11 (Cosmic) to match `useShaderAnimation`.
- Color choices come from `generateMultipleHexagonColors` / `generateHexagonColors`. These utilities enforce bright, high-saturation hues and minimum angular separation. The returned `names` array is already RGB hex strings—use those for badges/tooltips instead of re-deriving colors.
- `HexagonCellRefactored` consumes the shared phases and translates them to RGB via `phaseToRGB`. It coordinates hover/expand states with `useShaderAnimation`; blank tiles still expand on hover and collapse when the purchase modal is open.
- `ShaderRenderer` continues to manage a single WebGL2 context per canvas through `globalWebGLManager`. It imports shader definitions from `@shared/shaders/shaderDefinitions`, and still binds `colorPhases`/`colorPhases2` uniforms by offsetting each phase by ±2.094 radians to form triads. When adding a new shader, populate `colorCount`, `scale`, and `weight` so both the grid and any server-side consumers stay in sync.

## Testing & Debugging
- Use `bun run dev:client` for isolated client work. Real-time behaviour depends on Supabase publications for `rooms`, `messages`, and `trollbox_messages`—verify the MCP migration has run if data seems stale.
- For staging mock data, insert rows via the Supabase SQL editor or the MCP `execute_sql` tool. Ensure `sent_at` timestamps are UTC ISO strings because sort order depends on them.
- When debugging AI suggestions, remember the local `fetcher` in `ChatView` short-circuits to a stub acknowledgement. Replace it with a real `/api/agent-suggestions` endpoint once the server route exists.
