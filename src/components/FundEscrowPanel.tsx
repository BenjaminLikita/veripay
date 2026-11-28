"use client";

import { useState, type FormEvent } from "react";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { PublicKey } from "@solana/web3.js";
import {
  ArrowSquareOutIcon,
  CheckIcon,
  CopyIcon,
  LockKeyIcon,
  WarningCircleIcon,
} from "@phosphor-icons/react";
import { WalletConnectButton } from "@/components/WalletProvider";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  buildClientFundingTransaction,
  formatAssetAmount,
  getExplorerAddressUrl,
  getRequiredFundingBalanceHint,
  truncateAddress,
} from "@/lib/solana-shared";
import type { Contract } from "@/types/contract";

interface FundEscrowPanelProps {
  contract: Contract;
  onFunded: (updated: Contract) => void;
}

export function FundEscrowPanel({ contract, onFunded }: FundEscrowPanelProps) {
  const { connection } = useConnection();
  const { publicKey, sendTransaction, connected } = useWallet();

  const [manualOpen, setManualOpen] = useState(false);
  const [manualTxHash, setManualTxHash] = useState("");
  const [copied, setCopied] = useState(false);
  const [stageMessage, setStageMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function copyEscrowAddress() {
    await navigator.clipboard.writeText(contract.escrow_public_key);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  async function submitFundingHash(txHash: string) {
    setStageMessage("Verifying on-chain balance delta on Solana Devnet...");
    const response = await fetch(`/api/contracts/${contract.id}/fund`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ txHash: txHash.trim() }),
    });

    const payload = (await response.json()) as {
      contract?: Contract;
      error?: string;
    };

    if (!response.ok || !payload.contract) {
      throw new Error(payload.error || "On-chain funding verification failed.");
    }

    onFunded(payload.contract);
  }

  async function handleWalletFund() {
    if (!publicKey || !connected) {
      setErrorMessage("Connect a Solana Devnet wallet first.");
      return;
    }

    setSubmitting(true);
    setErrorMessage(null);
    try {
      setStageMessage("Preparing Devnet transfer instruction...");
      const recipient = new PublicKey(contract.escrow_public_key);
      const transaction = await buildClientFundingTransaction({
        connection,
        payer: publicKey,
        recipient,
        amount: contract.amount_usdc,
        currency: contract.currency,
      });

      setStageMessage("Awaiting signature in your wallet...");
      console.log({ transaction, connection });
      const signature = await sendTransaction(transaction, connection);
      console.log({ signature });

      setStageMessage("Confirming transaction on Solana Devnet...");
      const latest = await connection.getLatestBlockhash("confirmed");
      await connection.confirmTransaction(
        {
          signature,
          blockhash: latest.blockhash,
          lastValidBlockHeight: latest.lastValidBlockHeight,
        },
        "confirmed",
      );

      await submitFundingHash(signature);
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Failed to fund escrow from wallet.",
      );
    } finally {
      setSubmitting(false);
      setStageMessage(null);
    }
  }

  async function handleManualVerify(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!manualTxHash.trim()) {
      setErrorMessage("Paste a Solana Devnet transaction signature.");
      return;
    }

    setSubmitting(true);
    setErrorMessage(null);
    try {
      await submitFundingHash(manualTxHash);
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Unable to verify transaction signature.",
      );
    } finally {
      setSubmitting(false);
      setStageMessage(null);
    }
  }

  return (
    <Card className="gap-4 p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-foreground">
            Fund Escrow Vault
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
            Deposit{" "}
            <span className="font-mono font-semibold text-foreground">
              {formatAssetAmount(contract.amount_usdc, contract.currency)}
            </span>{" "}
            to lock this milestone before the freelancer submits deliverables.
          </p>
        </div>
        <Badge
          variant="outline"
          className="rounded border-input bg-background px-2.5 py-1 text-xs font-medium text-primary"
        >
          <LockKeyIcon size={13} />
          Deposit Required
        </Badge>
      </div>

      <div className="rounded border border-border bg-background p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-[11px] text-[#636873]">
              Escrow Destination Address
            </p>
            <p className="mt-0.5 font-mono text-xs text-foreground sm:text-sm">
              {truncateAddress(contract.escrow_public_key, 8)}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={copyEscrowAddress}
            >
              {copied ? <CheckIcon size={13} /> : <CopyIcon size={13} />}
              {copied ? "Copied" : "Copy"}
            </Button>
            <a
              href={getExplorerAddressUrl(contract.escrow_public_key)}
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-7 items-center gap-1 rounded border border-input bg-card px-2.5 text-xs font-medium text-muted-foreground hover:text-foreground"
            >
              Explorer
              <ArrowSquareOutIcon size={13} />
            </a>
          </div>
        </div>
        <p className="mt-2 text-xs text-[#636873]">
          Required balance:{" "}
          {getRequiredFundingBalanceHint(
            contract.amount_usdc,
            contract.currency,
          )}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        {connected ? (
          <Button
            type="button"
            size="lg"
            onClick={handleWalletFund}
            disabled={submitting}
            className="h-10 rounded-md px-4 font-semibold"
          >
            {submitting
              ? "Processing Deposit..."
              : `Deposit ${formatAssetAmount(
                  contract.amount_usdc,
                  contract.currency,
                )}`}
          </Button>
        ) : (
          <WalletConnectButton />
        )}

        <Button
          type="button"
          variant="outline"
          size="lg"
          className="h-10 rounded-md px-3.5 text-xs text-muted-foreground"
          onClick={() => setManualOpen((prev) => !prev)}
        >
          {manualOpen ? "Hide manual txHash" : "Verify existing txHash"}
        </Button>
      </div>

      {stageMessage && (
        <p className="font-mono text-xs text-primary">{stageMessage}</p>
      )}

      {manualOpen && (
        <form
          onSubmit={handleManualVerify}
          className="space-y-2 border-t border-border pt-4"
        >
          <Label htmlFor="manual-tx-hash" className="text-xs">
            Solana Devnet Transaction Signature
          </Label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Input
              id="manual-tx-hash"
              type="text"
              value={manualTxHash}
              onChange={(e) => setManualTxHash(e.target.value)}
              placeholder="Paste confirmed Devnet signature..."
              className="h-10 rounded-md bg-background px-3 font-mono text-xs"
            />
            <Button
              type="submit"
              variant="outline"
              size="lg"
              disabled={submitting}
              className="h-10 shrink-0 rounded-md border-primary/60 bg-primary/12 px-4 text-xs font-semibold text-primary hover:bg-primary/20"
            >
              Verify Signature
            </Button>
          </div>
        </form>
      )}

      {errorMessage && (
        <Alert
          variant="destructive"
          className="border-destructive/40 bg-destructive/10 text-[#E59898]"
        >
          <WarningCircleIcon />
          <AlertDescription className="text-xs text-[#E59898]">
            {errorMessage}
          </AlertDescription>
        </Alert>
      )}

      <div className="flex flex-wrap items-center gap-4 border-t border-border pt-3 text-xs text-[#636873]">
        <span>Need Devnet test funds?</span>
        <a
          href="https://faucet.solana.com/"
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1 text-muted-foreground hover:text-primary"
        >
          Solana Devnet Faucet
          <ArrowSquareOutIcon size={12} />
        </a>
        {contract.currency === "USDC" && (
          <a
            href="https://faucet.circle.com/"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-muted-foreground hover:text-primary"
          >
            Circle Devnet USDC Faucet
            <ArrowSquareOutIcon size={12} />
          </a>
        )}
      </div>
    </Card>
  );
}
