import { CheckCircle2, Lock, ShieldCheck, AlertTriangle, Clock } from "lucide-react";

export type AvailabilityStatus = "available" | "escrow" | "rented" | "overdue" | "pending";

const VARIANTS: Record<AvailabilityStatus, { label: string; className: string; dot: string; icon: React.ElementType }> = {
  available: {
    label: "Available",
    className: "bg-secondary text-secondary-foreground border-primary/25",
    dot: "bg-primary",
    icon: CheckCircle2,
  },
  escrow: {
    label: "Booked",
    className: "bg-accent text-accent-foreground border-primary/30",
    dot: "bg-primary",
    icon: ShieldCheck,
  },
  rented: {
    label: "Rented",
    className: "bg-warning/15 text-warning-foreground border-warning/40",
    dot: "bg-warning",
    icon: Lock,
  },
  overdue: {
    label: "Overdue",
    className: "bg-destructive/10 text-destructive-text border-destructive/30",
    dot: "bg-destructive",
    icon: AlertTriangle,
  },
  pending: {
    label: "Pending",
    className: "bg-muted text-muted-foreground border-border",
    dot: "bg-muted-foreground",
    icon: Clock,
  },
};

interface Props {
  status: AvailabilityStatus;
  label?: string;
  /** Live dot pulses — use on cards to signal real-time state */
  live?: boolean;
  className?: string;
}

export default function StatusBadge({ status, label, live = false, className = "" }: Props) {
  const v = VARIANTS[status];
  const Icon = v.icon;

  return (
    <span className={`chip ${v.className} ${className}`}>
      {live ? (
        <span className="relative flex h-1.5 w-1.5" aria-hidden>
          <span className={`absolute inline-flex h-full w-full animate-ping rounded-full opacity-60 ${v.dot}`} />
          <span className={`relative inline-flex h-1.5 w-1.5 rounded-full ${v.dot}`} />
        </span>
      ) : (
        <Icon className="h-3 w-3" aria-hidden />
      )}
      {label ?? v.label}
    </span>
  );
}
