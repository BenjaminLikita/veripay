export type ContractStatus =
  | "DRAFT"
  | "FUNDED"
  | "VERIFYING"
  | "APPROVED"
  | "REJECTED";

export type AssetCurrency = "SOL" | "USDC";

export type DeliverableType = "GITHUB_REPO" | "LIVE_WEBSITE";

export interface CriterionEvaluation {
  criterion: string;
  met: boolean;
  evidence: string;
}

export interface AuditReport {
  passed: boolean;
  confidenceScore: number;
  criteriaBreakdown: CriterionEvaluation[];
  summary: string;
}

export interface Contract {
  id: string;
  title: string;
  description: string;
  acceptance_criteria: string[];
  amount_usdc: number;
  currency: AssetCurrency;
  deliverable_type: DeliverableType;
  client_wallet: string;
  freelancer_wallet: string;
  escrow_public_key: string;
  status: ContractStatus;
  funding_tx_hash: string | null;
  release_tx_hash: string | null;
  submission_url: string | null;
  ai_audit_report: AuditReport | null;
  created_at: string;
  updated_at?: string;
}

export type VerificationStepKey = "fund" | "scrape" | "audit" | "payout";

export type VerificationStreamEvent =
  | {
      type: "step";
      step: VerificationStepKey;
      status: "running" | "success" | "failed" | "skipped";
      message: string;
      data?: Record<string, unknown>;
    }
  | {
      type: "log";
      timestamp: string;
      level: "info" | "success" | "warn" | "error";
      message: string;
    }
  | {
      type: "complete";
      contract: Contract;
      explorerUrl: string | null;
      scrapeMeta: {
        url: string;
        title: string | null;
        characterCount: number;
        truncated: boolean;
      };
      audit: AuditReport;
    }
  | {
      type: "error";
      message: string;
      contract?: Contract | null;
    };
