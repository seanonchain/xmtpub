import { z } from "zod";

export const Env = z.object({
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(10),
  SUPABASE_URL: z.string().url(),
  PORT: z.coerce.number().default(3000),
  CORS_ORIGINS: z.string().optional(),
});

export type Env = z.infer<typeof Env>;

export function loadEnv(): Env {
  const parsed = Env.safeParse(process.env);
  if (!parsed.success) {
    console.error(parsed.error.flatten().fieldErrors);
    throw new Error("Missing or invalid env vars for server");
  }
  return parsed.data;
}
