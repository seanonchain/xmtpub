import type { IdentifierKind, Signer } from "@xmtp/node-sdk";
import { hexToBytes } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { randomBytes } from "node:crypto";

const ETHEREUM = 0 as unknown as IdentifierKind;

export const createSigner = (key: `0x${string}`): Signer => {
  const account = privateKeyToAccount(key);
  const address = account.address.toLowerCase();
  return {
    type: "EOA",
    getIdentifier: () => ({
      identifierKind: ETHEREUM,
      identifier: address,
    }),
    signMessage: async (message: string) => {
      const sig = await account.signMessage({ message });
      return hexToBytes(sig);
    },
  };
};

export const generateEncryptionKeyHex = () => {
  const bytes = randomBytes(32);
  return Buffer.from(bytes).toString("hex");
};

export const getEncryptionKeyFromHex = (hex: string) => {
  const clean = hex.startsWith("0x") ? hex.slice(2) : hex;
  if (clean.length !== 64) throw new Error("DB_ENCRYPTION_KEY must be 64 hex chars");
  return Uint8Array.from(Buffer.from(clean, "hex"));
};
