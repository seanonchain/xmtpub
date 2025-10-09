import { createLogger } from "./logger";

const logger = createLogger("outbox-relay");

export async function runOutboxRelay() {
  logger.warn("outbox relay not yet implemented; server streaming handles realtime delivery for now");
}
