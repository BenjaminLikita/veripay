import { NextRequest, NextResponse, connection } from "next/server";
import { apiErrorResponse, isValidUuid } from "@/lib/api-utils";
import { ContractInputSchema } from "@/lib/contract-schema";
import { getContractById, updateDraftContract } from "@/lib/supabase";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  await connection();

  try {
    const { id } = await context.params;
    if (!isValidUuid(id)) {
      return NextResponse.json(
        { error: "Invalid contract ID format." },
        { status: 400 }
      );
    }

    const contract = await getContractById(id);
    if (!contract) {
      return NextResponse.json(
        { error: "Escrow contract not found." },
        { status: 404 }
      );
    }

    return NextResponse.json({ contract }, { status: 200 });
  } catch (error) {
    return apiErrorResponse(error);
  }
}

export async function PATCH(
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

    const parsed = ContractInputSchema.parse(rawBody);
    const existing = await getContractById(id);
    if (!existing) {
      return NextResponse.json(
        { error: "Escrow contract not found." },
        { status: 404 }
      );
    }

    if (existing.status !== "DRAFT") {
      return NextResponse.json(
        {
          error:
            "Only DRAFT contracts can be edited. Terms are locked once funded.",
        },
        { status: 409 }
      );
    }

    if (parsed.freelancer_wallet === existing.escrow_public_key) {
      return NextResponse.json(
        {
          error:
            "Freelancer wallet cannot be the same as the escrow vault address.",
        },
        { status: 400 }
      );
    }

    const updated = await updateDraftContract(id, {
      title: parsed.title,
      description: parsed.description,
      acceptance_criteria: parsed.acceptance_criteria,
      amount_usdc: parsed.amount_usdc,
      currency: parsed.currency,
      deliverable_type: parsed.deliverable_type,
      client_wallet: parsed.client_wallet,
      freelancer_wallet: parsed.freelancer_wallet,
    });

    if (!updated) {
      return NextResponse.json(
        {
          error:
            "Only DRAFT contracts can be edited. Terms are locked once funded.",
        },
        { status: 409 }
      );
    }

    return NextResponse.json({ contract: updated }, { status: 200 });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
