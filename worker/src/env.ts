import { z } from "zod";

const WorkerEnvSchema = z.object({
  SUPABASE_URL: z.string().url(),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(10),
  POLL_INTERVAL_MS: z.coerce.number().default(1500),
  MAX_STEP_RETRIES: z.coerce.number().default(5),
  BACKOFF_BASE_MS: z.coerce.number().default(3000),
  BACKOFF_MAX_MS: z.coerce.number().default(60000),
  RUN_ID_FILTER: z.string().optional(),
  XMTP_ENV: z.string().optional(),
  COINBASE_API_KEY: z.string().optional(),
  COINBASE_API_SECRET: z.string().optional(),
  COINBASE_ORG_ID: z.string().optional(),
  CDP_API_KEY_ID: z.string().optional(),
  CDP_API_KEY_SECRET: z.string().optional(),
  CDP_WALLET_SECRET: z.string().optional(),
  NETWORK: z.string().optional(),
  WORKER_ID: z.string().optional(),
});

export type WorkerEnv = z.infer<typeof WorkerEnvSchema>;

export function loadEnv(source: Record<string, unknown> = process.env): WorkerEnv {
  const result = WorkerEnvSchema.safeParse(source);
  if (!result.success) {
    console.error("Invalid worker env", result.error.flatten().fieldErrors);
    throw new Error("Worker env validation failed");
  }
  return result.data;
}
