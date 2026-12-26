"use client";

import type { ReactNode } from "react";
import { ArrowUpRight, CalendarDays, Camera, CheckCircle2, KeyRound, Loader2, MapPin, Star, TrendingUp } from "lucide-react";
import EscrowTimeline, { getEscrowStage } from "@/components/ui/EscrowTimeline";
import ProofLink from "@/components/ProofLink";
import {
  autoRefundAt, canCancel, canConfirmCondition, canExtend, canMeet, canReport, canReview, formatDue, isOverdue, lateFee, moneyView, perDay, rentalTitle,
  type Rental, type Tone,
} from "@/lib/rental";
import { daysLabel, formatMeeting, longDay, rangeLabel, today } from "@/lib/dates";
import type { Rating } from "@/lib/identity";
import UserRating from "@/components/UserRating";

const TONES: Record<Tone, string> = {
  good: "border-primary/25 bg-secondary text-secondary-foreground",
  progress: "border-primary/30 bg-accent text-accent-foreground",
  warning: "border-warning/40 bg-warning/15 text-warning-foreground",
  bad: "border-destructive/30 bg-destructive/10 text-destructive-text",
  muted: "border-border bg-muted text-muted-foreground",
};

export type RentalAction =
  | "proof" | "otp" | "confirm" | "cancel" | "report" | "extend" | "approve_ext" | "decline_ext" | "pay_ext" | "condition_ok" | "condition_bad"
  | "meet" | "accept_meeting" | "review";

interface Props {
  rental: Rental;
  isOwner: boolean;
  otherParty: string;
  now: number;
  otp?: string;
  rating?: Rating;
  /** The previous renter still has the item although their time is over */
  itemLate: boolean;
  /** This person already wrote their review */
  reviewed: boolean;
  busy: boolean;
  onAction: (action: RentalAction, rental: Rental) => void;
}

function Notice({ tone, children }: { tone: Tone; children: ReactNode }) {
  return <p className={`mt-3 rounded-lg border px-3 py-2 text-xs leading-relaxed ${TONES[tone]}`}>{children}</p>;
}

