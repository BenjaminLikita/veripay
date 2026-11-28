"use client";

import { useState } from "react";
import {
  CheckSquareIcon,
  CodeIcon,
  CoinsIcon,
  FileMagnifyingGlassIcon,
  WarningCircleIcon,
} from "@phosphor-icons/react";
import { motion, useReducedMotion } from "motion/react";
import { Card } from "@/components/ui/card";

type DemoScenario = "approved" | "rejected";

const SCENARIOS: Record<
  DemoScenario,
  {
    statusLabel: string;
    tone: "sage" | "rose";
    url: string;
    amount: string;
    scrapeSummary: string;
    confidence: number;
    criteria: Array<{ label: string; met: boolean; evidence: string }>;
    settlementLabel: string;
    txSig: string;
  }
> = {
  approved: {
    statusLabel: "Settled",
    tone: "sage",
    url: "https://github.com/acme-labs/solana-checkout-kit",
    amount: "2.50 SOL",
    scrapeSummary: "Firecrawl extracted 14,820 markdown characters",
    confidence: 96,
    criteria: [
      {
        label: "Has working /api/checkout route",
        met: true,
        evidence: "Verified route handler exporting POST with Zod validation.",
      },
      {
        label: "Includes Devnet USDC payment instruction",
        met: true,
        evidence: "Confirmed SPL createTransferInstruction targeting Devnet mint.",
      },
      {
        label: "Documents local setup in README",
        met: true,
        evidence: "Found installation, env vars, and verification steps.",
      },
    ],
    settlementLabel: "Released 2.50 SOL to freelancer wallet",
    txSig: "5xK9mR...qW8p2L (Devnet confirmed)",
  },
  rejected: {
    statusLabel: "Revision Needed",
    tone: "rose",
    url: "https://preview-v1.acme-checkout.vercel.app",
    amount: "450.00 USDC",
    scrapeSummary: "Firecrawl extracted 3,410 markdown characters",
    confidence: 88,
    criteria: [
      {
        label: "Has working /api/checkout route",
        met: true,
        evidence: "Endpoint responded with structured payment intent JSON.",
      },
      {
        label: "Includes Devnet USDC payment instruction",
        met: false,
        evidence: "Missing SPL token transfer flow; only SOL preview found.",
      },
      {
        label: "Documents local setup in README",
        met: false,
        evidence: "No environment configuration instructions detected on page.",
      },
    ],
    settlementLabel: "Funds retained in escrow pending resubmission",
    txSig: "Escrow held at 7vN3...c9Km",
  },
};

export function LandingInteractiveLedger() {
  const [scenario, setScenario] = useState<DemoScenario>("approved");
  const reduceMotion = useReducedMotion();
  const data = SCENARIOS[scenario];

  return (
    <Card className="gap-0 py-0">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
        <span className="text-xs font-medium text-muted-foreground">
          Audit & Settlement Preview
        </span>
        <div
          className="inline-flex rounded border border-input bg-background p-0.5"
          role="tablist"
          aria-label="Audit simulation outcome"
        >
          <button
            type="button"
            role="tab"
            aria-selected={scenario === "approved"}
            onClick={() => setScenario("approved")}
            className={`rounded-sm px-2.5 py-1 text-xs font-medium transition-colors ${
              scenario === "approved"
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            Passing Audit
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={scenario === "rejected"}
            onClick={() => setScenario("rejected")}
            className={`rounded-sm px-2.5 py-1 text-xs font-medium transition-colors ${
              scenario === "rejected"
                ? "bg-destructive/20 text-[#E59898]"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            Failed Criteria
          </button>
        </div>
      </div>

      <motion.div
        key={scenario}
        initial={reduceMotion ? false : { opacity: 0.4, y: 4 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.18 }}
        className="divide-y divide-border"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3.5">
          <div className="min-w-0">
            <p className="text-[11px] text-[#636873]">Submitted deliverable</p>
            <p className="mt-0.5 truncate font-mono text-xs text-foreground">
              {data.url}
            </p>
          </div>
          <span className="font-mono text-sm font-semibold tabular-nums text-foreground">
            {data.amount}
          </span>
        </div>

        <div className="grid grid-cols-1 divide-y divide-border sm:grid-cols-2 sm:divide-x sm:divide-y-0">
          <div className="px-4 py-3">
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <FileMagnifyingGlassIcon size={14} className="text-primary" />
              Firecrawl Scrape
            </div>
            <p className="mt-1 text-xs text-foreground">{data.scrapeSummary}</p>
          </div>
          <div className="px-4 py-3">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span className="flex items-center gap-1.5">
                <CodeIcon size={14} className="text-primary" />
                Confidence
              </span>
              <span className="font-mono tabular-nums text-foreground">
                {data.confidence}%
              </span>
            </div>
            <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-border">
              <div
                className={`h-full transition-all duration-300 ${
                  data.tone === "sage" ? "bg-[#4E9F76]" : "bg-destructive"
                }`}
                style={{ width: `${data.confidence}%` }}
              />
            </div>
          </div>
        </div>

        <div className="divide-y divide-border">
          {data.criteria.map((item) => (
            <div key={item.label} className="flex items-start gap-2.5 px-4 py-3">
              {item.met ? (
                <CheckSquareIcon
                  size={16}
                  weight="fill"
                  className="mt-0.5 shrink-0 text-[#4E9F76]"
                />
              ) : (
                <WarningCircleIcon
                  size={16}
                  weight="fill"
                  className="mt-0.5 shrink-0 text-destructive"
                />
              )}
              <div className="min-w-0">
                <p className="text-xs font-medium text-foreground">
                  {item.label}
                </p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {item.evidence}
                </p>
              </div>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 bg-background/60 px-4 py-3">
          <div className="flex items-center gap-2 text-xs font-medium text-foreground">
            <CoinsIcon
              size={15}
              className={
                data.tone === "sage" ? "text-[#4E9F76]" : "text-[#E59898]"
              }
            />
            {data.settlementLabel}
          </div>
          <span className="font-mono text-xs text-muted-foreground">
            {data.txSig}
          </span>
        </div>
      </motion.div>
    </Card>
  );
}
