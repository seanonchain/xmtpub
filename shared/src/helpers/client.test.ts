import { describe, it, expect } from "bun:test";
import { createSigner, getEncryptionKeyFromHex } from "./client";
import { privateKeyToAccount } from "viem/accounts";

describe("helpers/client", () => {
  it("parses encryption key from hex", () => {
    const hex = "a".repeat(64);
    const key = getEncryptionKeyFromHex(hex);
    expect(key).toBeInstanceOf(Uint8Array);
    expect(key.length).toBe(32);
  });

  it("throws on invalid encryption key length", () => {
    expect(() => getEncryptionKeyFromHex("abc" as any)).toThrow();
  });

  it("signer signs messages compatible with viem", async () => {
    const privateKey = ("0x" + "1".repeat(64)) as `0x${string}`;
    const account = privateKeyToAccount(privateKey);
    const signer = createSigner(privateKey);
    const message = "scion-platform test";
    const sigBytes = await signer.signMessage(message);
    const sigHex = "0x" + Buffer.from(sigBytes).toString("hex");
    const viemSig = await account.signMessage({ message });
    expect(sigHex).toEqual(viemSig);
  });
});