export default function RentalCard({ rental: r, isOwner, otherParty, now, otp, rating, itemLate, reviewed, busy, onAction }: Props) {
  const money = moneyView(r, isOwner, now);
  const active = r.status === "active";
  const disputed = r.dispute_status === "open";
  const fee = lateFee(r, now);
  const extCost = perDay(r) * (r.ext_days || 0);
  const refundAt = autoRefundAt(r);
  const waiting = active && !r.before_image && !r.after_image;
  const early = !!r.start_date && r.start_date > today(now);
  const meeting = canMeet(r) && r.meet_at && r.meet_status ? { when: formatMeeting(r.meet_at), past: Date.parse(r.meet_at) <= now } : null;
  const suggestedToMe = !!meeting && !meeting.past && r.meet_status === "proposed" && r.meet_by !== (isOwner ? r.owner_id : r.renter_id);

  const button = (action: RentalAction, label: ReactNode, style = "btn-outline") => (
    <button key={action} type="button" onClick={() => onAction(action, r)} disabled={busy} className={`${style} px-3 py-2 text-xs`}>
      {label}
    </button>
  );

  return (
    <article className="surface p-4 transition-colors hover:border-primary/30 sm:p-5">
      <div className="flex items-start justify-between gap-4">
        <div className="flex min-w-0 items-center gap-3.5">
          <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border ${isOwner ? "border-primary/30 bg-secondary" : "border-destructive/30 bg-destructive/10"}`}>
            {isOwner ? <TrendingUp className="h-5 w-5 text-primary" aria-hidden /> : <ArrowUpRight className="h-5 w-5 text-destructive-text" aria-hidden />}
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-foreground">{isOwner ? `Rented to ${otherParty}` : `Borrowed from ${otherParty}`}</p>
            <p className="mt-0.5 truncate text-xs text-muted-foreground">
              {rentalTitle(r)} · {r.start_date && r.end_date ? `${rangeLabel(r.start_date, r.end_date)} · ` : ""}{daysLabel(r.rental_days)}
            </p>
          </div>
        </div>
        <div className="flex shrink-0 flex-col items-end text-right">
          {money.amount === null ? (
            <p className="text-sm font-semibold text-muted-foreground">{money.note}</p>
          ) : (
            <p className={`text-lg font-bold tabular-nums ${money.amount >= 0 ? "text-primary" : "text-destructive-text"}`}>
              {money.amount >= 0 ? "+" : "−"}₹{Math.abs(money.amount).toLocaleString()}
            </p>
          )}
          <span className={`chip mt-1 ${TONES[money.tone]}`}>{money.label}</span>
        </div>
      </div>

      {(active || r.status === "completed") && !disputed && <EscrowTimeline stage={getEscrowStage(r)} compact className="mt-4" />}

      {/* The owner sees who they are about to hand the item to, and the other way round */}
      {(waiting || r.status === "pending" || r.status === "pending_payment") && rating && (
        <div className="mt-3">
          <UserRating userId={isOwner ? r.renter_id : r.owner_id} rating={rating} role={isOwner ? "renter" : "owner"} />
        </div>
      )}

      {meeting && !disputed && (
        <p className="mt-3 flex items-start gap-2 rounded-lg border border-primary/25 bg-secondary px-3 py-2 text-xs leading-relaxed text-secondary-foreground">
          <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" aria-hidden />
          <span>
            <strong>{meeting.past ? "Meeting was" : r.meet_status === "agreed" ? "Meet" : suggestedToMe ? "They suggest" : "You suggested"} {meeting.when}</strong>, {r.meet_place}
            {!meeting.past && r.meet_status === "proposed" && !suggestedToMe && ". Waiting for their answer."}
          </span>
        </p>
      )}
      {waiting && !disputed && !meeting && r.start_date && r.end_date && (
        <Notice tone="muted">
          {early ? `Starts ${longDay(r.start_date)}.` : `Hand over by ${longDay(r.end_date)}, or the booking is cancelled with a full refund.`} Set a time and place to meet.
        </Notice>
      )}
      {waiting && !disputed && itemLate && (
        <Notice tone="warning">
          The previous renter hasn&apos;t returned this item yet. {isOwner ? "You can hand it over once it's back." : "You can wait, or cancel now for a full refund."}
        </Notice>
      )}

      {disputed && <Notice tone="warning">An admin is reviewing this. The deposit is on hold until they decide. Reported problem: “{r.dispute_reason}”</Notice>}
      {r.dispute_status === "resolved" && (
        <Notice tone="muted">
          Settled by an admin: ₹{(r.deposit_to_owner || 0).toLocaleString()} of the deposit went to the owner. {r.dispute_note}
        </Notice>
      )}
      {active && !disputed && isOverdue(r, now) && r.expected_return_at && (
        <Notice tone="bad">
          Due back {formatDue(r.expected_return_at)}. {fee ? `Late fee so far: ₹${fee.toLocaleString()}, taken from the deposit.` : r.handed_over_at ? "A late fee starts 3 hours after that time." : ""}
        </Notice>
      )}
      {active && !disputed && refundAt && (
        <Notice tone="progress">
          {isOwner
            ? `Check the item and confirm, or report a problem. The deposit is refunded automatically on ${formatDue(refundAt)}.`
            : `The owner is checking the item. Your deposit comes back when they confirm, or automatically on ${formatDue(refundAt)}.`}
          {fee > 0 && ` A late fee of ₹${fee.toLocaleString()} will be deducted.`}
        </Notice>
      )}
      {active && r.ext_status && (
        <Notice tone="progress">
          {r.ext_status === "requested"
            ? isOwner
              ? `The renter wants ${r.ext_days} more day(s). You would earn ₹${extCost.toLocaleString()}.`
              : `You asked for ${r.ext_days} more day(s). Waiting for the owner.`
            : isOwner
              ? `You approved ${r.ext_days} more day(s). Waiting for the renter to pay.`
              : `${r.ext_days} more day(s) approved. Pay ₹${extCost.toLocaleString()} before the return time.`}
        </Notice>
      )}
      {!isOwner && canConfirmCondition(r, now) && <Notice tone="warning">Is the item in the condition you expected? Record any damage now, so you aren&apos;t blamed for it later.</Notice>}
      {r.condition_ok === false && <Notice tone="muted">Renter noted at handover: “{r.condition_note}”</Notice>}
      {!!r.late_fee && r.status === "completed" && <Notice tone="muted">Includes a late fee of ₹{r.late_fee.toLocaleString()}.</Notice>}

      <div className="mt-3 flex flex-wrap items-center gap-2 empty:hidden">
        {r.before_image && <ProofLink rentalId={r.id} type="before" />}
        {r.after_image && <ProofLink rentalId={r.id} type="after" />}
        {active && !disputed && (
          <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
            {canMeet(r) && button("meet", <><CalendarDays className="h-3.5 w-3.5" aria-hidden /> {meeting ? "Suggest another time" : "Set a meeting"}</>)}
            {suggestedToMe && button("accept_meeting", "Accept meeting", "btn-primary")}
            {canReport(r, isOwner, now) && button("report", "Report a problem")}
            {canCancel(r, isOwner) && button("cancel", "Cancel booking")}
            {!isOwner && canExtend(r, now) && !r.ext_status && button("extend", "Ask for extra days")}
            {isOwner && r.ext_status === "requested" && [button("decline_ext", "Decline"), button("approve_ext", "Approve extra days", "btn-primary")]}
            {!isOwner && r.ext_status === "approved" && button("pay_ext", `Pay ₹${extCost.toLocaleString()}`, "btn-primary")}
            {!isOwner && canConfirmCondition(r, now) && [button("condition_bad", "Note a problem"), button("condition_ok", "Looks good", "btn-primary")]}
            {!isOwner && !r.before_image && !r.otp_verified_at && button("otp", <><KeyRound className="h-3.5 w-3.5" aria-hidden /> {otp ? `OTP: ${otp}` : "Show my OTP"}</>)}
            {!isOwner && r.before_image && !r.after_image && button("proof", <><Camera className="h-3.5 w-3.5" aria-hidden /> Return photo</>, "btn-primary")}
            {isOwner && !r.before_image && !early && button("proof", r.otp_verified_at ? <><Camera className="h-3.5 w-3.5" aria-hidden /> Handover photo</> : <><KeyRound className="h-3.5 w-3.5" aria-hidden /> Verify OTP &amp; hand over</>, "btn-primary")}
            {isOwner && r.before_image &&
              button("confirm", <>{busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> : <CheckCircle2 className="h-3.5 w-3.5" aria-hidden />} Confirm return</>, r.after_image ? "btn-primary" : "btn-outline")}
          </div>
        )}
        {canReview(r, now) &&
          (reviewed ? (
            <span className="ml-auto text-xs text-muted-foreground">You reviewed this rental</span>
          ) : (
            <div className="ml-auto">{button("review", <><Star className="h-3.5 w-3.5" aria-hidden /> Rate {isOwner ? "the renter" : "the owner"}</>, "btn-primary")}</div>
          ))}
      </div>
    </article>
  );
}
