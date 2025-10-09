import { MINT_STEP_SEQUENCE } from "shared";
import type { MintStepExecutor } from "../types";

const PLACEHOLDER_REGEX = /\{([a-zA-Z0-9_]+)\}/g;

const placeholderResolvers: Record<string, (ctx: Parameters<MintStepExecutor["computeIdempotencyKey"]>[0]) => string | undefined> = {
  hexId: (ctx) => ctx.run.hexId,
  purchaser: (ctx) => ctx.run.purchaserAddress,
  serverWallet: (ctx) => ctx.getState<string>("serverWalletAddress"),
  serverWalletAddress: (ctx) => ctx.getState<string>("serverWalletAddress"),
  groupId: (ctx) => ctx.getState<string>("agentsGroupId"),
  inboxId: (ctx) => ctx.getState<string>("serverInboxId"),
};

function buildIdempotencyKey(template: string, ctx: Parameters<MintStepExecutor["computeIdempotencyKey"]>[0]) {
  return template.replace(PLACEHOLDER_REGEX, (_, token) => placeholderResolvers[token]?.(ctx) ?? token);
}

export const STEPS: MintStepExecutor[] = MINT_STEP_SEQUENCE.map((definition) => ({
  name: definition.name,
  definition,
  async computeIdempotencyKey(ctx) {
    return buildIdempotencyKey(definition.idempotencyKeyTemplate, ctx);
  },
  async run(ctx) {
    ctx.logger.warn("Step executor not yet implemented", {
      step: definition.name,
    });
    return {
      status: "skipped" as const,
      reason: "not_implemented",
    };
  },
}));

