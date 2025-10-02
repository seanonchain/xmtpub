import { Hono } from "hono";
import { cors } from "hono/cors";
import { loadEnv } from "./env";
import { trollboxRoute } from "./routes/trollbox";
import { shaderGifRoute } from "./routes/shaderGif";
import { authRoute } from "./routes/auth";
import type { ApiResponse } from "shared";

const env = (() => {
  try {
    return loadEnv();
  } catch {
    // Provide defaults for dev if env missing; routes needing env will fail fast
    return { SUPABASE_SERVICE_ROLE_KEY: "", SUPABASE_URL: "", PORT: 3000 } as any;
  }
})();

export const runtimeEnv = env;

const allowedOrigins = env.CORS_ORIGINS?.split(",")
  .map((value: string) => value.trim())
  .filter((value: string) => Boolean(value)) ?? [];

export const app = new Hono()
  .use(
    cors({
      origin: (origin) => {
        if (!origin) {
          return allowedOrigins[0] ?? "http://localhost:5173";
        }
        if (allowedOrigins.length === 0) {
          return origin;
        }
        return allowedOrigins.includes(origin) ? origin : allowedOrigins[0];
      },
      allowMethods: ["GET", "POST", "OPTIONS"],
      allowHeaders: ["*"],
      credentials: true,
    }),
  )
  .get("/", (c) => c.text("Hello Hono!"))
  .get("/hello", async (c) => {
    const data: ApiResponse = { message: "Hello BHVR!", success: true };
    return c.json(data, { status: 200 });
  });

// API routes
authRoute(app);
if (env.SUPABASE_URL && env.SUPABASE_SERVICE_ROLE_KEY) {
  trollboxRoute(app, env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY);
}

shaderGifRoute(app);

export default app;

