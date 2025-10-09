# Feed Integration TODO

- [x] Draft Supabase migration for `agent_feed_events` with indexes, RLS, and realtime publication.
- [x] Add shared TypeScript DTOs and constants in `shared/agent-feed.ts`.
- [x] Scaffold Hono feed routes (`server/src/routes/feed.ts`) including REST endpoints, Supabase realtime fanout, and WebSocket handling; wire into `server/src/index.ts`.
- [x] Implement agent event emission (server-side Vercel AI SDK wrappers) and ensure POST endpoint inserts into Supabase.
- [ ] Build client routes `/feed` and `/feed/$agentId` with realtime updates, filters, and charts; integrate into router and navigation.
- [ ] Create Supabase MCP scripts for migration + seeding; document retention cron and testing approach.
- [ ] Write automated tests: server route/unit tests, client component tests, and end-to-end smoke.
