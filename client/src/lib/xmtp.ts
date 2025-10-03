import { Client, type Identifier, type Signer, type XmtpEnv } from "@xmtp/node-sdk";
import { hexToBytes } from "viem/utils";
import type { WalletClient, Address } from "viem";
import { base } from "viem/chains";

export type EnsureXmtpIdentityOptions = {
  address: Address;
  walletClient: WalletClient;
  chainId?: bigint;
  env?: string;
};

export function createScwSigner({
  address,
  walletClient,
  chainId,
}: {
  address: Address;
  walletClient: WalletClient;
  chainId?: bigint;
}): Signer {
  const normalizedChainId = chainId ?? BigInt(walletClient.chain?.id ?? base.id);
  return {
    type: "SCW",
    getIdentifier: () => ({
      identifier: address.toLowerCase(),
      identifierKind: ("Ethereum" as unknown) as Identifier["identifierKind"],
    }),
    signMessage: async (message: string) => {
      const signature = await walletClient.signMessage({
        account: address,
        message,
      });
      return hexToBytes(signature as `0x${string}`);
    },
    getChainId: () => normalizedChainId,
  };
}

export async function ensureXmtpIdentity({
  address,
  walletClient,
  chainId,
  env,
}: EnsureXmtpIdentityOptions): Promise<void> {
  const signer = createScwSigner({ address, walletClient, chainId });
  const resolvedEnv = (env ?? (import.meta.env.VITE_XMTP_ENV as XmtpEnv | undefined) ?? "production") as XmtpEnv;
  const client = await Client.create(signer, {
    env: resolvedEnv,
    disableAutoRegister: true,
    dbPath: null,
    appVersion: "scion-platform-client",
  });

  if (!client.isRegistered) {
    await client.register();
  }
}
