import { base } from "viem/chains";
import { apiFetch } from "./api";

export const BASE_CHAIN_ID_HEX = `0x${base.id.toString(16)}` as const;
export const BASE_ACCOUNT_CONNECTOR_ID = "baseAccount";

export type HexAddress = `0x${string}`;

export type Eip1193Provider = {
  request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
};

export async function requestNonce(): Promise<string> {
  const res = await apiFetch("/api/auth/nonce", { credentials: "include" });
  const body = (await res.text()).trim();
  if (!res.ok) {
    throw new Error(body || `Failed to fetch nonce (${res.status})`);
  }
  if (!body) throw new Error("Nonce response was empty");
  return body;
}

export async function verifyWithServer(payload: {
  address: HexAddress;
  message: string;
  signature: HexAddress;
}) {
  const res = await apiFetch("/api/auth/verify", {
    method: "POST",
    credentials: "include",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const message = (await res.text()).trim();
    throw new Error(message || `Signature verification failed (${res.status})`);
  }
}

export function formatAddress(value: string | null | undefined) {
  if (!value) return "";
  return `${value.slice(0, 6)}...${value.slice(-4)}`;
}
