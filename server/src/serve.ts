import app, { runtimeEnv } from "./index";

declare global {
  // eslint-disable-next-line no-var
  var __scionPlatformServer: ReturnType<typeof Bun.serve> | undefined;
}

const env = runtimeEnv;
const basePort = Number.isFinite(env.PORT) ? env.PORT : 3000;
const portCandidates = [basePort, basePort + 1, basePort + 2, 0];

const startServer = () => {
  const existingServer = globalThis.__scionPlatformServer;
  if (existingServer) {
    try {
      existingServer.stop();
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.warn(`Failed to stop previous server: ${message}`);
    }
    globalThis.__scionPlatformServer = undefined;
  }

  let runningServer: ReturnType<typeof Bun.serve> | null = null;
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
      runningServer = server;
      console.log(`Scion server listening on http://localhost:${actualPort}`);
      break;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.warn(`Failed to bind on port ${candidate}: ${message}`);
    }
  }

  if (runningServer) {
    globalThis.__scionPlatformServer = runningServer;
  } else {
    console.error("Unable to bind server on any candidate port. Exiting.");
    process.exit(1);
  }
};

if (typeof Bun !== "undefined") {
  startServer();
}
