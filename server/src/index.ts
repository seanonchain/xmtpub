import { Hono } from "hono";
import { cors } from "hono/cors";
import { loadEnv } from "./env";
import { trollboxRoute } from "./routes/trollbox";
import type { ApiResponse } from "shared/dist";

const env = (() => {
  try {
    return loadEnv();
  } catch {
    // Provide defaults for dev if env missing; routes needing env will fail fast
    return { SUPABASE_SERVICE_ROLE_KEY: "", SUPABASE_URL: "", PORT: 3000 } as any;
  }
})();

export const app = new Hono()
  .use(cors())
  .get("/", (c) => c.text("Hello Hono!"))
  .get("/hello", async (c) => {
    const data: ApiResponse = { message: "Hello BHVR!", success: true };
    return c.json(data, { status: 200 });
  });

// API routes
if (env.SUPABASE_URL && env.SUPABASE_SERVICE_ROLE_KEY) {
  trollboxRoute(app, env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY);
}

export default app;

// Start Bun server in dev/runtime environments
// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-ignore
if (typeof Bun !== "undefined") {
  // eslint-disable-next-line @typescript-eslint/ban-ts-comment
  // @ts-ignore
  Bun.serve({ fetch: app.fetch, port: env.PORT });
  console.log(`xmtpub server listening on http://localhost:${env.PORT}`);
}
