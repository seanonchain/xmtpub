import { type ReactNode, useEffect } from "react";
import { OnchainKitProvider } from "@coinbase/onchainkit";
import { base } from "viem/chains";
import { WagmiConfig } from "wagmi";
import { wagmiConfig } from "./wagmi";
import { Porto } from "porto";

export function Providers({ children }: { children: ReactNode }) {
  useEffect(() => {
    // Register Porto via EIP-6963 for account-connection libraries
    // (e.g., OnchainKit) that auto-discover injected wallets.
    Porto.create();
  }, []);
  return (
    <WagmiConfig config={wagmiConfig}>
      <OnchainKitProvider
        apiKey={import.meta.env.VITE_PUBLIC_ONCHAINKIT_API_KEY}
        chain={base}
      >
        {children}
      </OnchainKitProvider>
    </WagmiConfig>
  );
}
