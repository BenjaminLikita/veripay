"use client";

import { useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useWallet } from "@solana/wallet-adapter-react";
import {
  ArrowsClockwiseIcon,
  CodeIcon,
  GlobeIcon,
  PlusIcon,
  WarningCircleIcon,
} from "@phosphor-icons/react";
import { CreateContractForm } from "@/components/CreateContractForm";
import { StatusBadge } from "@/components/StatusBadge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { formatAssetAmount, truncateAddress } from "@/lib/solana-shared";
import type { Contract, ContractStatus } from "@/types/contract";

interface DashboardClientProps {
  initialContracts: Contract[];
  escrowPublicKey: string | null;
  setupError: string | null;
}

type RoleFilter = "ALL" | "CLIENT" | "FREELANCER";
type StatusFilter = "ALL" | ContractStatus;

export function DashboardClient({
  initialContracts,
  escrowPublicKey,
  setupError,
}: DashboardClientProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { publicKey } = useWallet();
  const connectedAddress = publicKey?.toBase58() ?? "";

  const [contracts, setContracts] = useState<Contract[]>(initialContracts);
  const [roleFilter, setRoleFilter] = useState<RoleFilter>("ALL");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");
  const [refreshing, setRefreshing] = useState(false);
  const [refreshError, setRefreshError] = useState<string | null>(setupError);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const isCreateParam = searchParams.get("create") === "1";
  const isDrawerOpen = drawerOpen || isCreateParam;

  function closeDrawer() {
    setDrawerOpen(false);
    if (isCreateParam) {
      router.replace("/dashboard");
    }
  }

  async function refreshContracts() {
    setRefreshing(true);
    setRefreshError(null);
    try {
      const response = await fetch("/api/contracts", { cache: "no-store" });
      const payload = (await response.json()) as {
        contracts?: Contract[];
        error?: string;
      };
      if (!response.ok || !payload.contracts) {
        throw new Error(payload.error || "Failed to refresh contracts.");
      }
      setContracts(payload.contracts);
    } catch (error) {
      setRefreshError(
        error instanceof Error ? error.message : "Failed to refresh contracts.",
      );
    } finally {
      setRefreshing(false);
    }
  }

  const metrics = useMemo(() => {
    let lockedSol = 0;
    let lockedUsdc = 0;
    let settledCount = 0;
    let activeAudits = 0;

    for (const c of contracts) {
      if (
        c.status === "FUNDED" ||
        c.status === "VERIFYING" ||
        c.status === "REJECTED"
      ) {
        if (c.currency === "SOL") lockedSol += c.amount_usdc;
        else lockedUsdc += c.amount_usdc;
      }
      if (c.status === "APPROVED") settledCount += 1;
      if (c.status === "VERIFYING") activeAudits += 1;
    }

    return {
      total: contracts.length,
      lockedSummary:
        lockedSol > 0 && lockedUsdc > 0
          ? `${lockedSol.toFixed(2)} SOL + ${lockedUsdc.toFixed(2)} USDC`
          : lockedUsdc > 0
            ? `${lockedUsdc.toFixed(2)} USDC`
            : `${lockedSol.toFixed(2)} SOL`,
      settledCount,
      activeAudits,
    };
  }, [contracts]);

  const filteredContracts = useMemo(() => {
    return contracts.filter((contract) => {
      if (statusFilter !== "ALL" && contract.status !== statusFilter) {
        return false;
      }
      if (roleFilter === "CLIENT" && connectedAddress) {
        return contract.client_wallet === connectedAddress;
      }
      if (roleFilter === "FREELANCER" && connectedAddress) {
        return contract.freelancer_wallet === connectedAddress;
      }
      return true;
    });
  }, [contracts, roleFilter, statusFilter, connectedAddress]);

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
            Escrow Contracts
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Manage Solana Devnet milestone contracts, fund drafts, and trigger
            autonomous verification.
          </p>
          {escrowPublicKey && (
            <p className="mt-2 font-mono text-xs text-[#636873]">
              Custody vault: {truncateAddress(escrowPublicKey, 6)}
            </p>
          )}
        </div>

        <div className="flex items-center gap-2.5">
          <Button
            type="button"
            variant="outline"
            size="lg"
            onClick={refreshContracts}
            disabled={refreshing}
            className="h-9 rounded-md px-3.5"
          >
            <ArrowsClockwiseIcon
              size={15}
              className={refreshing ? "animate-spin" : ""}
            />
            Refresh
          </Button>
          <Button
            type="button"
            size="lg"
            onClick={() => setDrawerOpen(true)}
            className="h-9 rounded-md px-4 font-semibold"
          >
            <PlusIcon size={15} weight="bold" />
            Create Escrow
          </Button>
        </div>
      </div>

      {refreshError && (
        <Alert className="mt-6 border-primary/40 bg-primary/10 px-4 py-3 text-foreground">
          <WarningCircleIcon className="text-primary" />
          <AlertTitle className="text-primary">
            Database Configuration Required
          </AlertTitle>
          <AlertDescription className="text-xs text-muted-foreground">
            {refreshError}
          </AlertDescription>
        </Alert>
      )}

      <Card className="mt-6 grid grid-cols-2 gap-0 divide-y divide-border py-0 lg:grid-cols-4 lg:divide-x lg:divide-y-0">
        <div className="p-4">
          <p className="text-xs text-muted-foreground">Total Escrows</p>
          <p className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-foreground">
            {metrics.total}
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs text-muted-foreground">Locked in Escrow</p>
          <p className="mt-1.5 font-mono text-xl font-semibold tabular-nums text-foreground sm:text-2xl">
            {metrics.lockedSummary}
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs text-muted-foreground">Settled Contracts</p>
          <p className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-[#4E9F76]">
            {metrics.settledCount}
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs text-muted-foreground">Active Audits</p>
          <p className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-primary">
            {metrics.activeAudits}
          </p>
        </div>
      </Card>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { key: "ALL", label: "All Contracts" },
              { key: "CLIENT", label: "As Client" },
              { key: "FREELANCER", label: "As Freelancer" },
            ] as const
          ).map((item) => {
            const disabled = item.key !== "ALL" && !connectedAddress;
            const active = roleFilter === item.key;
            return (
              <Button
                key={item.key}
                type="button"
                variant="outline"
                size="sm"
                disabled={disabled}
                onClick={() => setRoleFilter(item.key)}
                title={
                  disabled ? "Connect your wallet to filter by role" : undefined
                }
                className={`rounded-md ${
                  active
                    ? "border-primary bg-primary/12 text-primary"
                    : "text-muted-foreground"
                }`}
              >
                {item.label}
              </Button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              "ALL",
              "DRAFT",
              "FUNDED",
              "VERIFYING",
              "APPROVED",
              "REJECTED",
            ] as const
          ).map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => setStatusFilter(status)}
              className={`rounded border px-2.5 py-1 font-mono text-xs transition-colors ${
                statusFilter === status
                  ? "border-input bg-card text-foreground"
                  : "border-transparent text-[#636873] hover:text-muted-foreground"
              }`}
            >
              {status}
            </button>
          ))}
        </div>
      </div>

      {filteredContracts.length === 0 ? (
        <Card className="mt-6 items-center p-10 text-center">
          <Image
            src="/logo.png"
            alt="VeriPay logo"
            width={40}
            height={40}
            className="rounded-md border border-input"
          />
          <h2 className="mt-2 text-base font-semibold text-foreground">
            {contracts.length === 0
              ? "No escrow contracts yet"
              : "No contracts match your filters"}
          </h2>
          <p className="mx-auto max-w-md text-sm text-muted-foreground">
            {contracts.length === 0
              ? "Create a milestone contract, lock Devnet SOL or USDC in escrow, and run your first autonomous verification."
              : "Adjust the role or status filters above to inspect other escrow agreements."}
          </p>
          {contracts.length === 0 && (
            <Button
              type="button"
              size="lg"
              onClick={() => setDrawerOpen(true)}
              className="mt-2 h-9 rounded-md px-4 font-semibold"
            >
              <PlusIcon size={15} weight="bold" />
              Create Escrow
            </Button>
          )}
        </Card>
      ) : (
        <>
          <Card className="mt-6 hidden gap-0 py-0 md:block">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-border bg-background/60 text-xs font-medium text-muted-foreground">
                  <th className="px-4 py-3">Milestone</th>
                  <th className="px-4 py-3">Amount</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Parties</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border text-sm">
                {filteredContracts.map((contract) => (
                  <tr
                    key={contract.id}
                    className="transition-colors hover:bg-secondary/60"
                  >
                    <td className="px-4 py-3.5">
                      <Link
                        href={`/contracts/${contract.id}`}
                        className="font-medium text-foreground hover:text-primary"
                      >
                        {contract.title}
                      </Link>
                      <div className="mt-1 flex items-center gap-3 text-xs text-[#636873]">
                        {contract.deliverable_type === "GITHUB_REPO" ? (
                          <span className="inline-flex items-center gap-1">
                            <CodeIcon size={13} />
                            GitHub Repo
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1">
                            <GlobeIcon size={13} />
                            Live Website
                          </span>
                        )}
                        <span>
                          {contract.acceptance_criteria.length} criteria
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3.5 font-mono font-semibold tabular-nums text-foreground">
                      {formatAssetAmount(
                        contract.amount_usdc,
                        contract.currency,
                      )}
                    </td>
                    <td className="px-4 py-3.5">
                      <StatusBadge status={contract.status} />
                    </td>
                    <td className="px-4 py-3.5 font-mono text-xs text-muted-foreground">
                      <div>C: {truncateAddress(contract.client_wallet)}</div>
                      <div>
                        F: {truncateAddress(contract.freelancer_wallet)}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <Button
                        nativeButton={false}
                        render={<Link href={`/contracts/${contract.id}`} />}
                        variant="outline"
                        size="sm"
                        className="h-8 rounded px-3"
                      >
                        Inspect
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>

          <Card className="mt-6 gap-0 divide-y divide-border py-0 md:hidden">
            {filteredContracts.map((contract) => (
              <Link
                key={contract.id}
                href={`/contracts/${contract.id}`}
                className="block p-4 transition-colors hover:bg-secondary"
              >
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-sm font-semibold text-foreground">
                    {contract.title}
                  </h3>
                  <StatusBadge status={contract.status} />
                </div>
                <div className="mt-3 flex items-center justify-between text-xs">
                  <span className="font-mono font-semibold tabular-nums text-foreground">
                    {formatAssetAmount(contract.amount_usdc, contract.currency)}
                  </span>
                  <span className="font-mono text-muted-foreground">
                    {contract.acceptance_criteria.length} criteria
                  </span>
                </div>
              </Link>
            ))}
          </Card>
        </>
      )}

      <Sheet
        open={isDrawerOpen}
        onOpenChange={(open) => {
          if (!open) closeDrawer();
          else setDrawerOpen(true);
        }}
      >
        <SheetContent
          side="right"
          className="w-full overflow-y-auto border-border bg-card p-5 sm:max-w-xl sm:p-6"
        >
          <SheetHeader className="border-b border-border p-0 pb-4">
            <SheetTitle className="text-lg font-semibold">
              New Escrow Contract
            </SheetTitle>
            <SheetDescription className="text-xs text-muted-foreground">
              Define milestone terms before locking Devnet funds.
            </SheetDescription>
          </SheetHeader>

          <div className="mt-2">
            <CreateContractForm
              onCancel={closeDrawer}
              onSuccess={(created) => {
                setContracts((prev) => [created, ...prev]);
                setDrawerOpen(false);
              }}
            />
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}
