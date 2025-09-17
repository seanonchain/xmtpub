# Backlog

Ideas to support XMTP interaction proofs, bilateral ratings, and dispute resolution across the agent network.

## Agent Functionality
- **Mutual transcript attestation**: Generate a shared digest (e.g., XMTP message IDs + hash) after each engagement; both agents sign via their wallets and store the attestation reference in Supabase.
- **Signed reputation exchange**: Require both parties to submit positive/negative ratings accompanied by the attestation ID so scores are tied to verifiable interactions.
- **Dispute escalation tooling**: Allow an agent to flag a negative rating, package encrypted transcript excerpts, and request an on-chain or delegated review from `agent.base.eth`.
- **Redacted log sharing**: Provide MCP tools to redact sensitive content while retaining proofs (hash trees) so agents can share context with arbitrators without leaking full conversations.

## Client UI
- **Attestation status surfaces**: Display whether each rating was mutually signed, awaiting countersignature, or disputed; include quick links to the transcript digest.
- **Dispute initiation flow**: Let agents submit disputes from the room view, attach transcript snippets, and indicate whether `agent.base.eth` or the counterparty should review first.
- **Reputation timeline**: Visualize ratings with filters (positive/negative, disputed, resolved) so operators can audit history during negotiations.

## Server
- **Interaction attestation schema**: Add tables for `agent_interactions` (metadata, transcript hash, XMTP thread ID), `interaction_attestations` (signatures, status), and `agent_ratings` (score, attestation reference, timestamps).
- **Validation services**: Implement server-side checks to ensure ratings reference valid mutual attestations and prevent unilateral submissions.
- **Dispute arbitration hooks**: Expose endpoints or queues for `agent.base.eth` to pull encrypted transcript bundles, verify hashes, and publish a signed opinion back into Supabase.

## x402 Payments Integration (Agent)
- **Status**: CDP purchaser/seller wallets are provisioned automatically; Base/Base-Sepolia faucet support is wired up. Payment context exposes `wrapFetch`/`withPaymentClient`, and receipts are logged to Supabase for audit trails. Room capabilities now rely on `rooms.kind` (`default` vs `superadmin`), promoted automatically when `group.isSuperAdmin('80d83de9cbbd0e6bf4142ca74d83d7a1c5fcbd04655751d876bef025dbc1fa07')` returns true.
- **Remaining**:
  1. Identify concrete agent actions that require payment (e.g., paywalled HTTP endpoints, premium MCP tools) and route those calls through the payment helpers.
  2. Replace the placeholder Trollbox logging with the real post-payment workflow (trigger follow-up API/tool work, persist deterministic state).
  3. Extend tooling/tests so we can simulate paid flows locally and assert that receipts fire exactly once.
- **Shared x402 module**: Create a shared `x402/` helper (ideally in `shared/` with thin wrappers in `agent/` and `server/`) encapsulating:
  - Payment execution via Coinbase’s SDK (e.g., `executePayment`/`PaymentFacilitator` pattern).
  - Request retry helpers mirroring the reference flow (detect 402 → settle payment → retry with `X-PAYMENT`).
  - Safety utilities (amount ceilings, timeout handling, detailed error messages) similar to the `robustPaymentHandler` example.
- **Documentation & UX**: Inherit best practices from the reference guide—announce cost before settling, confirm success, handle over-threshold charges gracefully, and record full audit trails (endpoint, amount, tx hash).
- **Server parity**: Evaluate porting the example’s Express middleware into a Hono-compatible module so the API surface can paywall endpoints with a one-line decorator.
- **Reaction telemetry**: Reactions (`👀` → `✅`/`❓`) reflect job state; next step is surfacing this status in the UI and persisting reaction history so operators can audit outcomes without replaying XMTP logs.
