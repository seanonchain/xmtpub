import { useCallback, useEffect, useMemo, useState } from "react";
import { createBaseAccountSDK } from "@base-org/account";
import type { ProviderInterface } from "@base-org/account";
import { base } from "viem/chains";

const BASE_CHAIN_ID_HEX = `0x${base.id.toString(16)}` as const;

type SignInStatus = "idle" | "pending" | "success" | "error";

type WalletConnectAccount = {
  address: `0x${string}`;
  capabilities?: {
    signInWithEthereum?: {
      message: string;
      signature: `0x${string}`;
    };
  };
};

async function requestNonce(): Promise<string> {
  const res = await fetch("/api/auth/nonce", { credentials: "include" });
  if (!res.ok) throw new Error("Failed to fetch nonce");
  const text = (await res.text()).trim();
  if (!text) throw new Error("Nonce response was empty");
  return text;
}

async function switchToBaseChain(provider: ProviderInterface) {
  try {
    await provider.request({
      method: "wallet_switchEthereumChain",
      params: [{ chainId: BASE_CHAIN_ID_HEX }],
    });
  } catch (error) {
    const err = error as { code?: number } | null;
    if (err?.code === 4902) {
      // Wallet does not know about Base yet; attempt to add it before retrying.
      await provider.request({
        method: "wallet_addEthereumChain",
        params: [
          {
            chainId: BASE_CHAIN_ID_HEX,
            chainName: "Base",
            nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
            rpcUrls: ["https://mainnet.base.org"],
            blockExplorerUrls: ["https://basescan.org"],
          },
        ],
      });
    } else if (err?.code === 4001) {
      throw new Error("Network switch was rejected");
    } else {
      // Some wallets return success via errors for wallet_switchEthereumChain; continue silently.
      console.warn("wallet_switchEthereumChain error", error);
    }
  }
}

async function verifyWithServer(payload: {
  address: `0x${string}`;
  message: string;
  signature: `0x${string}`;
}) {
  const res = await fetch("/api/auth/verify", {
    method: "POST",
    credentials: "include",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const message = await res.text();
    throw new Error(message || "Signature verification failed");
  }
}

function formatAddress(value: string | null) {
  if (!value) return "";
  return `${value.slice(0, 6)}...${value.slice(-4)}`;
}

export function BaseSignInButton({ colorScheme = "dark" }: { colorScheme?: "light" | "dark" }) {
  const provider = useMemo(() => {
    if (typeof window === "undefined") return null;
    try {
      return createBaseAccountSDK({
        appName: "xmtpub",
        appLogoUrl: "",
        appChainIds: [base.id],
      }).getProvider();
    } catch (err) {
      console.error("Failed to initialize Base Account SDK", err);
      return null;
    }
  }, []);

  const [status, setStatus] = useState<SignInStatus>("idle");
  const [nonce, setNonce] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [address, setAddress] = useState<string | null>(null);

  useEffect(() => {
    if (!provider) return;
    requestNonce()
      .then(setNonce)
      .catch((err) => {
        console.error("Failed to prefetch nonce", err);
        setError(err instanceof Error ? err.message : String(err));
      });
  }, [provider]);

  const handleClick = useCallback(async () => {
    if (!provider) return;
    setStatus("pending");
    setError(null);

    try {
      let currentNonce = nonce;
      if (!currentNonce) {
        currentNonce = await requestNonce();
        setNonce(currentNonce);
      }

      await switchToBaseChain(provider);

      const response = (await provider.request({
        method: "wallet_connect",
        params: [
          {
            version: "1",
            capabilities: {
              signInWithEthereum: {
                nonce: currentNonce,
                chainId: BASE_CHAIN_ID_HEX,
              },
            },
          },
        ],
      })) as { accounts?: WalletConnectAccount[] };

      const account = response.accounts?.[0];
      const capability = account?.capabilities?.signInWithEthereum;

      if (!account || !capability) {
        throw new Error("Wallet did not return a Sign in with Base payload");
      }

      await verifyWithServer({
        address: account.address,
        message: capability.message,
        signature: capability.signature,
      });

      setAddress(account.address);
      setStatus("success");
      setNonce(null);
      requestNonce()
        .then(setNonce)
        .catch((err) => console.warn("Failed to refresh nonce", err));
    } catch (err) {
      console.error("Sign in with Base failed", err);
      setStatus("error");
      setError(err instanceof Error ? err.message : String(err));
      setNonce(null);
      requestNonce()
        .then(setNonce)
        .catch((refreshErr) => console.warn("Failed to refresh nonce", refreshErr));
    }
  }, [nonce, provider]);

  const isLight = colorScheme === "light";
  const label =
    status === "pending"
      ? "Signing..."
      : status === "success"
      ? "Signed in"
      : "Sign in with Base";

  const disabled = !provider || status === "pending";

  return (
    <div className="flex flex-col items-end gap-1 text-right">
      <button
        type="button"
        onClick={handleClick}
        disabled={disabled}
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          gap: "8px",
          padding: "12px 16px",
          backgroundColor: isLight ? "#ffffff" : "#000000",
          border: "none",
          borderRadius: "8px",
          cursor: disabled ? "not-allowed" : "pointer",
          fontFamily: "system-ui, -apple-system, sans-serif",
          fontSize: "14px",
          fontWeight: 500,
          color: isLight ? "#000000" : "#ffffff",
          minWidth: "180px",
          height: "44px",
          opacity: disabled && status !== "success" ? 0.6 : 1,
        }}
      >
        <div
          style={{
            width: "16px",
            height: "16px",
            backgroundColor: isLight ? "#0000FF" : "#FFFFFF",
            borderRadius: "2px",
            flexShrink: 0,
          }}
        />
        <span>{label}</span>
      </button>
      {status === "success" && address ? (
        <span className="text-xs text-muted-foreground">
          Signed in as {formatAddress(address)}
        </span>
      ) : null}
      {status === "error" && error ? (
        <span className="text-xs text-destructive">{error}</span>
      ) : null}
    </div>
  );
}
