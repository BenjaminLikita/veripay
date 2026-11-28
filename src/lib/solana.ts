import {
  createAssociatedTokenAccountIdempotentInstruction,
  createTransferInstruction,
  getAccount,
  getAssociatedTokenAddress,
} from "@solana/spl-token";
import {
  Connection,
  Keypair,
  LAMPORTS_PER_SOL,
  PublicKey,
  sendAndConfirmTransaction,
  SystemProgram,
  Transaction,
} from "@solana/web3.js";
import bs58 from "bs58";
import type { AssetCurrency } from "@/types/contract";
import {
  fromBaseUnits,
  getExplorerTxUrl,
  getSolanaRpcUrl,
  getUsdcMintAddress,
  SOL_DECIMALS,
  toBaseUnits,
  USDC_DECIMALS,
} from "@/lib/solana-shared";

export * from "@/lib/solana-shared";

export function getSolanaConnection(): Connection {
  return new Connection(getSolanaRpcUrl(), "confirmed");
}

/**
 * Loads the escrow Keypair from `ESCROW_PRIVATE_KEY`, supporting both Base58
 * secret keys and JSON byte arrays from `solana-keygen`.
 */
export function getEscrowKeypair(): Keypair {
  const raw = process.env.ESCROW_PRIVATE_KEY?.trim();
  if (!raw) {
    throw new Error(
      "ESCROW_PRIVATE_KEY is not configured. Add it to .env.local to sign escrow releases."
    );
  }

  let secretBytes: Uint8Array;
  if (raw.startsWith("[")) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      throw new Error(
        "ESCROW_PRIVATE_KEY starts with '[' but is not valid JSON."
      );
    }
    if (
      !Array.isArray(parsed) ||
      parsed.length !== 64 ||
      parsed.some(
        (n) => typeof n !== "number" || !Number.isInteger(n) || n < 0 || n > 255
      )
    ) {
      throw new Error(
        "ESCROW_PRIVATE_KEY JSON array must contain exactly 64 byte integers (0-255)."
      );
    }
    secretBytes = Uint8Array.from(parsed);
  } else {
    try {
      secretBytes = bs58.decode(raw);
    } catch {
      throw new Error(
        "ESCROW_PRIVATE_KEY is neither a valid Base58 string nor a 64-byte JSON array."
      );
    }
    if (secretBytes.length !== 64) {
      throw new Error(
        `ESCROW_PRIVATE_KEY decoded to ${secretBytes.length} bytes; expected 64 bytes.`
      );
    }
  }

  const keypair = Keypair.fromSecretKey(secretBytes);
  const configuredPubkey = process.env.NEXT_PUBLIC_ESCROW_PUBLIC_KEY?.trim();
  if (configuredPubkey && configuredPubkey !== keypair.publicKey.toBase58()) {
    throw new Error(
      "NEXT_PUBLIC_ESCROW_PUBLIC_KEY does not match the public key derived from ESCROW_PRIVATE_KEY."
    );
  }

  return keypair;
}

export function getEscrowPublicKey(): string {
  const configuredPubkey = process.env.NEXT_PUBLIC_ESCROW_PUBLIC_KEY?.trim();
  const hasPrivateKey = Boolean(process.env.ESCROW_PRIVATE_KEY?.trim());

  if (hasPrivateKey) {
    return getEscrowKeypair().publicKey.toBase58();
  }

  if (configuredPubkey) {
    // Validate base58 format before returning
    new PublicKey(configuredPubkey);
    return configuredPubkey;
  }

  throw new Error(
    "Escrow wallet is not configured. Set NEXT_PUBLIC_ESCROW_PUBLIC_KEY (and ESCROW_PRIVATE_KEY for payouts) in .env.local."
  );
}

export async function getEscrowBalances(escrowAddress?: string): Promise<{
  publicKey: string;
  sol: number;
  usdc: number;
}> {
  const publicKey = escrowAddress || getEscrowPublicKey();
  const pubkey = new PublicKey(publicKey);
  const connection = getSolanaConnection();

  const lamports = await connection.getBalance(pubkey, "confirmed");
  const sol = lamports / LAMPORTS_PER_SOL;

  let usdc = 0;
  try {
    const mintPubkey = new PublicKey(getUsdcMintAddress());
    const ata = await getAssociatedTokenAddress(mintPubkey, pubkey, true);
    const tokenAcc = await getAccount(connection, ata, "confirmed");
    usdc = fromBaseUnits(tokenAcc.amount, USDC_DECIMALS);
  } catch {
    // Escrow may not have a Devnet USDC ATA yet
    usdc = 0;
  }

  return { publicKey, sol, usdc };
}

export interface VerifyFundingParams {
  signature: string;
  expectedRecipient: string;
  expectedAmount: number;
  currency: AssetCurrency;
  usdcMint?: string;
}

