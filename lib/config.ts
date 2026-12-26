// Business rules shared by client and server. Server code is the source of truth;
// the client uses these only for display and early validation.

export const ALLOWED_EMAIL_DOMAIN = "std.ggsipu.ac.in";

export const isAllowedEmail = (email: string | null | undefined) =>
  !!email && email.trim().toLowerCase().endsWith(`@${ALLOWED_EMAIL_DOMAIN}`);

/** Flat platform fee per booking, in rupees. Must match the SQL functions in supabase/migrations. */
export const PLATFORM_FEE = 9;

/** Default maximum rental length when a listing doesn't set one. */
export const DEFAULT_MAX_DAYS = 10;

/** Negotiated offers may go down to this share of the listed daily rent. */
export const MIN_OFFER_RATIO = 0.6;
export const MIN_OFFER_FLOOR = 10;

export const minOfferFor = (dailyRent: number) =>
  Math.min(dailyRent, Math.max(MIN_OFFER_FLOOR, Math.floor(dailyRent * MIN_OFFER_RATIO)));

export const TOPUP_MIN = 50;
export const TOPUP_MAX = 10000;

// Vercel rejects request bodies over 4.5 MB, so uploads stay below that.
export const PROOF_MAX_BYTES = 4 * 1024 * 1024;

/** What a booking costs. Same rounding as jh_checkout / jh_pay_offer. */
export function quote(perDay: number, days: number, deposit: number | null | undefined) {
  const rent = Math.round(perDay * days);
  const dep = Math.round(deposit || 0);
  return { rent, deposit: dep, total: rent + dep + PLATFORM_FEE };
}

// Rental rules. Display only: the SQL functions in supabase/migrations enforce them.
export const LATE_GRACE_HOURS = 3;
export const LATE_FEE_MAX_DAYS = 7;
export const NOT_RETURNED_AFTER_DAYS = 3;
export const DISPUTE_WINDOW_HOURS = 48;
export const OFFER_VALID_HOURS = 24;
export const WITHDRAW_MIN = 50;
export const COSTLY_ITEM_VALUE = 5000;
export const COSTLY_ITEM_DEPOSIT_RATIO = 0.2;

/** How far ahead a booking can start. */
export const BOOK_AHEAD_DAYS = 90;
export const REVIEW_WINDOW_DAYS = 7;
/** Limits on items worth COSTLY_ITEM_VALUE or more, once a renter has this many reviews. */
export const TRUST_MIN_REVIEWS = 3;
export const TRUST_DOUBLE_BELOW = 3.5;
export const TRUST_BLOCK_BELOW = 2.5;
export type TrustLevel = "ok" | "double" | "blocked";

/** The deposit someone pays for an item. Same rule as jh_booking_deposit. */
export const depositFor = (item: { deposit: number; item_value?: number | null }, level: TrustLevel) =>
  item.deposit * ((item.item_value ?? 0) >= COSTLY_ITEM_VALUE && level === "double" ? 2 : 1);

/** Smallest deposit allowed for an item of this value. */
export const minDepositFor = (itemValue: number) =>
  itemValue >= COSTLY_ITEM_VALUE ? Math.ceil(itemValue * COSTLY_ITEM_DEPOSIT_RATIO) : 0;

export const CATEGORIES = ["Videography", "Lab Gear", "Electronics", "Books", "Tools", "Music"] as const;
