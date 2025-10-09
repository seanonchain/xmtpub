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

const XMTP_APP_VERSION = "scion-platform-client";

const clientCache = new Map<string, Client>();
const pendingClientCache = new Map<string, Promise<Client>>();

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
  await getXmtpClient({ address, walletClient, chainId, env, cache: false, sync: false });
}

export type GetXmtpClientOptions = EnsureXmtpIdentityOptions & {
  cache?: boolean;
  forceRefresh?: boolean;
  sync?: boolean;
};

function resolveEnv(env?: string): XmtpEnv {
  return (env ?? (import.meta.env.VITE_XMTP_ENV as XmtpEnv | undefined) ?? "production") as XmtpEnv;
}

function resolveChainId(walletClient: WalletClient, chainId?: bigint): bigint {
  return chainId ?? BigInt(walletClient.chain?.id ?? base.id);
}

function buildCacheKey(address: Address, chainId: bigint, env: XmtpEnv) {
  return `${address.toLowerCase()}::${chainId.toString()}::${env}`;
}

async function createClientInstance({
  address,
  walletClient,
  chainId,
  env,
  sync,
}: Required<Pick<GetXmtpClientOptions, "address" | "walletClient">> & {
  chainId: bigint;
  env: XmtpEnv;
  sync: boolean;
}): Promise<Client> {
  const signer = createScwSigner({ address, walletClient, chainId });
  const client = await Client.create(signer, {
    env,
    disableAutoRegister: true,
    dbPath: null,
    appVersion: XMTP_APP_VERSION,
  });

  if (!client.isRegistered) {
    await client.register();
  }

  if (sync) {
    await client.conversations.sync();
  }

  return client;
}

export async function getXmtpClient({
  address,
  walletClient,
  chainId,
  env,
  cache = true,
  forceRefresh = false,
  sync = true,
}: GetXmtpClientOptions): Promise<Client> {
  const resolvedEnv = resolveEnv(env);
  const resolvedChainId = resolveChainId(walletClient, chainId);
  const cacheKey = buildCacheKey(address, resolvedChainId, resolvedEnv);

  if (cache && !forceRefresh) {
    const existing = clientCache.get(cacheKey);
    if (existing) {
      return existing;
    }
    const pending = pendingClientCache.get(cacheKey);
    if (pending) {
      return pending;
    }
  }

  const clientPromise = createClientInstance({
    address,
    walletClient,
    chainId: resolvedChainId,
    env: resolvedEnv,
    sync,
  });

  if (cache && !forceRefresh) {
    pendingClientCache.set(cacheKey, clientPromise);
  }

  try {
    const client = await clientPromise;
    if (cache && !forceRefresh) {
      clientCache.set(cacheKey, client);
    }
    return client;
  } finally {
    if (cache && !forceRefresh) {
      pendingClientCache.delete(cacheKey);
    }
  }
}

export function clearXmtpClientCache(
  address?: Address,
  options?: { chainId?: bigint; env?: string },
) {
  if (!address) {
    clientCache.clear();
    pendingClientCache.clear();
    return;
  }

  if (!options) {
    const normalizedAddress = address.toLowerCase();
    for (const key of Array.from(clientCache.keys())) {
      if (key.startsWith(`${normalizedAddress}::`)) {
        clientCache.delete(key);
      }
    }
    for (const key of Array.from(pendingClientCache.keys())) {
      if (key.startsWith(`${normalizedAddress}::`)) {
        pendingClientCache.delete(key);
      }
    }
    return;
  }

  const resolvedEnv = resolveEnv(options.env);
  const chainId = options.chainId ?? BigInt(base.id);
  const cacheKey = buildCacheKey(address, chainId, resolvedEnv);
  clientCache.delete(cacheKey);
  pendingClientCache.delete(cacheKey);
}
