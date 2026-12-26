// What a rental row means for the person looking at it. Display only: the SQL functions decide.
import { REVIEW_WINDOW_DAYS, DISPUTE_WINDOW_HOURS, LATE_FEE_MAX_DAYS, LATE_GRACE_HOURS, NOT_RETURNED_AFTER_DAYS } from "./config";

export const HOUR = 3_600_000;
export const DAY = 24 * HOUR;

/** A rental row as selected with RENTAL_COLUMNS (plus the item title). */
export interface Rental {
  id: string;
  product_id?: string | null;
  product_name?: string | null;
  items?: { title?: string } | null;
  renter_id: string;
  owner_id: string;
  renter_name?: string | null;
  rental_days: number;
  total_rent: number;
  deposit: number | null;
  total_amount: number;
  status: string;
  offer_status?: string | null;
  created_at: string;
  updated_at?: string | null;
  before_image?: string | null;
  after_image?: string | null;
  otp_verified_at?: string | null;
  handed_over_at?: string | null;
  returned_at?: string | null;
  expected_return_at?: string | null;
  rent_released_at?: string | null;
  cancelled_at?: string | null;
  cancelled_by?: string | null;
  dispute_status?: string | null;
  dispute_reason?: string | null;
  dispute_note?: string | null;
  deposit_to_owner?: number | null;
  late_fee?: number | null;
  ext_status?: string | null;
  ext_days?: number | null;
  condition_ok?: boolean | null;
  condition_note?: string | null;
  condition_at?: string | null;
  completed_at?: string | null;
  start_date?: string | null;
  end_date?: string | null;
  meet_at?: string | null;
  meet_place?: string | null;
  meet_status?: string | null;
  meet_by?: string | null;
}

export const rentalTitle = (r: Pick<Rental, "product_name" | "items">) => r.product_name || r.items?.title || "Item";
const time = (iso: string | null | undefined) => (iso ? Date.parse(iso) : NaN);

export const formatDue = (iso: string) =>
  new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });
export const formatDay = (iso: string) =>
  new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });

export const perDay = (r: Rental) => Math.round(r.total_rent / Math.max(r.rental_days, 1));

/** The item is with the renter and past its return time. */
export const isOverdue = (r: Rental, now: number) =>
  r.status === "active" && !!r.before_image && !r.after_image && time(r.expected_return_at) < now;

/** Late fee charged, or running so far. Rentals from before the late-fee rule have no handover time and are never charged. */
export function lateFee(r: Rental, now: number) {
  if (r.status !== "active") return r.late_fee || 0;
  if (!r.handed_over_at || !r.expected_return_at) return 0;
  const late = (r.returned_at ? time(r.returned_at) : now) - time(r.expected_return_at);
  if (late <= LATE_GRACE_HOURS * HOUR) return 0;
  return Math.min(Math.ceil(late / DAY), LATE_FEE_MAX_DAYS) * perDay(r);
}

/** When the deposit is refunded automatically if the owner does nothing. */
export const autoRefundAt = (r: Rental) =>
  r.returned_at ? new Date(time(r.returned_at) + DISPUTE_WINDOW_HOURS * HOUR).toISOString() : null;

export const canCancel = (r: Rental, isOwner: boolean) =>
  r.status === "active" && !r.before_image && !r.after_image && r.dispute_status !== "open" && (isOwner || !r.otp_verified_at);

export function canReport(r: Rental, isOwner: boolean, now: number) {
  if (r.status !== "active" || r.dispute_status) return false;
  const legacyReturn = !!r.after_image && !r.returned_at;
  if (!isOwner) return legacyReturn || (!!r.otp_verified_at && !r.before_image);
  return (
    legacyReturn ||
    time(r.returned_at) > now - DISPUTE_WINDOW_HOURS * HOUR ||
    (!!r.before_image && !r.after_image && time(r.expected_return_at) < now - NOT_RETURNED_AFTER_DAYS * DAY)
  );
}

export const canExtend = (r: Rental, now: number) =>
  r.status === "active" && !!r.handed_over_at && !r.returned_at && r.dispute_status !== "open" && time(r.expected_return_at) > now;

export const canConfirmCondition = (r: Rental, now: number) =>
  r.status === "active" && !!r.handed_over_at && !r.condition_at && time(r.handed_over_at) > now - DAY;

/** Booked, dates known, and the item hasn't changed hands yet. */
export const canMeet = (r: Rental) => r.status === "active" && !r.before_image && !!r.start_date && !!r.end_date;

/** Both people can review for a week after a rental that really took place. */
export const canReview = (r: Rental, now: number) =>
  r.status === "completed" && !!r.handed_over_at && time(r.completed_at) > now - REVIEW_WINDOW_DAYS * DAY;

export type Tone = "good" | "progress" | "warning" | "bad" | "muted";
export interface MoneyView {
  label: string;
  tone: Tone;
  /** Money in (+) or out (−) for this person. Null when nothing has moved. */
  amount: number | null;
  /** Shown instead of an amount when nothing has moved for this person yet. */
  note?: string;
}

export function moneyView(r: Rental, isOwner: boolean, now: number): MoneyView {
  const cost = r.total_amount - (r.deposit || 0); // rent + platform fee
  const extra = (r.late_fee || 0) + (r.deposit_to_owner || 0);

  if (r.status === "pending") return { label: r.offer_status === "countered" ? "Counter offer" : "Offer pending", tone: "muted", amount: null, note: "Not paid" };
  if (r.status === "pending_payment") return { label: "Awaiting payment", tone: "warning", amount: null, note: "Not paid" };
  if (r.status === "cancelled") {
    if (r.dispute_status === "resolved") return { label: "Refunded", tone: "muted", amount: extra ? (isOwner ? extra : -extra) : null, note: "Refunded" };
    if (r.cancelled_at) return { label: r.cancelled_by ? "Cancelled" : "Not picked up", tone: "muted", amount: null, note: isOwner ? "No charge" : "Refunded" };
    return { label: r.offer_status === "expired" ? "Offer expired" : "Offer declined", tone: "muted", amount: null, note: "Not paid" };
  }
  if (r.status === "completed") return { label: "Settled", tone: "good", amount: isOwner ? r.total_rent + extra : -(cost + extra) };

  const paid = isOwner ? (r.rent_released_at ? r.total_rent : null) : -r.total_amount;
  const base = { amount: paid, note: "Paid after handover" };
  if (r.dispute_status === "open") return { ...base, label: "With admin", tone: "warning" };
  if (isOverdue(r, now)) return { ...base, label: "Overdue", tone: "bad" };
  if (r.after_image) return { ...base, label: "Returned", tone: "progress" };
  if (r.before_image) return { ...base, label: r.expected_return_at ? `Back by ${formatDay(r.expected_return_at)}` : "Rented", tone: "progress" };
  return { ...base, label: "Booked", tone: "progress" };
}

export const LEDGER_LABELS: Record<string, string> = {
  topup: "Money added",
  booking: "Booking paid",
  booking_refund: "Booking refunded",
  payment_refund: "Payment returned (booking failed)",
  deposit_refund: "Deposit returned",
  rent_earned: "Rent earned",
  rent_reversed: "Rent returned to renter",
  late_fee: "Late fee paid",
  late_fee_earned: "Late fee received",
  extension: "Extra days paid",
  dispute_award: "Awarded by admin",
  withdrawal: "Withdrawal",
  withdrawal_returned: "Withdrawal rejected, money returned",
  adjustment: "Adjustment",
};
