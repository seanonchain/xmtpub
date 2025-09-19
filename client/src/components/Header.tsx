import { Wallet, ConnectWallet, WalletDropdown, WalletDropdownDisconnect } from "@coinbase/onchainkit/wallet";
import { Avatar, Name, Identity, Address } from "@coinbase/onchainkit/identity";
import { WalletSelector } from "./wallet-selector";

type HeaderProps = {
  isMobileMenuOpen: boolean;
  onToggleMobileMenu: () => void;
};

export default function Header({ isMobileMenuOpen, onToggleMobileMenu }: HeaderProps) {
  return (
    <header className="flex flex-col gap-4 border-b bg-background/90 px-4 py-4 backdrop-blur md:h-16 md:flex-row md:items-center md:justify-between md:gap-6 md:px-6">
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <img
            src="/logo.png"
            alt="xmtpub logo"
            className="h-8 w-8 object-contain"
          />
          <div className="text-lg font-semibold uppercase tracking-[0.4em] text-muted-foreground">
            xmtpub
          </div>
        </div>
        <button
          type="button"
          className="inline-flex items-center gap-2 rounded-md border border-border px-3 py-2 text-sm font-medium text-foreground shadow-sm transition hover:bg-muted md:hidden"
          onClick={onToggleMobileMenu}
          aria-expanded={isMobileMenuOpen}
          aria-controls="mobile-nav"
        >
          Menu
          <span className="text-xs text-muted-foreground">{isMobileMenuOpen ? "Close" : "Open"}</span>
        </button>
      </div>
      <div className="flex w-full flex-col gap-3 md:w-auto md:flex-row md:items-center md:justify-end">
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