export interface VerifyFundingResult {
  verified: boolean;
  actualAmount: number;
  currency: AssetCurrency;
  slot: number | null;
  blockTime: number | null;
  explorerUrl: string;
  error?: string;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isValidTransactionSignature(signature: string): boolean {
  try {
    const decoded = bs58.decode(signature);
    return decoded.length === 64;
  } catch {
    return false;
  }
}

/**
 * Verifies on Solana Devnet that `signature` succeeded and transferred at least
 * `expectedAmount` of `currency` to `expectedRecipient`.
 */
export async function verifyFundingTransaction({
  signature,
  expectedRecipient,
  expectedAmount,
  currency,
  usdcMint = getUsdcMintAddress(),
}: VerifyFundingParams): Promise<VerifyFundingResult> {
  const cleanSig = signature.trim();
  const explorerUrl = getExplorerTxUrl(cleanSig);

  if (!isValidTransactionSignature(cleanSig)) {
    return {
      verified: false,
      actualAmount: 0,
      currency,
      slot: null,
      blockTime: null,
      explorerUrl,
      error: "Invalid Solana transaction signature format.",
    };
  }

  const recipientPubkey = new PublicKey(expectedRecipient.trim()).toBase58();
  const connection = getSolanaConnection();

  // Retry briefly because Devnet RPC nodes sometimes lag a few seconds after broadcast
  let tx = null;
  for (let attempt = 0; attempt < 5; attempt++) {
    tx = await connection.getParsedTransaction(cleanSig, {
      commitment: "confirmed",
      maxSupportedTransactionVersion: 0,
    });
    if (tx) break;
    if (attempt < 4) {
      await sleep(1500);
    }
  }

  if (!tx) {
    return {
      verified: false,
      actualAmount: 0,
      currency,
      slot: null,
      blockTime: null,
      explorerUrl,
      error:
        "Transaction was not found on Solana Devnet. Wait a few seconds for confirmation and retry.",
    };
  }

  if (tx.meta?.err) {
    return {
      verified: false,
      actualAmount: 0,
      currency,
      slot: tx.slot,
      blockTime: tx.blockTime ?? null,
      explorerUrl,
      error: `On-chain transaction failed: ${JSON.stringify(tx.meta.err)}`,
    };
  }

  if (currency === "SOL") {
    const accountIndex = tx.transaction.message.accountKeys.findIndex(
      (key) => key.pubkey.toBase58() === recipientPubkey
    );

    if (accountIndex === -1 || !tx.meta) {
      return {
        verified: false,
        actualAmount: 0,
        currency,
        slot: tx.slot,
        blockTime: tx.blockTime ?? null,
        explorerUrl,
        error: `Escrow address ${recipientPubkey} was not involved in this transaction.`,
      };
    }

    const preLamports = BigInt(tx.meta.preBalances[accountIndex] ?? 0);
    const postLamports = BigInt(tx.meta.postBalances[accountIndex] ?? 0);
    const deltaLamports = postLamports - preLamports;
    const expectedLamports = toBaseUnits(expectedAmount, SOL_DECIMALS);
    const actualSol =
      deltaLamports > 0n ? fromBaseUnits(deltaLamports, SOL_DECIMALS) : 0;

    if (deltaLamports < expectedLamports) {
      return {
        verified: false,
        actualAmount: actualSol,
        currency,
        slot: tx.slot,
        blockTime: tx.blockTime ?? null,
        explorerUrl,
        error: `Escrow received ${actualSol} SOL, which is less than the required ${expectedAmount} SOL.`,
      };
    }

    return {
      verified: true,
      actualAmount: actualSol,
      currency,
      slot: tx.slot,
      blockTime: tx.blockTime ?? null,
      explorerUrl,
    };
  }

  // SPL USDC verification using pre/post token balances
  const balanceChanges = new Map<number, { pre: bigint; post: bigint }>();

  for (const pre of tx.meta?.preTokenBalances ?? []) {
    if (pre.mint === usdcMint && pre.owner === recipientPubkey) {
      const prev = balanceChanges.get(pre.accountIndex) ?? {
        pre: 0n,
        post: 0n,
      };
      prev.pre = BigInt(pre.uiTokenAmount.amount);
      balanceChanges.set(pre.accountIndex, prev);
    }
  }

  for (const post of tx.meta?.postTokenBalances ?? []) {
    if (post.mint === usdcMint && post.owner === recipientPubkey) {
      const prev = balanceChanges.get(post.accountIndex) ?? {
        pre: 0n,
        post: 0n,
      };
      prev.post = BigInt(post.uiTokenAmount.amount);
      balanceChanges.set(post.accountIndex, prev);
    }
  }

  let totalDeltaRaw = 0n;
  for (const { pre, post } of balanceChanges.values()) {
    totalDeltaRaw += post - pre;
  }

  const expectedRaw = toBaseUnits(expectedAmount, USDC_DECIMALS);
  const actualUsdc =
    totalDeltaRaw > 0n ? fromBaseUnits(totalDeltaRaw, USDC_DECIMALS) : 0;

  if (totalDeltaRaw < expectedRaw) {
    return {
      verified: false,
      actualAmount: actualUsdc,
      currency,
      slot: tx.slot,
      blockTime: tx.blockTime ?? null,
      explorerUrl,
      error: `Escrow received ${actualUsdc} USDC (mint ${usdcMint}), expected at least ${expectedAmount} USDC.`,
    };
  }

  return {
    verified: true,
    actualAmount: actualUsdc,
    currency,
    slot: tx.slot,
    blockTime: tx.blockTime ?? null,
    explorerUrl,
  };
}

export interface ReleaseEscrowParams {
  recipientAddress: string;
  amount: number;
  currency: AssetCurrency;
  usdcMint?: string;
}

export interface ReleaseEscrowResult {
  signature: string;
  explorerUrl: string;
}

/**
 * Signs and broadcasts a Solana Devnet transfer from the configured escrow
 * wallet (`ESCROW_PRIVATE_KEY`) to `recipientAddress`.
 */
export async function releaseEscrowFunds({
  recipientAddress,
  amount,
  currency,
  usdcMint = getUsdcMintAddress(),
}: ReleaseEscrowParams): Promise<ReleaseEscrowResult> {
  const recipientPubkey = new PublicKey(recipientAddress.trim());
  const escrowKeypair = getEscrowKeypair();
  const connection = getSolanaConnection();
  const tx = new Transaction();

  const escrowSolLamports = BigInt(
    await connection.getBalance(escrowKeypair.publicKey, "confirmed")
  );

  if (currency === "SOL") {
    const transferLamports = toBaseUnits(amount, SOL_DECIMALS);
    if (
      transferLamports <= 0n ||
      transferLamports > BigInt(Number.MAX_SAFE_INTEGER)
    ) {
      throw new Error("Invalid SOL payout amount.");
    }

    const feeBufferLamports = 10_000n;
    if (escrowSolLamports < transferLamports + feeBufferLamports) {
      throw new Error(
        `Insufficient SOL in escrow wallet (${fromBaseUnits(
          escrowSolLamports,
          SOL_DECIMALS
        ).toFixed(4)} SOL available, need ${amount} SOL plus fees).`
      );
    }

    tx.add(
      SystemProgram.transfer({
        fromPubkey: escrowKeypair.publicKey,
        toPubkey: recipientPubkey,
        lamports: Number(transferLamports),
      })
    );
  } else {
    const mintPubkey = new PublicKey(usdcMint);
    const rawAmount = toBaseUnits(amount, USDC_DECIMALS);
    if (rawAmount <= 0n) {
      throw new Error("Invalid USDC payout amount.");
    }

    const sourceAta = await getAssociatedTokenAddress(
      mintPubkey,
      escrowKeypair.publicKey,
      true
    );

    let sourceBalanceRaw = 0n;
    try {
      const sourceAccount = await getAccount(connection, sourceAta, "confirmed");
      sourceBalanceRaw = sourceAccount.amount;
    } catch {
      throw new Error(
        "Escrow wallet does not hold a Devnet USDC token account yet."
      );
    }

    if (sourceBalanceRaw < rawAmount) {
      throw new Error(
        `Insufficient USDC in escrow wallet (${fromBaseUnits(
          sourceBalanceRaw,
          USDC_DECIMALS
        ).toFixed(2)} USDC available, need ${amount.toFixed(2)} USDC).`
      );
    }

    const destinationAta = await getAssociatedTokenAddress(
      mintPubkey,
      recipientPubkey,
      true
    );
    const destinationAtaInfo = await connection.getAccountInfo(
      destinationAta,
      "confirmed"
    );

    const requiredSolForFees = destinationAtaInfo ? 15_000n : 2_200_000n;
    if (escrowSolLamports < requiredSolForFees) {
      throw new Error(
        "Escrow wallet needs a small amount of Devnet SOL to pay transaction/ATA fees for USDC release."
      );
    }

    if (!destinationAtaInfo) {
      tx.add(
        createAssociatedTokenAccountIdempotentInstruction(
          escrowKeypair.publicKey,
          destinationAta,
          recipientPubkey,
          mintPubkey
        )
      );
    }

    tx.add(
      createTransferInstruction(
        sourceAta,
        destinationAta,
        escrowKeypair.publicKey,
        rawAmount
      )
    );
  }

  const signature = await sendAndConfirmTransaction(
    connection,
    tx,
    [escrowKeypair],
    { commitment: "confirmed" }
  );

  return {
    signature,
    explorerUrl: getExplorerTxUrl(signature),
  };
}
