import Image from "next/image";
import Link from "next/link";
import {
  CheckSquareIcon,
  CpuIcon,
  LockKeyIcon,
  ShieldCheckIcon,
  TerminalWindowIcon,
  VaultIcon,
} from "@phosphor-icons/react/ssr";
import { LandingInteractiveLedger } from "@/components/LandingInteractiveLedger";
import { WalletConnectButton } from "@/components/WalletProvider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

const WORKFLOW_STEPS = [
  {
    step: "01",
    title: "Fund Devnet Escrow",
    description:
      "Define 2 to 6 concrete acceptance criteria, lock SOL or Devnet USDC in escrow, and verify the funding transaction on-chain.",
    icon: VaultIcon,
  },
  {
    step: "02",
    title: "Scrape & Audit Deliverable",
    description:
      "Freelancers submit a public GitHub repo or live deployment. Firecrawl extracts clean Markdown and the AI evaluates every requirement.",
    icon: TerminalWindowIcon,
  },
  {
    step: "03",
    title: "Autonomous Settlement",
    description:
      "Passing audits sign and broadcast the Solana Devnet payout immediately. Unmet criteria keep funds safe and return actionable gaps.",
    icon: CheckSquareIcon,
  },
];

const GUARANTEES = [
  {
    title: "Dual Asset Escrow (SOL & Devnet USDC)",
    detail:
      "Verify native SOL transfers or SPL token balance deltas on-chain using pre/post token balances and idempotent ATA creation.",
    icon: LockKeyIcon,
  },
  {
    title: "Strict Schema Grading",
    detail:
      "Deliverables are evaluated with typed Zod schemas requiring per-criterion evidence and anti-prompt-injection boundaries.",
    icon: CpuIcon,
  },
  {
    title: "Atomic Double-Spend Protection",
    detail:
      "Unique transaction indexing prevents replay across contracts, while atomic database claims stop concurrent payout race conditions.",
    icon: ShieldCheckIcon,
  },
];

export default function HomePage() {
  return (
    <div className="bg-background text-foreground">
      <section className="mx-auto max-w-7xl px-4 pt-12 pb-16 sm:px-6 lg:px-8 lg:pt-16 lg:pb-24">
        <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-12">
          <div className="lg:col-span-6">
            <Badge
              variant="outline"
              className="rounded border-border bg-card px-2.5 py-1 font-mono text-xs text-primary"
            >
              Solana Devnet Milestone Escrow
            </Badge>
            <h1 className="mt-4 text-4xl font-semibold tracking-tight text-foreground sm:text-5xl leading-[1.08]">
              Escrow that verifies code before paying
            </h1>
            <p className="mt-4 max-w-[52ch] text-base leading-relaxed text-muted-foreground">
              Lock SOL or USDC on Solana Devnet. Firecrawl and AI audit every
              milestone requirement, then settle funds on-chain.
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-3">
              <Button
                nativeButton={false}
                render={<Link href="/dashboard" />}
                size="lg"
                className="h-10 rounded-md px-5 font-semibold"
              >
                Open Dashboard
              </Button>
              <WalletConnectButton />
            </div>
          </div>

          <div className="lg:col-span-6">
            <LandingInteractiveLedger />
          </div>
        </div>
      </section>

      <section className="border-t border-border bg-card/40">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <h2 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
              How autonomous settlement works
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              Every escrow moves through three verifiable stages with on-chain
              proof and inspectable audit evidence.
            </p>
          </div>

          <Card className="mt-10 grid grid-cols-1 gap-0 divide-y divide-border py-0 md:grid-cols-3 md:divide-x md:divide-y-0">
            {WORKFLOW_STEPS.map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.step} className="p-6">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-semibold tabular-nums text-primary">
                      {item.step}
                    </span>
                    <Icon size={18} className="text-muted-foreground" />
                  </div>
                  <h3 className="mt-4 text-base font-semibold text-foreground">
                    {item.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                    {item.description}
                  </p>
                </div>
              );
            })}
          </Card>
        </div>
      </section>

      <section className="border-t border-border">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-start">
            <div className="lg:col-span-5">
              <h2 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
                Built for deterministic payout integrity
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
                Escrow funds only move after on-chain confirmation and full
                criteria verification. Failed checks return concrete remediation
                notes without unlocking funds.
              </p>
              <div className="mt-6">
                <Button
                  nativeButton={false}
                  render={<Link href="/dashboard?create=1" />}
                  variant="outline"
                  size="lg"
                  className="h-10 rounded-md px-4"
                >
                  Create Escrow Contract
                </Button>
              </div>
            </div>

            <Card className="gap-0 divide-y divide-border py-0 lg:col-span-7">
              {GUARANTEES.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.title}
                    className="flex items-start gap-4 p-5 sm:p-6"
                  >
                    <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded border border-border bg-background text-primary">
                      <Icon size={17} />
                    </div>
                    <div>
                      <h3 className="text-sm font-semibold text-foreground">
                        {item.title}
                      </h3>
                      <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                        {item.detail}
                      </p>
                    </div>
                  </div>
                );
              })}
            </Card>
          </div>
        </div>
      </section>

      <footer className="border-t border-border bg-background">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-4 px-4 py-8 text-xs text-[#636873] sm:flex-row sm:items-center sm:px-6 lg:px-8">
          <div className="flex items-center gap-2 text-muted-foreground">
            <Image
              src="/logo.png"
              alt="VeriPay logo"
              width={18}
              height={18}
              className="rounded-xs border border-border"
            />
            <span>VeriPay Custody</span>
          </div>
          <p className="font-mono">
            Solana Devnet Escrow | Firecrawl | Vercel AI SDK
          </p>
        </div>
      </footer>
    </div>
  );
}
