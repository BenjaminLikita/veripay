import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type {
  AssetCurrency,
  AuditReport,
  Contract,
  ContractStatus,
  DeliverableType,
} from "@/types/contract";

export class SupabaseConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SupabaseConfigError";
  }
}

export class DuplicateFundingTxError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DuplicateFundingTxError";
  }
}

interface RawContractRow {
  id: string;
  title: string;
  description: string;
  acceptance_criteria: unknown;
  amount_usdc: number | string;
  currency?: string | null;
  deliverable_type?: string | null;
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

function normalizeContract(row: RawContractRow): Contract {
  const criteria = Array.isArray(row.acceptance_criteria)
    ? row.acceptance_criteria.map((item) => String(item))
    : [];

  const currency: AssetCurrency =
    row.currency === "SOL" || row.currency === "USDC" ? row.currency : "USDC";

  const deliverableType: DeliverableType =
    row.deliverable_type === "GITHUB_REPO" ||
    row.deliverable_type === "LIVE_WEBSITE"
      ? row.deliverable_type
      : "LIVE_WEBSITE";

  return {
    id: row.id,
    title: row.title,
    description: row.description,
    acceptance_criteria: criteria,
    amount_usdc: Number(row.amount_usdc),
    currency,
    deliverable_type: deliverableType,
    client_wallet: row.client_wallet,
    freelancer_wallet: row.freelancer_wallet,
    escrow_public_key: row.escrow_public_key,
    status: row.status,
    funding_tx_hash: row.funding_tx_hash ?? null,
    release_tx_hash: row.release_tx_hash ?? null,
    submission_url: row.submission_url ?? null,
    ai_audit_report: row.ai_audit_report ?? null,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

export function isSupabaseConfigured(): boolean {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key =
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  return Boolean(url && key);
}

export function getSupabaseClient(): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key =
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();

  if (!url || !key) {
    throw new SupabaseConfigError(
      "Supabase environment variables are missing. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY (or SUPABASE_SERVICE_ROLE_KEY) in .env.local.",
    );
  }

  return createClient(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}

export interface ListContractsFilters {
  wallet?: string;
  status?: ContractStatus;
}

export async function listContracts(
  filters: ListContractsFilters = {},
): Promise<Contract[]> {
  const supabase = getSupabaseClient();
  let query = supabase
    .from("contracts")
    .select("*")
    .order("created_at", { ascending: false });

  if (filters.status) {
    query = query.eq("status", filters.status);
  }

  if (filters.wallet?.trim()) {
    const wallet = filters.wallet.trim();
    query = query.or(
      `client_wallet.eq.${wallet},freelancer_wallet.eq.${wallet}`,
    );
  }

  const { data, error } = await query;
  if (error) {
    throw new Error(`Failed to fetch contracts: ${error.message}`);
  }

  return ((data ?? []) as RawContractRow[]).map(normalizeContract);
}

export async function getContractById(id: string): Promise<Contract | null> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from("contracts")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (error) {
    throw new Error(`Failed to fetch contract ${id}: ${error.message}`);
  }

  return data ? normalizeContract(data as RawContractRow) : null;
}

export interface CreateContractInput {
  title: string;
  description: string;
  acceptance_criteria: string[];
  amount_usdc: number;
  currency: AssetCurrency;
  deliverable_type: DeliverableType;
  client_wallet: string;
  freelancer_wallet: string;
  escrow_public_key: string;
}

export type UpdateDraftContractInput = Omit<
  CreateContractInput,
  "escrow_public_key"
>;

export async function createContract(
  input: CreateContractInput,
): Promise<Contract> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from("contracts")
    .insert({
      title: input.title,
      description: input.description,
      acceptance_criteria: input.acceptance_criteria,
      amount_usdc: input.amount_usdc,
      currency: input.currency,
      deliverable_type: input.deliverable_type,
      client_wallet: input.client_wallet,
      freelancer_wallet: input.freelancer_wallet,
      escrow_public_key: input.escrow_public_key,
      status: "DRAFT",
    })
    .select("*")
    .single();
  console.log({ error, data });

  if (error || !data) {
    throw new Error(
      `Failed to create escrow contract: ${error?.message ?? "No row returned"}`,
    );
  }

  return normalizeContract(data as RawContractRow);
}

/**
 * Updates contract terms only while the contract remains in DRAFT status.
 * Enforces status = 'DRAFT' at the SQL layer to prevent edits after funding.
 */
export async function updateDraftContract(
  id: string,
  input: UpdateDraftContractInput,
): Promise<Contract | null> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from("contracts")
    .update({
      title: input.title,
      description: input.description,
      acceptance_criteria: input.acceptance_criteria,
      amount_usdc: input.amount_usdc,
      currency: input.currency,
      deliverable_type: input.deliverable_type,
      client_wallet: input.client_wallet,
      freelancer_wallet: input.freelancer_wallet,
    })
    .eq("id", id)
    .eq("status", "DRAFT")
    .select("*")
    .maybeSingle();

