import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { WarningCircleIcon } from "@phosphor-icons/react/ssr";
import { ContractDetailClient } from "@/components/ContractDetailClient";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { isValidUuid } from "@/lib/api-utils";
import { getContractById, SupabaseConfigError } from "@/lib/supabase";

function ContractDetailSkeleton() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="h-4 w-36 animate-pulse rounded bg-card" />
      <div className="mt-6 grid grid-cols-1 gap-8 lg:grid-cols-12">
        <div className="h-96 animate-pulse rounded-md border border-border bg-card lg:col-span-8" />
        <div className="h-96 animate-pulse rounded-md border border-border bg-card lg:col-span-4" />
      </div>
    </div>
  );
}

async function ContractLoader({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await connection();
  const { id } = await params;

  if (!isValidUuid(id)) {
    notFound();
  }

  let contract = null;
  let configError: string | null = null;

  try {
    contract = await getContractById(id);
  } catch (error) {
    if (error instanceof SupabaseConfigError) {
      configError = error.message;
    } else {
      throw error;
    }
  }

  if (configError) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
        <Alert
          variant="default"
          className="border-primary/40 bg-primary/10 p-6 text-foreground"
        >
          <WarningCircleIcon className="text-primary" />
          <AlertTitle>Supabase Configuration Missing</AlertTitle>
          <AlertDescription className="mt-1 text-muted-foreground">
            <p>{configError}</p>
            <Button
              nativeButton={false}
              render={<Link href="/dashboard" />}
              variant="outline"
              size="lg"
              className="mt-4 h-9 rounded-md px-3.5 text-xs"
            >
              Return to Contracts
            </Button>
          </AlertDescription>
        </Alert>
      </div>
    );
  }

  if (!contract) {
    notFound();
  }

  return <ContractDetailClient initialContract={contract} />;
}

export default function ContractDetailPage({
  params,
}: PageProps<"/contracts/[id]">) {
  return (
    <Suspense fallback={<ContractDetailSkeleton />}>
      <ContractLoader params={params} />
    </Suspense>
  );
}
