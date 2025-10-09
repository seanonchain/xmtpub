import { createLogger } from "./logger";
import type { MintRepository } from "./persistence";

const logger = createLogger("chain-watcher");

export async function runChainWatcher(_repo: MintRepository, _options?: { intervalMs?: number }) {
  logger.warn("chain watcher not implemented yet; TODO: poll chain_txs and update confirmations");
}
