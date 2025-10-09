export type LogLevel = "debug" | "info" | "warn" | "error";

export interface Logger {
  debug(message: string, meta?: Record<string, unknown>): void;
  info(message: string, meta?: Record<string, unknown>): void;
  warn(message: string, meta?: Record<string, unknown>): void;
  error(message: string, meta?: Record<string, unknown>): void;
}

export function createLogger(scope: string): Logger {
  function log(level: LogLevel, message: string, meta?: Record<string, unknown>) {
    const payload = meta && Object.keys(meta).length > 0 ? ` ${JSON.stringify(meta)}` : "";
    console[level === "warn" ? "warn" : level](
      `[mint-worker][${scope}][${level.toUpperCase()}] ${message}${payload}`,
    );
  }

  return {
    debug: (message, meta) => log("debug", message, meta),
    info: (message, meta) => log("info", message, meta),
    warn: (message, meta) => log("warn", message, meta),
    error: (message, meta) => log("error", message, meta),
  };
}

