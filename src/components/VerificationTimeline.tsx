"use client";

import {
  ArrowSquareOutIcon,
  CheckIcon,
  WarningCircleIcon,
} from "@phosphor-icons/react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatAssetAmount, getExplorerTxUrl } from "@/lib/solana-shared";
import type { Contract, VerificationStepKey } from "@/types/contract";

export type StepVisualState =
  "pending" | "running" | "success" | "failed" | "skipped";

export interface TimelineStepState {
  status: StepVisualState;
  detail: string;
}

export interface TimelineLogEntry {
  timestamp: string;
  level: "info" | "success" | "warn" | "error";
  message: string;
}

interface VerificationTimelineProps {
  contract: Contract;
  liveSteps: Partial<Record<VerificationStepKey, TimelineStepState>>;
  liveLogs: TimelineLogEntry[];
  scrapeMeta?: {
    title: string | null;
    characterCount: number;
    truncated: boolean;
  } | null;
}

function buildBaselineSteps(
  contract: Contract,
): Record<VerificationStepKey, TimelineStepState> {
  const isFunded = contract.status !== "DRAFT";
  const report = contract.ai_audit_report;

  const fund: TimelineStepState = isFunded
    ? {
        status: "success",
        detail: contract.funding_tx_hash
          ? `Confirmed ${formatAssetAmount(
              contract.amount_usdc,
              contract.currency,
            )} in escrow`
          : "Escrow funded on-chain",
      }
    : {
        status: "pending",
        detail: `Awaiting ${formatAssetAmount(
          contract.amount_usdc,
          contract.currency,
        )} deposit`,
      };

  let scrape: TimelineStepState = {
    status: "pending",
    detail: "Awaiting public repository or deployment URL",
  };
  let audit: TimelineStepState = {
    status: "pending",
    detail: `Evaluates ${contract.acceptance_criteria.length} acceptance criteria`,
  };
  let payout: TimelineStepState = {
    status: "pending",
    detail: "Automatically executes upon passing audit",
  };

  if (contract.status === "VERIFYING") {
    scrape = {
      status: "running",
      detail: `Scraping ${contract.submission_url ?? "deliverable"}`,
    };
  } else if (report) {
    scrape = {
      status: "success",
      detail: contract.submission_url
        ? `Scraped ${contract.submission_url}`
        : "Deliverable extracted to Markdown",
    };

    const metCount = report.criteriaBreakdown.filter((c) => c.met).length;
    audit = {
      status: report.passed ? "success" : "failed",
      detail: `${metCount}/${report.criteriaBreakdown.length} criteria met (${report.confidenceScore}% confidence)`,
    };

    if (contract.status === "APPROVED" && contract.release_tx_hash) {
      payout = {
        status: "success",
        detail: `Released ${formatAssetAmount(
          contract.amount_usdc,
          contract.currency,
        )} to freelancer`,
      };
    } else if (contract.status === "REJECTED") {
      payout = {
        status: "skipped",
        detail: "Escrow retained until failed criteria are resolved",
      };
    } else if (report.passed && !contract.release_tx_hash) {
      payout = {
        status: "failed",
        detail: "Audit passed, awaiting Solana Devnet release retry",
      };
    }
  }

  return { fund, scrape, audit, payout };
}

function StepNode({ status }: { status: StepVisualState }) {
  if (status === "success") {
    return (
      <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#4E9F76] text-background">
        <CheckIcon size={12} weight="bold" />
      </span>
    );
  }
  if (status === "running") {
    return (
      <span className="flex h-5 w-5 items-center justify-center rounded-full border border-primary bg-background">
        <span className="h-2 w-2 rounded-full bg-primary animate-pulse" />
      </span>
    );
  }
  if (status === "failed") {
    return (
      <span className="flex h-5 w-5 items-center justify-center rounded-full border border-destructive bg-destructive/15 text-[#E59898]">
        <WarningCircleIcon size={13} weight="bold" />
      </span>
    );
  }
  return (
    <span className="flex h-5 w-5 items-center justify-center rounded-full border border-input bg-background" />
  );
}

