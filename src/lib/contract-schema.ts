import { z } from "zod";
import { isValidSolanaAddress } from "@/lib/solana-shared";

export const ContractInputSchema = z.object({
  title: z
    .string()
    .trim()
    .min(3, "Project title must be at least 3 characters.")
    .max(140, "Project title cannot exceed 140 characters."),
  description: z
    .string()
    .trim()
    .min(10, "Project description must be at least 10 characters.")
    .max(4000, "Project description cannot exceed 4000 characters."),
  acceptance_criteria: z
    .array(
      z
        .string()
        .trim()
        .min(5, "Each acceptance criterion must be at least 5 characters.")
        .max(400, "Each acceptance criterion cannot exceed 400 characters."),
    )
    .min(2, "Provide at least 2 specific acceptance criteria.")
    .max(6, "Provide at most 6 acceptance criteria."),
  amount_usdc: z.coerce
    .number()
    .finite("Escrow amount must be a valid number.")
    .positive("Escrow amount must be greater than zero.")
    .max(1_000_000, "Escrow amount exceeds hackathon single-contract cap."),
  currency: z.enum(["SOL", "USDC"]).default("SOL"),
  deliverable_type: z
    .enum(["GITHUB_REPO", "LIVE_WEBSITE"])
    .default("GITHUB_REPO"),
  client_wallet: z
    .string()
    .trim()
    .refine(
      isValidSolanaAddress,
      "Client wallet must be a valid Solana address.",
    ),
  freelancer_wallet: z
    .string()
    .trim()
    .refine(
      isValidSolanaAddress,
      "Freelancer wallet must be a valid Solana address.",
    ),
});
