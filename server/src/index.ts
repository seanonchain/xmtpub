import { Hono } from "hono";
import { cors } from "hono/cors";
import { loadEnv } from "./env";
import { trollboxRoute } from "./routes/trollbox";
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

export const app = new Hono()
  .use(cors())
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

export default app;

// Start Bun server in dev/runtime environments
const basePort = Number.isFinite(env.PORT) ? env.PORT : 3000;
const portCandidates = [basePort, basePort + 1, basePort + 2, 0];

if (typeof Bun !== "undefined") {
  let boundPort: number | null = null;
  for (const candidate of portCandidates) {
    if (!Number.isFinite(candidate)) continue;
    try {
      const server = Bun.serve({ fetch: app.fetch, port: candidate });
      const actualPort = typeof server.port === "number" ? server.port : null;
      if (actualPort === null) {
        console.warn("Bun returned an undefined port; closing server and trying next candidate.");
        server.stop();
        continue;
      }
      boundPort = actualPort;
      console.log(`xmtpub server listening on http://localhost:${boundPort}`);
      break;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.warn(`Failed to bind on port ${candidate}: ${message}`);
    }
  }

  if (boundPort === null) {
    console.error("Unable to bind server on any candidate port. Exiting.");
    process.exit(1);
  }
}