export function VerificationTimeline({
  contract,
  liveSteps,
  liveLogs,
  scrapeMeta,
}: VerificationTimelineProps) {
  const baseline = buildBaselineSteps(contract);

  const steps: Array<{
    key: VerificationStepKey;
    label: string;
    state: TimelineStepState;
    txHash?: string | null;
  }> = [
    {
      key: "fund",
      label: "Escrow Funded",
      state: liveSteps.fund ?? baseline.fund,
      txHash: contract.funding_tx_hash,
    },
    {
      key: "scrape",
      label: "Firecrawl Extraction",
      state: liveSteps.scrape ?? baseline.scrape,
    },
    {
      key: "audit",
      label: "AI Audit",
      state: liveSteps.audit ?? baseline.audit,
    },
    {
      key: "payout",
      label: "Solana Settlement",
      state: liveSteps.payout ?? baseline.payout,
      txHash: contract.release_tx_hash,
    },
  ];

  const report = contract.ai_audit_report;

  return (
    <div className="space-y-6">
      <div>
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-foreground">
            Verification Pipeline
          </h2>
          {report && (
            <span className="font-mono text-xs tabular-nums text-muted-foreground">
              {report.confidenceScore}% confidence
            </span>
          )}
        </div>

        <ol className="mt-5 space-y-0">
          {steps.map((step, index) => {
            const isLast = index === steps.length - 1;
            const titleColor =
              step.state.status === "success"
                ? "text-[#7BC49D]"
                : step.state.status === "running"
                  ? "text-primary"
                  : step.state.status === "failed"
                    ? "text-[#E59898]"
                    : "text-muted-foreground";

            const connectorColor =
              step.state.status === "success" ? "bg-[#4E9F76]/50" : "bg-border";

            return (
              <li
                key={step.key}
                className="relative flex gap-3.5 pb-6 last:pb-0"
              >
                {!isLast && (
                  <span
                    aria-hidden="true"
                    className={`absolute left-2.25 top-5 bottom-0 w-px ${connectorColor}`}
                  />
                )}
                <div className="relative z-10 mt-0.5 shrink-0">
                  <StepNode status={step.state.status} />
                </div>
                <div className="min-w-0 flex-1">
                  <p className={`text-sm font-medium ${titleColor}`}>
                    {step.label}
                  </p>
                  <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                    {step.state.detail}
                  </p>
                  {step.key === "scrape" && scrapeMeta && (
                    <p className="mt-1 font-mono text-[11px] text-[#636873]">
                      {scrapeMeta.characterCount.toLocaleString()} chars
                      {scrapeMeta.title ? ` | ${scrapeMeta.title}` : ""}
                      {scrapeMeta.truncated ? " (truncated)" : ""}
                    </p>
                  )}
                  {step.txHash && (
                    <a
                      href={getExplorerTxUrl(step.txHash)}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-1.5 inline-flex items-center gap-1 font-mono text-xs text-primary hover:underline"
                    >
                      Solana Explorer
                      <ArrowSquareOutIcon size={12} />
                    </a>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      </div>

      {report && (
        <div className="border-t border-border pt-5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-foreground">Audit Summary</span>
            <span
              className={`font-mono font-semibold ${
                report.passed ? "text-[#7BC49D]" : "text-[#E59898]"
              }`}
            >
              {report.passed ? "PASSED" : "REJECTED"}
            </span>
          </div>
          <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-border">
            <div
              className={`h-full ${
                report.passed ? "bg-[#4E9F76]" : "bg-destructive"
              }`}
              style={{ width: `${report.confidenceScore}%` }}
            />
          </div>
          <p className="mt-2.5 text-xs leading-relaxed text-muted-foreground">
            {report.summary}
          </p>
        </div>
      )}

      <Card size="sm" className="gap-3">
        <CardHeader className="flex flex-row items-center justify-between py-0">
          <CardTitle className="text-xs font-semibold">Activity Log</CardTitle>
          <span className="font-mono text-[11px] tabular-nums text-[#636873]">
            {liveLogs.length} events
          </span>
        </CardHeader>
        <CardContent className="max-h-52 space-y-2 overflow-y-auto font-mono text-xs">
          {liveLogs.length === 0 ? (
            <p className="text-[#636873]">
              Logs stream here when verification starts.
            </p>
          ) : (
            liveLogs.map((entry, idx) => (
              <div key={`${entry.timestamp}-${idx}`} className="flex gap-2.5">
                <span className="shrink-0 tabular-nums text-[#636873]">
                  {new Date(entry.timestamp).toLocaleTimeString("en-US", {
                    hour12: false,
                    hour: "2-digit",
                    minute: "2-digit",
                    second: "2-digit",
                  })}
                </span>
                <span
                  className={
                    entry.level === "success"
                      ? "text-[#7BC49D]"
                      : entry.level === "warn"
                        ? "text-primary"
                        : entry.level === "error"
                          ? "text-[#E59898]"
                          : "text-[#C7CBD4]"
                  }
                >
                  {entry.message}
                </span>
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}
