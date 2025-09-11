import { Identity, Name, Address } from "@coinbase/onchainkit/identity";
import { base } from "viem/chains";

export function DisplayName({ address }: { address?: string | null }) {
  if (!address) return <span>anon</span>;
  return (
    <Identity address={address as `0x${string}`}>
      <Name chain={base} />
      <Address />
    </Identity>
  );
}