  if (error) {
    throw new Error(`Failed to update draft contract: ${error.message}`);
  }

  return data ? normalizeContract(data as RawContractRow) : null;
}

export async function markContractFunded({
  id,
  fundingTxHash,
}: {
  id: string;
  fundingTxHash: string;
}): Promise<Contract> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from("contracts")
    .update({
      status: "FUNDED",
      funding_tx_hash: fundingTxHash,
    })
    .eq("id", id)
    .eq("status", "DRAFT")
    .select("*")
    .maybeSingle();

  if (error) {
    if (error.code === "23505") {
      throw new DuplicateFundingTxError(
        "This transaction signature has already been used to fund another escrow contract.",
      );
    }
    throw new Error(`Failed to mark contract funded: ${error.message}`);
  }

  if (!data) {
    throw new Error(
      "Contract could not be transitioned to FUNDED (it may no longer be in DRAFT status).",
    );
  }

  return normalizeContract(data as RawContractRow);
}

/**
 * Atomically locks a FUNDED or REJECTED contract into VERIFYING so concurrent
 * requests cannot trigger duplicate audits or double payouts.
 */
export async function claimContractForVerification({
  id,
  previousStatus,
  submissionUrl,
}: {
  id: string;
  previousStatus: "FUNDED" | "REJECTED";
  submissionUrl: string;
}): Promise<Contract | null> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from("contracts")
    .update({
      status: "VERIFYING",
      submission_url: submissionUrl,
    })
    .eq("id", id)
    .eq("status", previousStatus)
    .select("*")
    .maybeSingle();

  if (error) {
    throw new Error(
      `Failed to lock contract for verification: ${error.message}`,
    );
  }

  return data ? normalizeContract(data as RawContractRow) : null;
}

export async function finalizeContractVerification({
  id,
  status,
  aiAuditReport,
  releaseTxHash = null,
}: {
  id: string;
  status: "APPROVED" | "REJECTED";
  aiAuditReport: AuditReport;
  releaseTxHash?: string | null;
}): Promise<Contract> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from("contracts")
    .update({
      status,
      ai_audit_report: aiAuditReport,
      release_tx_hash: releaseTxHash,
    })
    .eq("id", id)
    .select("*")
    .single();

  if (error || !data) {
    throw new Error(
      `Failed to finalize contract verification: ${error?.message ?? "No row returned"}`,
    );
  }

  return normalizeContract(data as RawContractRow);
}

export async function revertContractVerification({
  id,
  previousStatus,
  aiAuditReport,
}: {
  id: string;
  previousStatus: "FUNDED" | "REJECTED";
  aiAuditReport?: AuditReport | null;
}): Promise<Contract> {
  const supabase = getSupabaseClient();
  const payload: Record<string, unknown> = {
    status: previousStatus,
  };
  if (aiAuditReport !== undefined) {
    payload.ai_audit_report = aiAuditReport;
  }

  const { data, error } = await supabase
    .from("contracts")
    .update(payload)
    .eq("id", id)
    .select("*")
    .single();

  if (error || !data) {
    throw new Error(
      `Failed to revert contract status: ${error?.message ?? "No row returned"}`,
    );
  }

  return normalizeContract(data as RawContractRow);
}
