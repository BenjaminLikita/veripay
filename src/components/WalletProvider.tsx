"use client";

import "@solana/wallet-adapter-react-ui/styles.css";
import { useMemo, useSyncExternalStore, type ReactNode } from "react";
import {
  ConnectionProvider,
  WalletProvider as SolanaWalletProvider,
} from "@solana/wallet-adapter-react";
import {
  WalletModalProvider,
  WalletMultiButton,
} from "@solana/wallet-adapter-react-ui";
import { getSolanaRpcUrl } from "@/lib/solana-shared";

export function WalletProvider({ children }: { children: ReactNode }) {
  const endpoint = useMemo(() => getSolanaRpcUrl(), []);
  // Wallet Standard adapters (Phantom, Solflare, Backpack) register automatically
  const wallets = useMemo(() => [], []);

  return (
    <ConnectionProvider endpoint={endpoint}>
      <SolanaWalletProvider wallets={wallets} autoConnect>
        <WalletModalProvider>{children}</WalletModalProvider>
      </SolanaWalletProvider>
    </ConnectionProvider>
  );
}

export function WalletConnectButton({
  className,
}: {
  className?: string;
}) {
  const mounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false
  );

  if (!mounted) {
    return (
      <button
        type="button"
        disabled
        className={`inline-flex h-9 items-center justify-center rounded-md border border-[#363A44] bg-[#181A1F] px-3.5 text-[13px] font-medium text-[#8E929B] ${
          className ?? ""
        }`}
      >
        Connect Wallet
      </button>
    );
  }

  return (
    <div className={className}>
      <WalletMultiButton />
    </div>
  );
}
