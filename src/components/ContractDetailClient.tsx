"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import {
  ArrowLeftIcon,
  ArrowSquareOutIcon,
  CheckIcon,
  CheckSquareIcon,
  CopyIcon,
  LockSimpleIcon,
  PencilSimpleIcon,
  ShieldCheckIcon,
  SquareIcon,
  WarningCircleIcon,
} from "@phosphor-icons/react";
import { CreateContractForm } from "@/components/CreateContractForm";
import { FundEscrowPanel } from "@/components/FundEscrowPanel";
import { StatusBadge } from "@/components/StatusBadge";
import {
  VerificationTimeline,
  type TimelineLogEntry,
  type TimelineStepState,
} from "@/components/VerificationTimeline";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  formatAssetAmount,
  getExplorerAddressUrl,
  getExplorerTxUrl,
  truncateAddress,
} from "@/lib/solana-shared";
import type {
  Contract,
  VerificationStepKey,
  VerificationStreamEvent,
} from "@/types/contract";

interface ContractDetailClientProps {
  initialContract: Contract;
}

export function ContractDetailClient({
  initialContract,
}: ContractDetailClientProps) {
  const [contract, setContract] = useState<Contract>(initialContract);
  const [editOpen, setEditOpen] = useState(false);
  const [submissionUrl, setSubmissionUrl] = useState(
    initialContract.submission_url ?? ""
  );
  const [verifying, setVerifying] = useState(false);
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const [liveSteps, setLiveSteps] = useState<
    Partial<Record<VerificationStepKey, TimelineStepState>>
  >({});
  const [liveLogs, setLiveLogs] = useState<TimelineLogEntry[]>(() => {
    const seeded: TimelineLogEntry[] = [];
    if (initialContract.funding_tx_hash) {
      seeded.push({
        timestamp: initialContract.created_at,
        level: "info",
        message: `Escrow funded via ${truncateAddress(
          initialContract.funding_tx_hash,
          6
        )}`,
      });
    }
    if (initialContract.ai_audit_report) {
      seeded.push({
        timestamp: initialContract.updated_at || initialContract.created_at,
        level: initialContract.ai_audit_report.passed ? "success" : "warn",
        message: `Audit (${initialContract.ai_audit_report.confidenceScore}% confidence): ${
          initialContract.ai_audit_report.passed ? "PASSED" : "REJECTED"
        }`,
      });
    }
    return seeded;
  });
  const [scrapeMeta, setScrapeMeta] = useState<{
    title: string | null;
    characterCount: number;
    truncated: boolean;
  } | null>(null);

  async function copyValue(label: string, value: string) {
    await navigator.clipboard.writeText(value);
    setCopiedKey(label);
    setTimeout(() => setCopiedKey(null), 1600);
  }

  async function handleVerifySubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmedUrl = submissionUrl.trim();
    if (!trimmedUrl) {
      setVerifyError("Enter a public GitHub repository or live deployment URL.");
      return;
    }

    setVerifying(true);
    setVerifyError(null);
    setScrapeMeta(null);
    setLiveSteps({
      scrape: {
        status: "running",
        detail: `Connecting to Firecrawl for ${trimmedUrl}`,
      },
      audit: {
        status: "pending",
        detail: `Queued ${contract.acceptance_criteria.length} acceptance criteria`,
      },
      payout: {
        status: "pending",
        detail: "Pending audit decision",
      },
    });
    setLiveLogs((prev) => [
      ...prev,
      {
        timestamp: new Date().toISOString(),
        level: "info",
        message: `Submitting ${trimmedUrl} for verification...`,
      },
    ]);

    try {
      const response = await fetch(`/api/contracts/${contract.id}/verify`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/x-ndjson",
        },
        body: JSON.stringify({ submissionUrl: trimmedUrl }),
      });

      const contentType = response.headers.get("content-type") ?? "";
      if (!response.ok || !contentType.includes("application/x-ndjson")) {
        const errPayload = (await response.json().catch(() => ({}))) as {
          error?: string;
        };
        throw new Error(
          errPayload.error || "Unable to start verification pipeline."
        );
      }

      if (!response.body) {
        throw new Error("Streaming response body was unavailable.");
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      const applyEvent = (evt: VerificationStreamEvent) => {
        if (evt.type === "step") {
          setLiveSteps((prev) => ({
            ...prev,
            [evt.step]: { status: evt.status, detail: evt.message },
          }));
          if (
            evt.step === "scrape" &&
            evt.status === "success" &&
            evt.data &&
            typeof evt.data.characterCount === "number"
          ) {
            setScrapeMeta({
              title:
                typeof evt.data.title === "string" ? evt.data.title : null,
              characterCount: evt.data.characterCount,
              truncated: Boolean(evt.data.truncated),
            });
          }
        } else if (evt.type === "log") {
          setLiveLogs((prev) => [
            ...prev,
            {
              timestamp: evt.timestamp,
              level: evt.level,
              message: evt.message,
            },
          ]);
        } else if (evt.type === "complete") {
          setContract(evt.contract);
          setScrapeMeta({
            title: evt.scrapeMeta.title,
            characterCount: evt.scrapeMeta.characterCount,
            truncated: evt.scrapeMeta.truncated,
          });
        } else if (evt.type === "error") {
          if (evt.contract) {
            setContract(evt.contract);
          }
          setVerifyError(evt.message);
        }
      };

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed) continue;
          applyEvent(JSON.parse(trimmed) as VerificationStreamEvent);
        }
      }

      if (buffer.trim()) {
        applyEvent(JSON.parse(buffer.trim()) as VerificationStreamEvent);
      }
    } catch (error) {
      const msg =
        error instanceof Error
          ? error.message
          : "Verification pipeline failed.";
      setVerifyError(msg);
      setLiveLogs((prev) => [
        ...prev,
        {
          timestamp: new Date().toISOString(),
          level: "error",
          message: msg,
        },
      ]);
    } finally {
      setVerifying(false);
    }
  }

  const report = contract.ai_audit_report;

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/dashboard"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
        >
          <ArrowLeftIcon size={14} />
          Back to Contracts
        </Link>

        <span className="font-mono text-xs text-[#636873]">
          ID: {contract.id}
        </span>
      </div>

      <div className="mt-5 grid grid-cols-1 gap-8 lg:grid-cols-12 lg:gap-10">
        <div className="space-y-8 lg:col-span-8 lg:border-r lg:border-border lg:pr-10">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-2.5">
                <StatusBadge status={contract.status} />
                <span className="font-mono text-xs text-[#636873]">
                  {contract.deliverable_type === "GITHUB_REPO"
                    ? "GitHub Repository"
                    : "Live Website"}
                </span>
              </div>
              {contract.status === "DRAFT" && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setEditOpen(true)}
                  className="h-8 rounded-md px-3 text-xs"
                >
                  <PencilSimpleIcon size={13} />
                  Edit Draft
                </Button>
              )}
            </div>

            <div className="mt-3 flex flex-wrap items-baseline justify-between gap-4">
              <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
                {contract.title}
              </h1>
              <span className="font-mono text-2xl font-semibold tabular-nums text-foreground">
                {formatAssetAmount(contract.amount_usdc, contract.currency)}
              </span>
            </div>

            <p className="mt-2.5 max-w-[68ch] text-sm leading-relaxed text-muted-foreground">
              {contract.description}
            </p>
          </div>

          {contract.status === "DRAFT" && (
            <FundEscrowPanel
              contract={contract}
              onFunded={(updated) => {
                setContract(updated);
                setLiveSteps((prev) => ({
                  ...prev,
                  fund: {
                    status: "success",
                    detail: `Confirmed ${formatAssetAmount(
                      updated.amount_usdc,
                      updated.currency
                    )} in escrow`,
                  },
                }));
                setLiveLogs((prev) => [
                  ...prev,
                  {
                    timestamp: new Date().toISOString(),
                    level: "success",
                    message: `Funding verified on-chain (${updated.funding_tx_hash}).`,
                  },
                ]);
              }}
            />
          )}

          {(contract.status === "FUNDED" || contract.status === "REJECTED") && (
            <Card className="gap-3 p-5">
              <div>
                <h2 className="text-sm font-semibold text-foreground">
                  {contract.status === "REJECTED"
                    ? "Resubmit Deliverable"
                    : "Deliverable Submission"}
                </h2>
                {contract.status === "REJECTED" && (
                  <p className="mt-1 text-xs text-muted-foreground">
                    Resolve the unmet criteria below and submit an updated
                    public URL for re-evaluation.
                  </p>
                )}
              </div>

              <form onSubmit={handleVerifySubmit} className="space-y-3">
                <div className="flex flex-col gap-2.5 sm:flex-row">
                  <Input
                    id="submission-url"
                    type="url"
                    required
                    aria-label="Public deliverable URL"
                    value={submissionUrl}
                    onChange={(e) => setSubmissionUrl(e.target.value)}
                    placeholder={
                      contract.deliverable_type === "GITHUB_REPO"
                        ? "https://github.com/owner/repository"
                        : "https://your-live-deployment.vercel.app"
                    }
                    className="h-10 rounded-md bg-background px-3 font-mono text-xs"
                  />
                  <Button
                    type="submit"
                    size="lg"
                    disabled={verifying}
                    className="h-10 shrink-0 rounded-md px-4 font-semibold"
                  >
                    {verifying
                      ? "Verifying..."
                      : contract.status === "REJECTED"
                        ? "Resubmit Deliverable"
                        : "Verify Deliverable"}
                  </Button>
                </div>

                {verifyError && (
                  <Alert
                    variant="destructive"
                    className="border-destructive/40 bg-destructive/10 text-[#E59898]"
                  >
                    <WarningCircleIcon />
                    <AlertDescription className="text-xs text-[#E59898]">
                      {verifyError}
                    </AlertDescription>
                  </Alert>
                )}
              </form>
            </Card>
          )}

          {contract.status === "VERIFYING" && (
            <Alert className="border-primary/40 bg-primary/10 p-4 text-foreground">
              <WarningCircleIcon className="text-primary" />
              <AlertTitle className="text-primary">
                Verification In Progress
              </AlertTitle>
              <AlertDescription className="text-xs text-muted-foreground">
                Firecrawl extraction and AI structured auditing are locked for
                this escrow until completion.
              </AlertDescription>
            </Alert>
          )}

          {contract.status === "APPROVED" && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-[#4E9F76]/40 bg-[#4E9F76]/10 p-4">
              <div className="flex items-center gap-2.5">
                <ShieldCheckIcon
                  size={20}
                  weight="fill"
                  className="text-[#4E9F76]"
                />
                <div>
                  <p className="text-sm font-semibold text-foreground">
                    Milestone Settled On-Chain
                  </p>
                  <p className="text-xs text-[#7BC49D]">
                    {formatAssetAmount(contract.amount_usdc, contract.currency)}{" "}
                    released to freelancer wallet
                  </p>
                </div>
              </div>

              {contract.release_tx_hash && (
                <a
                  href={getExplorerTxUrl(contract.release_tx_hash)}
                  target="_blank"
                  rel="noreferrer"
                  className={buttonVariants({
                    variant: "default",
                    size: "sm",
                    className: "h-9 rounded-md px-3.5 text-xs font-semibold",
                  })}
                >
                  Solana Explorer
                  <ArrowSquareOutIcon size={14} weight="bold" />
                </a>
              )}
            </div>
          )}

          <div>
            <div className="flex items-center justify-between gap-2 border-b border-border pb-3">
              <div className="flex items-center gap-2.5">
                <h2 className="text-sm font-semibold text-foreground">
                  Acceptance Criteria
                </h2>
                {contract.status !== "DRAFT" && (
                  <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                    <LockSimpleIcon size={12} />
                    Locked after funding
                  </span>
                )}
              </div>
              <div className="flex items-center gap-3">
                {contract.status === "DRAFT" && (
                  <button
                    type="button"
                    onClick={() => setEditOpen(true)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                  >
                    <PencilSimpleIcon size={12} />
                    Edit
                  </button>
                )}
                <span className="font-mono text-xs text-muted-foreground">
                  {report
                    ? `${report.criteriaBreakdown.filter((c) => c.met).length}/${
                        contract.acceptance_criteria.length
                      } verified`
                    : `${contract.acceptance_criteria.length} required`}
                </span>
              </div>
            </div>

            <div className="divide-y divide-border">
              {contract.acceptance_criteria.map((criterion, idx) => {
                const evaluation = report?.criteriaBreakdown[idx];
                return (
                  <div key={`${idx}-${criterion}`} className="py-3.5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3">
                        {evaluation ? (
                          evaluation.met ? (
                            <CheckSquareIcon
                              size={18}
                              weight="fill"
                              className="mt-0.5 shrink-0 text-[#4E9F76]"
                            />
                          ) : (
                            <WarningCircleIcon
                              size={18}
                              weight="fill"
                              className="mt-0.5 shrink-0 text-destructive"
                            />
                          )
                        ) : (
                          <SquareIcon
                            size={18}
                            className="mt-0.5 shrink-0 text-input"
                          />
                        )}
                        <div>
                          <p className="text-sm text-foreground">{criterion}</p>
                          {evaluation && (
                            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                              {evaluation.evidence}
                            </p>
                          )}
                        </div>
                      </div>

                      {evaluation && (
                        <span
                          className={`shrink-0 rounded px-2 py-0.5 font-mono text-[11px] font-medium ${
                            evaluation.met
                              ? "bg-[#4E9F76]/15 text-[#7BC49D]"
                              : "bg-destructive/15 text-[#E59898]"
                          }`}
                        >
                          {evaluation.met ? "MET" : "UNMET"}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div>
            <h2 className="border-b border-border pb-3 text-sm font-semibold text-foreground">
              Custody & Ledger Parties
            </h2>

            <dl className="divide-y divide-border text-xs">
              {(
                [
                  {
                    key: "client",
                    label: "Client Wallet",
                    value: contract.client_wallet,
                    href: getExplorerAddressUrl(contract.client_wallet),
                  },
                  {
                    key: "freelancer",
                    label: "Freelancer Wallet",
                    value: contract.freelancer_wallet,
                    href: getExplorerAddressUrl(contract.freelancer_wallet),
                  },
                  {
                    key: "escrow",
                    label: "Escrow Vault",
                    value: contract.escrow_public_key,
                    href: getExplorerAddressUrl(contract.escrow_public_key),
                  },
                  ...(contract.funding_tx_hash
                    ? [
                        {
                          key: "fundingTx",
                          label: "Funding Tx",
                          value: contract.funding_tx_hash,
                          href: getExplorerTxUrl(contract.funding_tx_hash),
                        },
                      ]
                    : []),
                  ...(contract.release_tx_hash
                    ? [
                        {
                          key: "releaseTx",
                          label: "Release Tx",
                          value: contract.release_tx_hash,
                          href: getExplorerTxUrl(contract.release_tx_hash),
                        },
                      ]
                    : []),
                ] as const
              ).map((row) => (
                <div
                  key={row.key}
                  className="flex flex-wrap items-center justify-between gap-2 py-2.5"
                >
                  <dt className="text-muted-foreground">{row.label}</dt>
                  <dd className="flex items-center gap-2 font-mono text-foreground">
                    <span>{truncateAddress(row.value, 8)}</span>
                    <button
                      type="button"
                      onClick={() => copyValue(row.key, row.value)}
                      aria-label={`Copy ${row.label}`}
                      className="rounded p-1 text-muted-foreground hover:bg-card hover:text-foreground"
                    >
                      {copiedKey === row.key ? (
                        <CheckIcon size={13} className="text-[#4E9F76]" />
                      ) : (
                        <CopyIcon size={13} />
                      )}
                    </button>
                    <a
                      href={row.href}
                      target="_blank"
                      rel="noreferrer"
                      aria-label={`Open ${row.label} on Solana Explorer`}
                      className="rounded p-1 text-muted-foreground hover:bg-card hover:text-primary"
                    >
                      <ArrowSquareOutIcon size={13} />
                    </a>
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        </div>

        <div className="lg:col-span-4">
          <VerificationTimeline
            contract={contract}
            liveSteps={liveSteps}
            liveLogs={liveLogs}
            scrapeMeta={scrapeMeta}
          />
        </div>
      </div>

      <Sheet open={editOpen} onOpenChange={setEditOpen}>
        <SheetContent
          side="right"
          className="w-full overflow-y-auto border-border bg-card p-5 sm:max-w-xl sm:p-6"
        >
          <SheetHeader className="border-b border-border p-0 pb-4">
            <SheetTitle className="text-lg font-semibold">
              Edit Draft Escrow
            </SheetTitle>
            <SheetDescription className="text-xs text-muted-foreground">
              Update milestone terms or acceptance criteria before funding.
              Terms lock once a deposit is verified on-chain.
            </SheetDescription>
          </SheetHeader>

          <div className="mt-2">
            {editOpen && (
              <CreateContractForm
                initialContract={contract}
                onCancel={() => setEditOpen(false)}
                onSuccess={(updated) => {
                  setContract(updated);
                  setEditOpen(false);
                }}
              />
            )}
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}
