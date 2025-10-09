import { randomBytes } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createServiceSupabaseClient } from "shared";

export const SESSION_COOKIE = "scion_platform_session";

export type SessionWalletType = "baseAccount";

export type SessionData = {
  address: string;
  walletType: SessionWalletType;
  createdAt: number;
  expiresAt: number;
};

type SessionStore = {
  save(token: string, data: SessionData): Promise<void>;
  load(token: string): Promise<SessionData | null>;
  delete(token: string): Promise<void>;
};

const DEFAULT_SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days

class InMemorySessionStore implements SessionStore {
  private readonly sessions = new Map<string, SessionData>();

  private prune(now = Date.now()) {
    for (const [token, session] of this.sessions) {
      if (session.expiresAt <= now) {
        this.sessions.delete(token);
      }
    }
  }

  async save(token: string, data: SessionData): Promise<void> {
    this.prune(data.createdAt);
    this.sessions.set(token, data);
  }

  async load(token: string): Promise<SessionData | null> {
    const now = Date.now();
    const session = this.sessions.get(token);
    if (!session) return null;
    if (session.expiresAt <= now) {
      this.sessions.delete(token);
      return null;
    }
    return session;
  }

  async delete(token: string): Promise<void> {
    this.sessions.delete(token);
  }
}

class SupabaseSessionStore implements SessionStore {
  constructor(private readonly client: SupabaseClient) {}

  private async cleanupExpired(before: Date): Promise<void> {
    const { error } = await this.client
      .from("auth_sessions")
      .delete()
      .lte("expires_at", before.toISOString());
    if (error) {
      console.warn("Failed to prune expired sessions", error);
    }
  }

  async save(token: string, data: SessionData): Promise<void> {
    const createdAt = new Date(data.createdAt).toISOString();
    const expiresAt = new Date(data.expiresAt).toISOString();
    await this.cleanupExpired(new Date());
    const { error } = await this.client.from("auth_sessions").upsert({
      token,
      address: data.address,
      wallet_type: data.walletType,
      created_at: createdAt,
      expires_at: expiresAt,
    });
    if (error) {
      console.error("Failed to persist session", error);
      throw new Error("Session persistence failed");
    }
  }

  async load(token: string): Promise<SessionData | null> {
    const { data, error } = await this.client
      .from("auth_sessions")
      .select("address, wallet_type, created_at, expires_at")
      .eq("token", token)
      .maybeSingle();

    if (error) {
      console.error("Failed to load session", error);
      throw new Error("Session lookup failed");
    }

    if (!data) return null;

    const expiresAtMs = new Date(data.expires_at as string).getTime();
    if (!Number.isFinite(expiresAtMs) || expiresAtMs <= Date.now()) {
      await this.delete(token);
      return null;
    }

    const createdAtMs = new Date(data.created_at as string).getTime();

    return {
      address: data.address,
      walletType: (data.wallet_type as SessionWalletType) ?? "baseAccount",
      createdAt: Number.isFinite(createdAtMs) ? createdAtMs : Date.now(),
      expiresAt: expiresAtMs,
    };
  }

  async delete(token: string): Promise<void> {
    const { error } = await this.client.from("auth_sessions").delete().eq("token", token);
    if (error) {
      console.error("Failed to delete session", error);
      throw new Error("Session deletion failed");
    }
  }
}

let ttlMs = DEFAULT_SESSION_TTL_MS;
let store: SessionStore = new InMemorySessionStore();

export function configureSessionStore(options?: {
  supabaseUrl?: string;
  serviceRoleKey?: string;
  ttlMs?: number;
}) {
  ttlMs = options?.ttlMs ?? DEFAULT_SESSION_TTL_MS;
  if (options?.supabaseUrl && options?.serviceRoleKey) {
    store = new SupabaseSessionStore(
      createServiceSupabaseClient(options.supabaseUrl, options.serviceRoleKey),
    );
    return;
  }
  store = new InMemorySessionStore();
}

export async function createSession(address: string): Promise<{ token: string; data: SessionData }> {
  const token = randomBytes(32).toString("hex");
  const createdAt = Date.now();
  const data: SessionData = {
    address: address.toLowerCase(),
    walletType: "baseAccount",
    createdAt,
    expiresAt: createdAt + ttlMs,
  };

  await store.save(token, data);
  return { token, data };
}

export async function getSession(token: string | null | undefined): Promise<SessionData | null> {
  if (!token) return null;
  return store.load(token);
}

export async function deleteSession(token: string | null | undefined): Promise<void> {
  if (!token) return;
  await store.delete(token);
}

configureSessionStore();
