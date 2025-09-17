import { Wallet, ConnectWallet, WalletDropdown, WalletDropdownDisconnect } from "@coinbase/onchainkit/wallet";
import { Avatar, Name, Identity, Address } from "@coinbase/onchainkit/identity";
import { WalletSelector } from "./wallet-selector";
import { BaseSignInButton } from "./BaseSignIn";

export default function Header() {
  return (
    <header className="flex h-16 items-center justify-between border-b bg-background/90 px-6 backdrop-blur">
      <div className="text-lg font-semibold uppercase tracking-[0.4em] text-muted-foreground">
        xmtpub
      </div>
      <div className="flex items-center gap-4">
        <BaseSignInButton colorScheme="dark" />
        <Wallet>
          <ConnectWallet>
            <Avatar className="h-6 w-6" />
            <Name />
          </ConnectWallet>
          <WalletSelector />
          <WalletDropdown>
            <Identity className="px-4 pt-3 pb-2" hasCopyAddressOnClick>
              <Avatar />
              <Name />
              <Address />
            </Identity>
            <WalletDropdownDisconnect />
          </WalletDropdown>
        </Wallet>
      </div>
    </header>
  );
}
