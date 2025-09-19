import { type ReactNode } from "react";
import { OnchainKitProvider } from "@coinbase/onchainkit";
import { base } from "viem/chains";
import { WagmiConfig } from "wagmi";
import { wagmiConfig } from "./wagmi";

export function Providers({ children }: { children: ReactNode }) {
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
