import { z } from "zod";

export const Env = z.object({
  WALLET_KEY: z.string().regex(/^0x[0-9a-fA-F]{64}$/),
  DB_ENCRYPTION_KEY: z.string().regex(/^[0-9a-fA-F]{64}$/),
  XMTP_ENV: z.enum(["local", "dev", "production"]).default("dev"),
  SUPABASE_URL: z.string().url(),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(10),
  OPENAI_API_KEY: z.string().min(10),
  CDP_API_KEY_ID: z.string().min(10),
  CDP_API_KEY_SECRET: z.string().min(10),
  CDP_WALLET_SECRET: z.string().min(10),
  NETWORK: z.enum(["base", "base-sepolia"]).default("base-sepolia"),
});

export type Env = z.infer<typeof Env>;

export function loadEnv(): Env {
  const parsed = Env.safeParse(process.env);
  if (!parsed.success) {
    console.error(parsed.error.flatten().fieldErrors);
    throw new Error("Missing or invalid env vars for agent");
  }
  return parsed.data;
}
