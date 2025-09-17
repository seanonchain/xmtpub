import { useName } from "@coinbase/onchainkit/identity";
import { base } from "viem/chains";
import type { Address } from "viem";

export function useDisplayName(address?: string | null) {
  const { data: resolved } = useName(
    { address: address as Address, chain: base },
    { enabled: Boolean(address) },
  );

  function short(addr: string) {
    return addr.slice(0, 6) + "…" + addr.slice(-4);
  }

  return {
    name: address ? (resolved ?? short(address)) : "anon",
    resolved,
  };
}
