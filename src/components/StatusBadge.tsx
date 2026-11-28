import { Badge } from "@/components/ui/badge";
import type { ContractStatus } from "@/types/contract";

const STATUS_STYLES: Record<
  ContractStatus,
  { label: string; classes: string }
> = {
  DRAFT: {
    label: "Awaiting Funding",
    classes: "border-input bg-card text-muted-foreground",
  },
  FUNDED: {
    label: "Funded",
    classes: "border-primary/35 bg-primary/10 text-primary",
  },
  VERIFYING: {
    label: "Auditing",
    classes: "border-primary/50 bg-primary/15 text-[#E5BD7A]",
  },
  APPROVED: {
    label: "Settled",
    classes: "border-[#4E9F76]/40 bg-[#4E9F76]/12 text-[#7BC49D]",
  },
  REJECTED: {
    label: "Revision Needed",
    classes: "border-destructive/40 bg-destructive/10 text-[#E59898]",
  },
};

export function StatusBadge({ status }: { status: ContractStatus }) {
  const style = STATUS_STYLES[status];

  return (
    <Badge
      variant="outline"
      className={`rounded px-2 py-0.5 font-medium ${style.classes}`}
    >
      {style.label}
    </Badge>
  );
}
