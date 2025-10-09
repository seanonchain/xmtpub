import { Hono } from "hono";
import { cors } from "hono/cors";
import { loadEnv } from "./env";
import { trollboxRoute } from "./routes/trollbox";
import { shaderGifRoute } from "./routes/shaderGif";
import { authRoute } from "./routes/auth";
import { feedRoute } from "./routes/feed";
import { mintsRoute } from "./routes/mints";
import { configureSessionStore } from "./session";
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

if (env.SUPABASE_URL && env.SUPABASE_SERVICE_ROLE_KEY) {
  configureSessionStore({
    supabaseUrl: env.SUPABASE_URL,
    serviceRoleKey: env.SUPABASE_SERVICE_ROLE_KEY,
  });
}

const allowedOrigins =
  env.CORS_ORIGINS?.split(",")
    .map((value: string) => value.trim())
    .filter((value: string) => Boolean(value)) ?? [];
const isProd = process.env.NODE_ENV === "production";

export const app = new Hono()
  .use(
    cors({
      origin: (origin) => {
        const fallback = allowedOrigins[0] ?? "http://localhost:5173";
        if (!origin) return fallback;
        if (allowedOrigins.length === 0) {
          if (isProd) {
            console.warn(
              "CORS_ORIGINS is not set in production; defaulting to dev fallback origin.",
            );
            return "http://localhost:5173";
          }
          // Dev: reflect request origin to ease local development
          return origin;
        }
        return allowedOrigins.includes(origin) ? origin : fallback;
      },
      allowMethods: ["GET", "POST", "OPTIONS"],
      allowHeaders: ["content-type", "authorization", "x-requested-with"],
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
feedRoute(app, env);
mintsRoute(app, env);

export default app;
