import { Suspense } from "react";
import { connection } from "next/server";
import { DashboardClient } from "@/components/DashboardClient";
import { getEscrowPublicKey } from "@/lib/solana";
import { listContracts } from "@/lib/supabase";
import type { Contract } from "@/types/contract";

function DashboardSkeleton() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="h-8 w-56 animate-pulse rounded bg-[#181A1F]" />
      <div className="mt-2 h-4 w-96 max-w-full animate-pulse rounded bg-[#181A1F]/60" />
      <div className="mt-6 h-24 animate-pulse rounded-md border border-[#282B32] bg-[#181A1F]" />
      <div className="mt-6 h-64 animate-pulse rounded-md border border-[#282B32] bg-[#181A1F]" />
    </div>
  );
}

async function DashboardLoader() {
  await connection();

  let contracts: Contract[] = [];
  let setupError: string | null = null;
  let escrowPublicKey: string | null = null;

  try {
    escrowPublicKey = getEscrowPublicKey();
  } catch {
    escrowPublicKey = null;
  }

  try {
    contracts = await listContracts();
  } catch (error) {
    setupError =
      error instanceof Error
        ? error.message
        : "Unable to connect to Supabase.";
  }

  return (
    <DashboardClient
      initialContracts={contracts}
      escrowPublicKey={escrowPublicKey}
      setupError={setupError}
    />
  );
}

export default function DashboardPage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <DashboardLoader />
    </Suspense>
  );
}
