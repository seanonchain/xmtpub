import { randomBytes } from "node:crypto";

export const SESSION_COOKIE = "scion_platform_session";

export type SessionData = {
  address: string;
  createdAt: number;
};

const sessions = new Map<string, SessionData>();

export function createSession(address: string): { token: string; data: SessionData } {
  const token = randomBytes(32).toString("hex");
  const data: SessionData = {
    address: address.toLowerCase(),
    createdAt: Date.now(),
  };
  sessions.set(token, data);
  return { token, data };
}

export function getSession(token: string | null | undefined): SessionData | null {
  if (!token) return null;
  return sessions.get(token) ?? null;
}

export function deleteSession(token: string | null | undefined) {
  if (!token) return;
  sessions.delete(token);
}
