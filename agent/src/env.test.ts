import { describe, it, expect, afterAll } from "bun:test";
import { loadEnv } from "./env";

const backup = { ...process.env };

describe("agent env", () => {
  it("loads valid env", () => {
    process.env.WALLET_KEY = ("0x" + "1".repeat(64)) as any;
    process.env.DB_ENCRYPTION_KEY = "a".repeat(64);
    process.env.XMTP_ENV = "dev";
    process.env.SUPABASE_URL = "https://example.supabase.co";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "service-role-key";
    const env = loadEnv();
    expect(env.WALLET_KEY).toBeDefined();
    expect(env.DB_ENCRYPTION_KEY).toHaveLength(64);
  });

  it("fails on missing env", () => {
    delete process.env.WALLET_KEY;
    delete process.env.DB_ENCRYPTION_KEY;
    delete process.env.SUPABASE_URL;
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    expect(() => loadEnv()).toThrow();
  });
});

afterAll(() => {
  process.env = backup;
});

