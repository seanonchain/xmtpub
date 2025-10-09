import { randomBytes } from "node:crypto";
import { Hono } from "hono";
import { z } from "zod";
import { createPublicClient, http } from "viem";
import { parseSiweMessage } from "viem/siwe";
import { base } from "viem/chains";
import { setCookie, deleteCookie, getCookie } from "hono/cookie";
import { createSession, deleteSession as clearSession, SESSION_COOKIE } from "../session";

const NONCE_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_ACTIVE_NONCES = 5000;

type NonceRecord = {
  createdAt: number;
  expiresAt: number;
};

const nonces = new Map<string, NonceRecord>();

function pruneNonces(now = Date.now()) {
  for (const [value, record] of nonces) {
    if (record.expiresAt <= now) {
      nonces.delete(value);
    }
  }
}

function ensureNonceCapacity() {
  if (nonces.size < MAX_ACTIVE_NONCES) return;
  const iterator = nonces.keys();
  while (nonces.size >= MAX_ACTIVE_NONCES) {
    const oldest = iterator.next();
    if (oldest.done) break;
    nonces.delete(oldest.value);
  }
}

function issueNonce(): string {
  pruneNonces();
  ensureNonceCapacity();
  let nonce: string;
  do {
    nonce = randomBytes(16).toString("hex");
  } while (nonces.has(nonce));
  const now = Date.now();
  nonces.set(nonce, {
    createdAt: now,
    expiresAt: now + NONCE_TTL_MS,
  });
  return nonce;
}
const publicClient = createPublicClient({ chain: base, transport: http() });

const VerifyBody = z.object({
  address: z.string().regex(/^0x[a-fA-F0-9]{40}$/),
  message: z.string().min(1),
  signature: z.string().min(1),
});

export function authRoute(app: Hono) {
  const r = new Hono();

  r.get("/nonce", (c) => {
    const nonce = issueNonce();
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
    pruneNonces();

    let siwe;
    try {
      siwe = parseSiweMessage(message);
    } catch {
      return c.json({ error: "Invalid SIWE message" }, 400);
    }

    const nonce = siwe.nonce;
    if (!nonce) {
      return c.json({ error: "Missing nonce in SIWE message" }, 400);
    }

    const record = nonces.get(nonce);
    if (!record || record.expiresAt <= Date.now()) {
      nonces.delete(nonce);
      return c.json({ error: "Invalid or reused nonce" }, 400);
    }

    nonces.delete(nonce);

    if (siwe.address?.toLowerCase() !== address.toLowerCase()) {
      return c.json({ error: "Address mismatch" }, 400);
    }

    const chainId = Number.parseInt(String(siwe.chainId), 10);
    if (!Number.isFinite(chainId) || chainId !== base.id) {
      return c.json({ error: "Unsupported chain" }, 400);
    }

    const isValid = await publicClient.verifyMessage({
      address: address as `0x${string}`,
      message,
      signature: signature as `0x${string}`,
    });

    if (!isValid) {
      return c.json({ error: "Invalid signature" }, 401);
    }

    let token: string;
    try {
      ({ token } = await createSession(address));
    } catch (error) {
      console.error("Failed to create session", error);
      return c.json({ error: "Failed to create session" }, 500);
    }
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

  r.post("/logout", async (c) => {
    const sessionToken = getCookie(c, SESSION_COOKIE);
    if (sessionToken) {
      try {
        await clearSession(sessionToken);
      } catch (error) {
        console.error("Failed to delete session", error);
      }
    }
    deleteCookie(c, SESSION_COOKIE, { path: "/" });
    return c.json({ ok: true });
  });

  app.route("/api/auth", r);
}
