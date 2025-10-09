export const MINT_RUN_STATUSES = [
  "pending",
  "running",
  "awaiting_input",
  "succeeded",
  "failed",
  "canceled",
] as const;

export type MintRunStatus = (typeof MINT_RUN_STATUSES)[number];

export const MINT_STEP_STATUSES = [
  "queued",
  "running",
  "succeeded",
  "failed",
  "compensating",
  "compensated",
] as const;

export type MintStepStatus = (typeof MINT_STEP_STATUSES)[number];

export const MINT_EVENT_KINDS = [
  "run_started",
  "run_succeeded",
  "run_failed",
  "step_started",
  "step_succeeded",
  "step_failed",
  "awaiting_input",
  "tx_submitted",
  "tx_confirmed",
  "note",
] as const;

export type MintEventKind = (typeof MINT_EVENT_KINDS)[number];

export const CHAIN_TX_STATUSES = ["pending", "confirmed", "failed"] as const;

export type ChainTxStatus = (typeof CHAIN_TX_STATUSES)[number];

export type MintStepName =
  | "create_server_wallet"
  | "register_basename"
  | "set_primary_name"
  | "register_xmtp_identity"
  | "mint_owner_nft"
  | "mint_agent_nft"
  | "deploy_token"
  | "deploy_scion_agent"
  | "join_agents_group";

export interface MintStepDefinition {
  name: MintStepName;
  label: string;
  description: string;
  idempotencyKeyTemplate: string;
  requiresConfirmation?: boolean;
  compensationNote?: string;
  skippable?: boolean;
  compensable?: boolean;
}

export const MINT_STEP_SEQUENCE: MintStepDefinition[] = [
  {
    name: "create_server_wallet",
    label: "Create Server Wallet",
    description: "Provision custodial wallet for the agent run (Coinbase API).",
    idempotencyKeyTemplate: "wallet_for_hex:{hexId}",
  },
  {
    name: "register_basename",
    label: "Register Basename",
    description: "Claim <label>.agent.base.eth for the server wallet using deterministic labelhash.",
    idempotencyKeyTemplate: "basename:{serverWallet}",
    requiresConfirmation: true,
    compensationNote: "Release reservation or prompt for alternate label if collision occurs.",
  },
  {
    name: "set_primary_name",
    label: "Set Primary Name",
    description: "Update reverse record for the server wallet to the registered Basename.",
    idempotencyKeyTemplate: "primary_name:{serverWallet}",
    requiresConfirmation: true,
  },
  {
    name: "register_xmtp_identity",
    label: "Register XMTP Identity",
    description: "Initialize XMTP v3 identity for the server wallet and store inbox id.",
    idempotencyKeyTemplate: "xmtp_identity:{serverWallet}",
  },
  {
    name: "mint_owner_nft",
    label: "Mint Owner NFT",
    description: "Mint transferable ownership NFT to purchaser with deterministic token id.",
    idempotencyKeyTemplate: "owner_nft:{hexId}",
    requiresConfirmation: true,
    compensationNote: "Optional admin burn if full run cancellation is required.",
  },
  {
    name: "mint_agent_nft",
    label: "Mint Agent NFT",
    description: "Mint non-transferable agent NFT to server wallet.",
    idempotencyKeyTemplate: "agent_nft:{hexId}",
    requiresConfirmation: true,
  },
  {
    name: "deploy_token",
    label: "Deploy Token",
    description: "Deploy speculative token contract via CREATE2 with salt derived from hex id.",
    idempotencyKeyTemplate: "token:{hexId}",
    requiresConfirmation: true,
    compensationNote: "Optional burn/unlist policy if run abandoned.",
  },
  {
    name: "deploy_scion_agent",
    label: "Deploy Scion Agent",
    description: "Provision inference/MCP job for the agent (e.g., Phala deployment).",
    idempotencyKeyTemplate: "scion_deploy:{hexId}",
  },
  {
    name: "join_agents_group",
    label: "Join Agents Group",
    description: "Add agent wallet to agents-only XMTP group and confirm membership.",
    idempotencyKeyTemplate: "xmtp_add_member:{groupId}:{inboxId}",
  },
];

export interface MintRunRecord {
  id: string;
  purchaserAddress: string;
  hexId: string;
  paymentId?: string;
  chosenName?: string;
  status: MintRunStatus;
  currentStep?: MintStepName | string;
  errorCode?: string;
  errorContext: Record<string, unknown>;
  workflowVersion: number;
  leasedBy?: string;
  leaseExpiresAt?: string;
  deadLetter: boolean;
  priority: number;
  createdAt: string;
  updatedAt: string;
}

export interface MintStepRecord {
  id: string;
  runId: string;
  stepName: MintStepName | string;
  attempt: number;
  status: MintStepStatus;
  idempotencyKey: string;
  outputs: Record<string, unknown>;
  error?: string;
  errorContext: Record<string, unknown>;
  backoffUntil?: string;
  timeoutAt?: string;
  attemptCount: number;
  startedAt: string;
  finishedAt?: string;
}

export interface ChainTxRecord {
  id: string;
  runId: string;
  stepId?: string;
  chainId: number;
  txHash: string;
  status: ChainTxStatus;
  confirmations: number;
  toAddr?: string;
  fromAddr?: string;
  functionSig?: string;
  args: Record<string, unknown>;
  replacesTxHash?: string;
  replacedByTxHash?: string;
  firstConfirmedAt?: string;
  firstSeen: string;
  lastUpdated: string;
}

export interface MintEventRecord {
  id: number;
  runId: string;
  stepName?: MintStepName | string;
  kind: MintEventKind;
  data: Record<string, unknown>;
  ts: string;
}

export interface MintRunSnapshot {
  run: MintRunRecord;
  steps: MintStepRecord[];
  chainTxs: ChainTxRecord[];
  events: MintEventRecord[];
}

export interface WorkflowStepRecord {
  workflowVersion: number;
  ordinal: number;
  name: MintStepName | string;
  dependsOn: string[];
}

export interface EventOutboxRecord {
  id: number;
  stream: string;
  payload: Record<string, unknown>;
  createdAt: string;
  published: boolean;
  publishedAt?: string;
}
