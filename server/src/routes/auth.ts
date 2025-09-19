import { randomBytes } from "node:crypto";
import { Hono } from "hono";
import { z } from "zod";
import { createPublicClient, http } from "viem";
import { base } from "viem/chains";
import { setCookie, deleteCookie, getCookie } from "hono/cookie";
import { createSession, deleteSession as clearSession, SESSION_COOKIE } from "../session";

const nonces = new Set<string>();
const publicClient = createPublicClient({ chain: base, transport: http() });

const VerifyBody = z.object({
  address: z.string().regex(/^0x[a-fA-F0-9]{40}$/),
  message: z.string().min(1),
  signature: z.string().min(1),
});

function extractNonce(message: string): string | null {
  const byLabel = message.match(/^\s*Nonce:\s*([A-Za-z0-9-]{8,})/im);
  if (byLabel?.[1]) return byLabel[1];
  const bySuffix = message.trim().match(/([A-Za-z0-9-]{16,})$/);
  if (bySuffix?.[1] && nonces.has(bySuffix[1])) return bySuffix[1];
  return null;
}

export function authRoute(app: Hono) {
  const r = new Hono();

  r.get("/nonce", (c) => {
    const nonce = randomBytes(16).toString("hex");
    nonces.add(nonce);
    return c.text(nonce);
  });

  r.post("/verify", async (c) => {
    let payload: unknown;
    try {
      payload = await c.req.json();
    } catch {
      return c.json({ error: "Invalid JSON" }, 400);
    }

    const parsed = VerifyBody.safeParse(payload);
    if (!parsed.success) {
      return c.json({ error: "Invalid payload", details: parsed.error.flatten() }, 400);
    }

    const { address, message, signature } = parsed.data;
    const nonce = extractNonce(message);

    if (!nonce || !nonces.has(nonce)) {
      return c.json({ error: "Invalid or reused nonce" }, 400);
    }

    nonces.delete(nonce);

    const isValid = await publicClient.verifyMessage({
      address: address as `0x${string}`,
      message,
      signature: signature as `0x${string}`,
    });

    if (!isValid) {
      return c.json({ error: "Invalid signature" }, 401);
    }

    const { token } = createSession(address);
    const isSecure = c.req.url.startsWith("https://");
    setCookie(c, SESSION_COOKIE, token, {
      httpOnly: true,
      sameSite: "Lax",
      secure: isSecure,
      path: "/",
      maxAge: 60 * 60 * 24 * 7, // 7 days
    });

    return c.json({ ok: true });
  });

  r.post("/logout", (c) => {
    const sessionToken = getCookie(c, SESSION_COOKIE);
    if (sessionToken) {
      clearSession(sessionToken);
    }
    deleteCookie(c, SESSION_COOKIE, { path: "/" });
    return c.json({ ok: true });
  });

  app.route("/api/auth", r);
}
