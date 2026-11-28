import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { apiErrorResponse, isValidUuid } from "@/lib/api-utils";
import { getExplorerTxUrl, verifyFundingTransaction } from "@/lib/solana";
import { getContractById, markContractFunded } from "@/lib/supabase";

const FundContractSchema = z.object({
  txHash: z
    .string()
    .trim()
    .min(32, "Solana transaction signature is too short.")
    .max(128, "Solana transaction signature is too long."),
});

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    if (!isValidUuid(id)) {
      return NextResponse.json(
        { error: "Invalid contract ID format." },
        { status: 400 }
      );
    }

    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Request body must be valid JSON." },
        { status: 400 }
      );
    }

    const { txHash } = FundContractSchema.parse(rawBody);
    const contract = await getContractById(id);

    if (!contract) {
      return NextResponse.json(
        { error: "Escrow contract not found." },
        { status: 404 }
      );
    }

    // Idempotent response when the same funding transaction is submitted again
    if (contract.status === "FUNDED" && contract.funding_tx_hash === txHash) {
      const explorerUrl = getExplorerTxUrl(txHash);
      return NextResponse.json(
        {
          contract,
          verification: {
            verified: true,
            actualAmount: contract.amount_usdc,
            currency: contract.currency,
            slot: null,
            blockTime: null,
            explorerUrl,
          },
          explorerUrl,
        },
        { status: 200 }
      );
    }

    if (contract.status !== "DRAFT") {
      return NextResponse.json(
        {
          error: `Contract is already in ${contract.status} status and cannot be funded again.`,
        },
        { status: 409 }
      );
    }

    const verification = await verifyFundingTransaction({
      signature: txHash,
      expectedRecipient: contract.escrow_public_key,
      expectedAmount: contract.amount_usdc,
      currency: contract.currency,
    });

    if (!verification.verified) {
      return NextResponse.json(
        {
          error:
            verification.error ||
            "On-chain verification failed for this funding transaction.",
          verification,
        },
        { status: 400 }
      );
    }

    const updated = await markContractFunded({
      id,
      fundingTxHash: txHash,
    });

    return NextResponse.json(
      {
        contract: updated,
        verification,
        explorerUrl: verification.explorerUrl,
      },
      { status: 200 }
    );
  } catch (error) {
    return apiErrorResponse(error);
  }
}
