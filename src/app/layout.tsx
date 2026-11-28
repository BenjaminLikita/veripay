import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { Navbar } from "@/components/Navbar";
import { WalletProvider } from "@/components/WalletProvider";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "VeriPay | Autonomous Milestone Escrow on Solana",
  description:
    "Lock Solana Devnet funds in escrow, verify deliverables autonomously via Firecrawl and AI structured audits, and settle instantly on-chain.",
  openGraph: {
    title: "VeriPay | Autonomous Milestone Escrow on Solana",
    description:
      "Lock Solana Devnet funds in escrow, verify deliverables autonomously via Firecrawl and AI structured audits, and settle instantly on-chain.",
    images: [{ url: "/logo.png", width: 512, height: 512, alt: "VeriPay Logo" }],
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} dark h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-[#121316] text-[#ECEEF2]">
        <WalletProvider>
          <Navbar />
          <main className="flex-1">{children}</main>
        </WalletProvider>
      </body>
    </html>
  );
}
