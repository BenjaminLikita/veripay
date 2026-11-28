import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { evaluateDeliverable } from "@/lib/agent";
import { apiErrorResponse, isValidUuid } from "@/lib/api-utils";
import {
  scrapeDeliverableUrl,
  validatePublicDeliverableUrl,
} from "@/lib/firecrawl";
import { formatAssetAmount, releaseEscrowFunds } from "@/lib/solana";
import {
  claimContractForVerification,
  finalizeContractVerification,
  getContractById,
  revertContractVerification,
} from "@/lib/supabase";
import type {
  AuditReport,
  Contract,
  VerificationStreamEvent,
} from "@/types/contract";

export const maxDuration = 60;

const VerifyContractSchema = z.object({
  submissionUrl: z
    .string()
    .trim()
    .min(8, "Enter a valid public deliverable URL.")
    .max(2048, "Deliverable URL is too long."),
});

interface PipelineResult {
  contract: Contract;
  scrapeMeta: {
    url: string;
    title: string | null;
    characterCount: number;
    truncated: boolean;
  };
  audit: AuditReport;
  payout: { signature: string; explorerUrl: string } | null;
  explorerUrl: string | null;
}

async function runVerificationPipeline(
  claimed: Contract,
  previousStatus: "FUNDED" | "REJECTED",
  submissionUrl: string,
  emit?: (event: VerificationStreamEvent) => void
): Promise<PipelineResult> {
  const log = (
    level: "info" | "success" | "warn" | "error",
    message: string
  ) => {
    emit?.({
      type: "log",
      timestamp: new Date().toISOString(),
      level,
      message,
    });
  };

  let scraped;
  try {
    emit?.({
      type: "step",
      step: "scrape",
      status: "running",
      message: `Extracting markdown from ${submissionUrl}`,
    });
    log("info", `Firecrawl scraping ${submissionUrl}...`);

    scraped = await scrapeDeliverableUrl(submissionUrl);

    emit?.({
      type: "step",
      step: "scrape",
      status: "success",
      message: `Extracted ${scraped.characterCount.toLocaleString()} characters`,
      data: {
        title: scraped.title,
        characterCount: scraped.characterCount,
        truncated: scraped.truncated,
      },
    });
    log(
      "success",
      `Firecrawl extracted ${scraped.characterCount.toLocaleString()} characters${
        scraped.title ? ` (${scraped.title})` : ""
      }.`
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Firecrawl scrape failed.";
    emit?.({
      type: "step",
      step: "scrape",
      status: "failed",
      message,
    });
    log("error", message);
    await revertContractVerification({ id: claimed.id, previousStatus });
    throw error;
  }

  let auditResult;
  try {
    emit?.({
      type: "step",
      step: "audit",
      status: "running",
      message: `Auditing ${claimed.acceptance_criteria.length} acceptance criteria`,
    });
    log(
      "info",
      `Evaluating deliverable against ${claimed.acceptance_criteria.length} acceptance criteria...`
    );

    auditResult = await evaluateDeliverable({
      title: claimed.title,
      description: claimed.description,
      deliverableType: claimed.deliverable_type,
      submissionUrl: scraped.url,
      acceptanceCriteria: claimed.acceptance_criteria,
      markdown: scraped.markdown,
    });

    const metCount = auditResult.report.criteriaBreakdown.filter(
      (c) => c.met
    ).length;

    emit?.({
      type: "step",
      step: "audit",
      status: auditResult.report.passed ? "success" : "failed",
      message: auditResult.report.passed
        ? `Passed ${metCount}/${claimed.acceptance_criteria.length} criteria (${auditResult.report.confidenceScore}% confidence)`
        : `Failed audit: ${metCount}/${claimed.acceptance_criteria.length} criteria met`,
      data: {
        modelId: auditResult.modelId,
        confidenceScore: auditResult.report.confidenceScore,
        passed: auditResult.report.passed,
      },
    });
    log(
      auditResult.report.passed ? "success" : "warn",
      `AI audit (${auditResult.modelId}) completed: ${metCount}/${claimed.acceptance_criteria.length} criteria met, ${auditResult.report.confidenceScore}% confidence.`
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "AI evaluation failed.";
    emit?.({
      type: "step",
      step: "audit",
      status: "failed",
      message,
    });
    log("error", message);
    await revertContractVerification({ id: claimed.id, previousStatus });
    throw error;
  }

  const scrapeMeta = {
    url: scraped.url,
    title: scraped.title,
    characterCount: scraped.characterCount,
    truncated: scraped.truncated,
  };

  if (!auditResult.report.passed) {
    emit?.({
      type: "step",
      step: "payout",
      status: "skipped",
      message: "Escrow funds retained until unmet criteria are resolved",
    });
    log(
      "warn",
      "Escrow payout held. Contract marked REJECTED with detailed evidence for resubmission."
    );

    const updated = await finalizeContractVerification({
      id: claimed.id,
      status: "REJECTED",
      aiAuditReport: auditResult.report,
      releaseTxHash: null,
    });

    return {
      contract: updated,
      scrapeMeta,
      audit: auditResult.report,
      payout: null,
      explorerUrl: null,
    };
  }

  try {
    emit?.({
      type: "step",
      step: "payout",
      status: "running",
      message: `Releasing ${formatAssetAmount(
        claimed.amount_usdc,
        claimed.currency
      )} on Solana Devnet`,
    });
    log(
      "info",
      `Signing and broadcasting ${formatAssetAmount(
        claimed.amount_usdc,
        claimed.currency
      )} release to ${claimed.freelancer_wallet}...`
    );

    const payout = await releaseEscrowFunds({
      recipientAddress: claimed.freelancer_wallet,
      amount: claimed.amount_usdc,
      currency: claimed.currency,
    });

    const updated = await finalizeContractVerification({
      id: claimed.id,
      status: "APPROVED",
      aiAuditReport: auditResult.report,
      releaseTxHash: payout.signature,
    });

    emit?.({
      type: "step",
      step: "payout",
      status: "success",
      message: `Settled on Solana Devnet (${payout.signature.slice(0, 10)}...)`,
      data: {
        signature: payout.signature,
        explorerUrl: payout.explorerUrl,
      },
    });
    log("success", `Settlement confirmed on Solana Devnet: ${payout.signature}`);

    return {
      contract: updated,
      scrapeMeta,
      audit: auditResult.report,
      payout,
      explorerUrl: payout.explorerUrl,
    };
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Solana Devnet payout release failed.";
    emit?.({
      type: "step",
      step: "payout",
      status: "failed",
      message,
    });
    log("error", `Payout failed: ${message}`);

    // Preserve the passing audit report while allowing payout retry from FUNDED
    await revertContractVerification({
      id: claimed.id,
      previousStatus: "FUNDED",
      aiAuditReport: auditResult.report,
    });
    throw error;
  }
}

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

    const { submissionUrl } = VerifyContractSchema.parse(rawBody);
    let safeUrl: string;
    try {
      safeUrl = validatePublicDeliverableUrl(submissionUrl);
    } catch (error) {
      return apiErrorResponse(error, 400);
    }

    const contract = await getContractById(id);
    if (!contract) {
      return NextResponse.json(
        { error: "Escrow contract not found." },
        { status: 404 }
      );
    }

    if (contract.status === "DRAFT") {
      return NextResponse.json(
        { error: "Escrow must be funded on-chain before verification can run." },
        { status: 409 }
      );
    }
    if (contract.status === "VERIFYING") {
      return NextResponse.json(
        { error: "Verification is already in progress for this contract." },
        { status: 409 }
      );
    }
    if (contract.status === "APPROVED") {
      return NextResponse.json(
        { error: "Contract has already been approved and settled." },
        { status: 409 }
      );
    }

    const previousStatus = contract.status;
    const claimed = await claimContractForVerification({
      id,
      previousStatus,
      submissionUrl: safeUrl,
    });

    if (!claimed) {
      return NextResponse.json(
        { error: "Another verification request already claimed this contract." },
        { status: 409 }
      );
    }

    const wantsStream = request.headers
      .get("accept")
      ?.includes("application/x-ndjson");

    if (wantsStream) {
      const encoder = new TextEncoder();
      const stream = new ReadableStream({
        async start(controller) {
          const send = (event: VerificationStreamEvent) => {
            controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
          };

          try {
            const result = await runVerificationPipeline(
              claimed,
              previousStatus,
              safeUrl,
              send
            );
            send({
              type: "complete",
              contract: result.contract,
              explorerUrl: result.explorerUrl,
              scrapeMeta: result.scrapeMeta,
              audit: result.audit,
            });
          } catch (error) {
            const latest = await getContractById(id).catch(() => null);
            send({
              type: "error",
              message:
                error instanceof Error
                  ? error.message
                  : "Verification pipeline failed.",
              contract: latest,
            });
          } finally {
            controller.close();
          }
        },
      });

      return new Response(stream, {
        status: 200,
        headers: {
          "Content-Type": "application/x-ndjson; charset=utf-8",
          "Cache-Control": "no-cache, no-transform",
        },
      });
    }

    const result = await runVerificationPipeline(
      claimed,
      previousStatus,
      safeUrl
    );

    return NextResponse.json(
      {
        contract: result.contract,
        scrape: result.scrapeMeta,
        audit: result.audit,
        payout: result.payout,
        explorerUrl: result.explorerUrl,
      },
      { status: 200 }
    );
  } catch (error) {
    return apiErrorResponse(error);
  }
}
