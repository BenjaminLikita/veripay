"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { useWallet } from "@solana/wallet-adapter-react";
import {
  PlusIcon,
  SparkleIcon,
  TrashIcon,
  WalletIcon,
  WarningCircleIcon,
} from "@phosphor-icons/react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { isValidSolanaAddress } from "@/lib/solana-shared";
import type {
  AssetCurrency,
  Contract,
  DeliverableType,
} from "@/types/contract";

interface CreateContractFormProps {
  initialContract?: Contract;
  onSuccess?: (contract: Contract) => void;
  onCancel?: () => void;
}

const SAMPLE_MILESTONE = {
  title: "Next.js Solana Pay Checkout SDK",
  description:
    "Deliver a public GitHub repository implementing a merchant checkout page with Devnet transaction creation, environment documentation, and installation guide.",
  deliverableType: "GITHUB_REPO" as DeliverableType,
  currency: "SOL" as AssetCurrency,
  amount: "0.05",
  criteria: [
    "Public README documents installation steps and required environment variables",
    "Repository exposes a working checkout or payment route in the codebase",
    "Includes TypeScript types or schema validation for payment payloads",
  ],
};

export function CreateContractForm({
  initialContract,
  onSuccess,
  onCancel,
}: CreateContractFormProps) {
  const router = useRouter();
  const { publicKey } = useWallet();
  const connectedAddress = publicKey?.toBase58() ?? "";
  const isEditing = Boolean(initialContract);

  const [title, setTitle] = useState(initialContract?.title ?? "");
  const [description, setDescription] = useState(
    initialContract?.description ?? ""
  );
  const [currency, setCurrency] = useState<AssetCurrency>(
    initialContract?.currency ?? "SOL"
  );
  const [amount, setAmount] = useState(
    initialContract ? String(initialContract.amount_usdc) : "0.05"
  );
  const [deliverableType, setDeliverableType] = useState<DeliverableType>(
    initialContract?.deliverable_type ?? "GITHUB_REPO"
  );
  const [clientWalletInput, setClientWalletInput] = useState<string | null>(
    initialContract?.client_wallet ?? null
  );
  const clientWallet = clientWalletInput ?? connectedAddress;
  const [freelancerWallet, setFreelancerWallet] = useState(
    initialContract?.freelancer_wallet ?? ""
  );
  const [criteria, setCriteria] = useState<string[]>(
    initialContract && initialContract.acceptance_criteria.length >= 2
      ? initialContract.acceptance_criteria
      : ["", ""]
  );

  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  function addCriterion() {
    if (criteria.length >= 6) return;
    setCriteria((prev) => [...prev, ""]);
  }

  function removeCriterion(index: number) {
    if (criteria.length <= 2) return;
    setCriteria((prev) => prev.filter((_, idx) => idx !== index));
  }

  function updateCriterion(index: number, value: string) {
    setCriteria((prev) =>
      prev.map((item, idx) => (idx === index ? value : item))
    );
  }

  function loadSample() {
    setTitle(SAMPLE_MILESTONE.title);
    setDescription(SAMPLE_MILESTONE.description);
    setDeliverableType(SAMPLE_MILESTONE.deliverableType);
    setCurrency(SAMPLE_MILESTONE.currency);
    setAmount(SAMPLE_MILESTONE.amount);
    setCriteria(SAMPLE_MILESTONE.criteria);
    if (connectedAddress) {
      setClientWalletInput((prev) => prev || connectedAddress);
      setFreelancerWallet((prev) => prev || connectedAddress);
    }
    setErrorMessage(null);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    const cleanedCriteria = criteria.map((c) => c.trim()).filter(Boolean);
    if (title.trim().length < 3) {
      setErrorMessage("Project title must be at least 3 characters.");
      return;
    }
    if (description.trim().length < 10) {
      setErrorMessage("Project description must be at least 10 characters.");
      return;
    }
    if (cleanedCriteria.length < 2) {
      setErrorMessage("Enter at least 2 concrete acceptance criteria.");
      return;
    }
    const parsedAmount = Number(amount);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setErrorMessage("Escrow amount must be greater than zero.");
      return;
    }
    if (!isValidSolanaAddress(clientWallet)) {
      setErrorMessage("Client wallet must be a valid Solana Devnet address.");
      return;
    }
    if (!isValidSolanaAddress(freelancerWallet)) {
      setErrorMessage(
        "Freelancer wallet must be a valid Solana Devnet address."
      );
      return;
    }

    setSubmitting(true);
    try {
      const endpoint = initialContract
        ? `/api/contracts/${initialContract.id}`
        : "/api/contracts";
      const response = await fetch(endpoint, {
        method: initialContract ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          description: description.trim(),
          acceptance_criteria: cleanedCriteria,
          amount_usdc: parsedAmount,
          currency,
          deliverable_type: deliverableType,
          client_wallet: clientWallet.trim(),
          freelancer_wallet: freelancerWallet.trim(),
        }),
      });

      const payload = (await response.json()) as {
        contract?: Contract;
        error?: string;
      };

      if (!response.ok || !payload.contract) {
        throw new Error(
          payload.error ||
            (initialContract
              ? "Unable to update draft contract."
              : "Unable to create escrow contract.")
        );
      }

      if (onSuccess) {
        onSuccess(payload.contract);
      }
      if (!initialContract) {
        router.push(`/contracts/${payload.contract.id}`);
      }
      router.refresh();
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : initialContract
            ? "Unexpected error updating contract."
            : "Unexpected error creating contract."
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      {!isEditing && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-background px-3.5 py-2.5">
          <p className="text-xs text-muted-foreground">
            Need a quick demo setup? Populate sample milestone criteria.
          </p>
          <Button type="button" variant="outline" size="sm" onClick={loadSample}>
            <SparkleIcon size={13} className="text-primary" />
            Load sample
          </Button>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-2 sm:col-span-2">
          <Label htmlFor="contract-title">Project Title</Label>
          <Input
            id="contract-title"
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Solana Checkout API & Landing Page"
            className="h-10 rounded-md bg-background px-3"
          />
        </div>

        <div className="flex flex-col gap-2 sm:col-span-2">
          <Label htmlFor="contract-description">Milestone Scope</Label>
          <Textarea
            id="contract-description"
            required
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Summarize what the freelancer must ship and how the AI auditor should evaluate the deliverable."
            className="rounded-md bg-background px-3 py-2"
          />
        </div>

        <div className="flex flex-col gap-2">
          <Label htmlFor="contract-currency">Escrow Asset (Devnet)</Label>
          <Select
            value={currency}
            onValueChange={(val) => {
              if (val === "SOL" || val === "USDC") setCurrency(val);
            }}
          >
            <SelectTrigger
              id="contract-currency"
              className="h-10 w-full rounded-md bg-background px-3"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="SOL">
                Devnet SOL (Recommended for demo)
              </SelectItem>
              <SelectItem value="USDC">Devnet USDC (SPL Token)</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="flex flex-col gap-2">
          <Label htmlFor="contract-amount">Escrow Amount ({currency})</Label>
          <Input
            id="contract-amount"
            type="number"
            step="any"
            min="0.0001"
            required
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className="h-10 rounded-md bg-background px-3 font-mono tabular-nums"
          />
        </div>

        <div className="flex flex-col gap-2 sm:col-span-2">
          <span className="text-sm font-medium text-foreground">
            Deliverable Type
          </span>
          <div className="grid grid-cols-2 gap-2.5">
            {(
              [
                { value: "GITHUB_REPO", label: "Public GitHub Repo" },
                { value: "LIVE_WEBSITE", label: "Live Website URL" },
              ] as const
            ).map((option) => (
              <Button
                key={option.value}
                type="button"
                variant="outline"
                size="lg"
                onClick={() => setDeliverableType(option.value)}
                className={`h-10 rounded-md ${
                  deliverableType === option.value
                    ? "border-primary bg-primary/12 text-primary"
                    : "text-muted-foreground"
                }`}
              >
                {option.label}
              </Button>
            ))}
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <Label htmlFor="client-wallet">Client Wallet</Label>
            {connectedAddress && (
              <button
                type="button"
                onClick={() => setClientWalletInput(connectedAddress)}
                className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
              >
                <WalletIcon size={13} />
                Use connected
              </button>
            )}
          </div>
          <Input
            id="client-wallet"
            type="text"
            required
            value={clientWallet}
            onChange={(e) => setClientWalletInput(e.target.value)}
            placeholder="Client Solana Devnet public key"
            className="h-10 rounded-md bg-background px-3 font-mono text-xs"
          />
        </div>

        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <Label htmlFor="freelancer-wallet">Freelancer Wallet</Label>
            {connectedAddress && (
              <button
                type="button"
                onClick={() => setFreelancerWallet(connectedAddress)}
                className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
              >
                <WalletIcon size={13} />
                Use mine (demo)
              </button>
            )}
          </div>
          <Input
            id="freelancer-wallet"
            type="text"
            required
            value={freelancerWallet}
            onChange={(e) => setFreelancerWallet(e.target.value)}
            placeholder="Freelancer Solana Devnet public key"
            className="h-10 rounded-md bg-background px-3 font-mono text-xs"
          />
        </div>
      </div>

      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="text-sm font-medium text-foreground">
            Acceptance Criteria (2 to 6)
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={addCriterion}
            disabled={criteria.length >= 6}
          >
            <PlusIcon size={13} />
            Add criterion
          </Button>
        </div>

        <div className="space-y-2">
          {criteria.map((value, idx) => (
            <div key={idx} className="flex items-center gap-2">
              <span className="w-5 shrink-0 font-mono text-xs tabular-nums text-[#636873]">
                {idx + 1}.
              </span>
              <Input
                type="text"
                required
                value={value}
                onChange={(e) => updateCriterion(idx, e.target.value)}
                placeholder={`Verifiable requirement #${idx + 1}`}
                aria-label={`Acceptance criterion ${idx + 1}`}
                className="h-10 rounded-md bg-background px-3"
              />
              {criteria.length > 2 && (
                <Button
                  type="button"
                  variant="outline"
                  size="icon-lg"
                  className="h-10 w-10 shrink-0 rounded-md text-muted-foreground hover:border-destructive/60 hover:text-[#E59898]"
                  onClick={() => removeCriterion(idx)}
                  aria-label={`Remove criterion ${idx + 1}`}
                >
                  <TrashIcon size={15} />
                </Button>
              )}
            </div>
          ))}
        </div>
        <p className="text-xs text-[#636873]">
          Write objective checks that can be verified directly in public page or
          repository text.
        </p>
      </div>

      {errorMessage && (
        <Alert
          variant="destructive"
          className="border-destructive/40 bg-destructive/10 text-[#E59898]"
        >
          <WarningCircleIcon />
          <AlertDescription className="text-[#E59898]">
            {errorMessage}
          </AlertDescription>
        </Alert>
      )}

      <div className="flex flex-wrap items-center justify-end gap-3 border-t border-border pt-4">
        {onCancel && (
          <Button
            type="button"
            variant="outline"
            size="lg"
            className="h-10 rounded-md px-4"
            onClick={onCancel}
          >
            Cancel
          </Button>
        )}
        <Button
          type="submit"
          size="lg"
          disabled={submitting}
          className="h-10 rounded-md px-5 font-semibold"
        >
          {submitting
            ? isEditing
              ? "Saving Changes..."
              : "Creating Escrow..."
            : isEditing
              ? "Save Changes"
              : "Create Escrow"}
        </Button>
      </div>
    </form>
  );
}
