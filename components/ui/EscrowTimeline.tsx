import { Handshake, ShieldCheck, PackageCheck, BadgeIndianRupee, Check } from "lucide-react";

const STEPS = [
  { key: "handover", label: "Handover", hint: "OTP + photo proof", icon: Handshake },
  { key: "escrow", label: "Deposit Held", hint: "Until return", icon: ShieldCheck },
  { key: "returned", label: "Returned", hint: "Return proof", icon: PackageCheck },
  { key: "released", label: "Funds Released", hint: "Deposit refunded", icon: BadgeIndianRupee },
] as const;

export interface RentalLike {
  status?: string | null;
  before_image?: string | null;
  after_image?: string | null;
}

/**
 * Number of completed steps, derived from the rental row:
 *   paid (active)      → 0, handover pending
 *   before_image set   → 1, handed over; deposit currently held in escrow
 *   after_image set    → 3, item returned; release pending
 *   status completed   → 4, deposit released
 */
export function getEscrowStage(r: RentalLike): number {
  if (r.status === "completed") return 4;
  if (r.after_image) return 3;
  if (r.before_image) return 1;
  return 0;
}

interface Props {
  /** Completed steps (0–4). The step at this index is shown as "current". */
  stage: number;
  compact?: boolean;
  className?: string;
}

export default function EscrowTimeline({ stage, compact = false, className = "" }: Props) {
  const progress = Math.min(stage, STEPS.length - 1) / (STEPS.length - 1);

  return (
    <div className={`surface rounded-xl shadow-none ${compact ? "px-3 py-3" : "px-4 py-5 sm:px-6"} ${className}`}>
      <ol className="relative grid grid-cols-4" aria-label="Rental progress">
        {/* Track + progress fill, running between first and last node centres */}
        <div aria-hidden className={`absolute left-[12.5%] right-[12.5%] h-1 rounded-full bg-border ${compact ? "top-[15px]" : "top-[19px]"}`}>
          <div
            className="h-full rounded-full bg-primary transition-[width] duration-700 ease-out"
            style={{ width: `${progress * 100}%` }}
          />
        </div>

        {STEPS.map((s, i) => {
          const done = i < stage;
          const current = i === stage;
          const Icon = done ? Check : s.icon;
          return (
            <li key={s.key} className="relative flex flex-col items-center text-center" aria-current={current ? "step" : undefined}>
              <span
                className={`relative z-10 flex items-center justify-center rounded-full border transition-all duration-500
                  ${compact ? "h-8 w-8" : "h-10 w-10"}
                  ${done ? "border-primary bg-primary text-primary-foreground" : ""}
                  ${current ? "border-primary bg-background text-primary ring-4 ring-primary/15" : ""}
                  ${!done && !current ? "border-border bg-muted text-muted-foreground" : ""}`}
              >
                {current && <span aria-hidden className="absolute inset-0 animate-ping rounded-full border border-primary/40" />}
                <Icon className={compact ? "h-3.5 w-3.5" : "h-4 w-4"} strokeWidth={2.5} />
              </span>
              <span className={`mt-2 font-semibold leading-tight ${compact ? "text-[10px]" : "text-xs"} ${done ? "text-primary" : current ? "text-foreground" : "text-muted-foreground"}`}>
                {s.label}
              </span>
              {!compact && <span className="mt-0.5 hidden text-[10px] text-muted-foreground sm:block">{s.hint}</span>}
              <span className="sr-only">{done ? "(completed)" : current ? "(in progress)" : "(upcoming)"}</span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
