import { useName } from "@coinbase/onchainkit/identity";
import { base } from "viem/chains";

export function useDisplayName(address?: string | null) {
  const { data: resolved } = useName({
    address: (address ?? undefined) as `0x${string}` | undefined,
    chain: base,
  });

  function short(addr: string) {
    return addr.slice(0, 6) + "…" + addr.slice(-4);
  }

  return {
    name: address ? (resolved ?? short(address)) : "anon",
    resolved,
  };
}

