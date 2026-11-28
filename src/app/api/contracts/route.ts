import { NextRequest, NextResponse, connection } from "next/server";
import { apiErrorResponse } from "@/lib/api-utils";
import { ContractInputSchema } from "@/lib/contract-schema";
import { getEscrowPublicKey } from "@/lib/solana";
import { createContract, listContracts } from "@/lib/supabase";
import type { ContractStatus } from "@/types/contract";

const VALID_STATUSES = new Set<ContractStatus>([
  "DRAFT",
  "FUNDED",
  "VERIFYING",
  "APPROVED",
  "REJECTED",
]);

export async function GET(request: NextRequest) {
  await connection();

  try {
    const wallet =
      request.nextUrl.searchParams.get("wallet")?.trim() || undefined;
    const rawStatus =
      request.nextUrl.searchParams.get("status")?.trim().toUpperCase() ||
      undefined;

    if (rawStatus && !VALID_STATUSES.has(rawStatus as ContractStatus)) {
      return NextResponse.json(
        { error: `Invalid status filter: ${rawStatus}` },
        { status: 400 },
      );
    }

    const contracts = await listContracts({
      wallet,
      status: rawStatus as ContractStatus | undefined,
    });

    let escrowPublicKey: string | null = null;
    try {
      escrowPublicKey = getEscrowPublicKey();
    } catch {
      escrowPublicKey = null;
    }

    return NextResponse.json({ contracts, escrowPublicKey }, { status: 200 });
  } catch (error) {
    return apiErrorResponse(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Request body must be valid JSON." },
        { status: 400 },
      );
    }

    console.log({ rawBody });
    const parsed = ContractInputSchema.parse(rawBody);
    console.log({ parsed });
    const escrowPublicKey = getEscrowPublicKey();
    console.log({ escrowPublicKey });

    if (parsed.freelancer_wallet === escrowPublicKey) {
      return NextResponse.json(
        {
          error:
            "Freelancer wallet cannot be the same as the escrow vault address.",
        },
        { status: 400 },
      );
    }

    const contract = await createContract({
      title: parsed.title,
      description: parsed.description,
      acceptance_criteria: parsed.acceptance_criteria,
      amount_usdc: parsed.amount_usdc,
      currency: parsed.currency,
      deliverable_type: parsed.deliverable_type,
      client_wallet: parsed.client_wallet,
      freelancer_wallet: parsed.freelancer_wallet,
      escrow_public_key: escrowPublicKey,
    });

    return NextResponse.json({ contract }, { status: 201 });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
