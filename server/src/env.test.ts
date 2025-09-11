import { describe, it, expect, afterAll } from "bun:test";
import { loadEnv } from "./env";

const backup = { ...process.env } as Record<string, string | undefined>;

describe("server env", () => {
  it("loads valid env", () => {
    process.env.SUPABASE_URL = "https://example.supabase.co";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "service-role-key";
    process.env.PORT = "3000";
    const env = loadEnv();
    expect(env.SUPABASE_URL).toContain("https://");
    expect(env.PORT).toBe(3000);
  });

  it("fails on missing env", () => {
    delete process.env.SUPABASE_URL;
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    expect(() => loadEnv()).toThrow();
  });
});

afterAll(() => {
  process.env = backup;
});

