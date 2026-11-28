"use client";

import { Suspense } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { WalletConnectButton } from "@/components/WalletProvider";

function NavLinks() {
  const pathname = usePathname();

  const isContracts =
    pathname === "/dashboard" || pathname.startsWith("/contracts/");

  return (
    <nav className="flex h-full items-center gap-6" aria-label="Main">
      <Link
        href="/dashboard"
        className={`relative flex h-full items-center text-sm font-medium whitespace-nowrap transition-colors ${
          isContracts ? "text-[#D4A359]" : "text-[#8E929B] hover:text-[#ECEEF2]"
        }`}
      >
        Contracts
        {isContracts && (
          <span className="absolute inset-x-0 bottom-0 h-0.5 bg-[#D4A359]" />
        )}
      </Link>
      <Link
        href="/dashboard?create=1"
        className="hidden sm:flex h-full items-center text-sm font-medium whitespace-nowrap text-[#8E929B] transition-colors hover:text-[#ECEEF2]"
      >
        Create
      </Link>
    </nav>
  );
}

export function Navbar() {
  return (
    <header className="sticky top-0 z-40 h-14 border-b border-[#282B32] bg-[#121316]/95 backdrop-blur-sm">
      <div className="mx-auto flex h-full max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <div className="flex h-full items-center gap-7">
          <Link
            href="/"
            className="flex items-center gap-2.5 text-[#ECEEF2] whitespace-nowrap"
          >
            <Image
              src="/logo.png"
              alt="VeriPay logo"
              width={24}
              height={24}
              className="rounded border border-[#282B32]"
              priority
            />
            <span className="text-[15px] font-semibold tracking-tight">
              VeriPay
            </span>
          </Link>

          <Suspense
            fallback={
              <div className="flex items-center gap-4">
                <span className="h-4 w-16 rounded bg-[#181A1F]" />
              </div>
            }
          >
            <NavLinks />
          </Suspense>
        </div>

        <div className="flex items-center gap-4">
          <div className="hidden md:flex items-center gap-2 text-xs text-[#8E929B] whitespace-nowrap">
            <span className="h-1.5 w-1.5 rounded-full bg-[#4E9F76]" />
            Devnet
          </div>
          <WalletConnectButton />
        </div>
      </div>
    </header>
  );
}
