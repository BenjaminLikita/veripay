import {
  createAssociatedTokenAccountIdempotentInstruction,
  createTransferInstruction,
  getAssociatedTokenAddress,
} from "@solana/spl-token";
import {
  Connection,
  LAMPORTS_PER_SOL,
  PublicKey,
  SystemProgram,
  Transaction,
} from "@solana/web3.js";
import type { AssetCurrency } from "@/types/contract";

export const DEFAULT_SOLANA_RPC_URL = "https://api.devnet.solana.com";
export const DEFAULT_DEVNET_USDC_MINT =
  "4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU";
export const USDC_DECIMALS = 6;
export const SOL_DECIMALS = 9;

export function getSolanaRpcUrl(): string {
  return process.env.NEXT_PUBLIC_SOLANA_RPC_URL?.trim() || DEFAULT_SOLANA_RPC_URL;
}

export function getUsdcMintAddress(): string {
  return process.env.NEXT_PUBLIC_USDC_MINT?.trim() || DEFAULT_DEVNET_USDC_MINT;
}

export function getDecimalsForCurrency(currency: AssetCurrency): number {
  return currency === "SOL" ? SOL_DECIMALS : USDC_DECIMALS;
}

/**
 * Converts a decimal amount string or number into integer base units without
 * binary floating-point rounding drift.
 */
export function toBaseUnits(amount: number | string, decimals: number): bigint {
  const normalized =
    typeof amount === "number"
      ? amount.toLocaleString("en-US", {
          useGrouping: false,
          maximumFractionDigits: decimals,
        })
      : amount.trim();

  if (!/^\d+(\.\d+)?$/.test(normalized)) {
    throw new Error(`Invalid positive decimal amount: "${String(amount)}"`);
  }

  const [wholePart, fracPart = ""] = normalized.split(".");
  if (fracPart.length > decimals) {
    throw new Error(
      `Amount "${normalized}" exceeds maximum precision of ${decimals} decimals`
    );
  }

  const paddedFrac = fracPart.padEnd(decimals, "0");
  return BigInt(`${wholePart}${paddedFrac}`);
}

export function fromBaseUnits(raw: bigint, decimals: number): number {
  const divisor = 10n ** BigInt(decimals);
  const whole = raw / divisor;
  const frac = raw % divisor;
  return Number(`${whole}.${frac.toString().padStart(decimals, "0")}`);
}

export function isValidSolanaAddress(address: string): boolean {
  const trimmed = address.trim();
  if (!trimmed) return false;
  try {
    new PublicKey(trimmed);
    return true;
  } catch {
    return false;
  }
}

export function truncateAddress(address: string, chars = 4): string {
  if (address.length <= chars * 2 + 3) return address;
  return `${address.slice(0, chars)}...${address.slice(-chars)}`;
}

export function getExplorerTxUrl(signature: string): string {
  return `https://explorer.solana.com/tx/${encodeURIComponent(signature)}?cluster=devnet`;
}

export function getExplorerAddressUrl(address: string): string {
  return `https://explorer.solana.com/address/${encodeURIComponent(address)}?cluster=devnet`;
}

export function formatAssetAmount(
  amount: number,
  currency: AssetCurrency
): string {
  const maxDigits = currency === "SOL" ? 4 : 2;
  const formatted = new Intl.NumberFormat("en-US", {
    minimumFractionDigits: currency === "USDC" ? 2 : 0,
    maximumFractionDigits: maxDigits,
  }).format(amount);
  return `${formatted} ${currency}`;
}

export interface BuildClientFundingTxParams {
  connection: Connection;
  payer: PublicKey;
  recipient: PublicKey;
  amount: number;
  currency: AssetCurrency;
  usdcMint?: string;
}

/**
 * Constructs an unsigned Devnet SOL or SPL USDC funding transaction ready for
 * a connected browser wallet to sign and send.
 */
export async function buildClientFundingTransaction({
  connection,
  payer,
  recipient,
  amount,
  currency,
  usdcMint = getUsdcMintAddress(),
}: BuildClientFundingTxParams): Promise<Transaction> {
  const tx = new Transaction();

  if (currency === "SOL") {
    const lamports = toBaseUnits(amount, SOL_DECIMALS);
    if (lamports <= 0n || lamports > BigInt(Number.MAX_SAFE_INTEGER)) {
      throw new Error("SOL amount is out of valid transfer range.");
    }
    tx.add(
      SystemProgram.transfer({
        fromPubkey: payer,
        toPubkey: recipient,
        lamports: Number(lamports),
      })
    );
  } else {
    const mintPubkey = new PublicKey(usdcMint);
    const rawAmount = toBaseUnits(amount, USDC_DECIMALS);
    if (rawAmount <= 0n) {
      throw new Error("USDC amount must be greater than zero.");
    }

    const senderAta = await getAssociatedTokenAddress(mintPubkey, payer);
    const senderAtaInfo = await connection.getAccountInfo(senderAta);
    if (!senderAtaInfo) {
      throw new Error(
        `Your connected wallet does not have a Devnet USDC token account (${truncateAddress(
          senderAta.toBase58()
        )}). Claim Devnet USDC from the Circle faucet or use SOL instead.`
      );
    }

    const recipientAta = await getAssociatedTokenAddress(
      mintPubkey,
      recipient,
      true
    );

    // Ensure escrow ATA exists without failing if created concurrently
    tx.add(
      createAssociatedTokenAccountIdempotentInstruction(
        payer,
        recipientAta,
        recipient,
        mintPubkey
      )
    );

    tx.add(
      createTransferInstruction(senderAta, recipientAta, payer, rawAmount)
    );
  }

  const { blockhash, lastValidBlockHeight } =
    await connection.getLatestBlockhash("confirmed");
  tx.recentBlockhash = blockhash;
  tx.lastValidBlockHeight = lastValidBlockHeight;
  tx.feePayer = payer;

  return tx;
}

export function getRequiredFundingBalanceHint(
  amount: number,
  currency: AssetCurrency
): string {
  if (currency === "SOL") {
    const total = amount + 5000 / LAMPORTS_PER_SOL;
    return `${total.toFixed(4)} SOL (including network fee)`;
  }
  return `${amount.toFixed(2)} USDC + ~0.0021 SOL for token account/fees`;
}
