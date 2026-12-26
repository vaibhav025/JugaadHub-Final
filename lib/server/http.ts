import { NextResponse } from "next/server";
import type { ZodType } from "zod";
import { supabaseAdmin } from "./supabaseAdmin";

/** An error whose message is safe to show to the user. */
export class ApiError extends Error {
  constructor(public status: number, message: string, public code?: string) {
    super(message);
  }
}

export const json = (data: unknown, status = 200) =>
  NextResponse.json(data, { status, headers: { "Cache-Control": "no-store" } });

/** Wraps a route handler: known ApiErrors become clean JSON, anything else becomes a generic 500. */
export function handle<A extends unknown[]>(fn: (...args: A) => Promise<Response>) {
  return async (...args: A): Promise<Response> => {
    try {
      return await fn(...args);
    } catch (err) {
      if (err instanceof ApiError) return json({ error: err.message, code: err.code }, err.status);
      console.error("[api] unhandled error:", err instanceof Error ? err.message : err);
      return json({ error: "Something went wrong. Please try again." }, 500);
    }
  };
}

const MAX_JSON_BYTES = 16 * 1024;

/** Parses and validates a JSON body against a schema. */
export async function readJson<T>(req: Request, schema: ZodType<T>): Promise<T> {
  const len = Number(req.headers.get("content-length") || 0);
  if (len > MAX_JSON_BYTES) throw new ApiError(413, "Request is too large.");
  let raw: unknown;
  try {
    const text = await req.text();
    if (text.length > MAX_JSON_BYTES) throw new ApiError(413, "Request is too large.");
    raw = text ? JSON.parse(text) : {};
  } catch (e) {
    if (e instanceof ApiError) throw e;
    throw new ApiError(400, "Invalid request body.");
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    throw new ApiError(400, first?.message && !/^(Expected|Invalid|Too )/.test(first.message) ? first.message : "Invalid request.");
  }
  return parsed.data;
}

// ── Rate limiting ────────────────────────────────────────────────────────────
// Fixed windows. `limit` counts in the database so all server instances share one total;
// `rateLimit` is the in-memory first check, and the fallback if the database call fails.
const buckets = new Map<string, { count: number; reset: number }>();

export function rateLimit(key: string, limit: number, windowMs: number, now = Date.now()) {
  const b = buckets.get(key);
  if (!b || b.reset <= now) {
    buckets.set(key, { count: 1, reset: now + windowMs });
    if (buckets.size > 10_000) {
      for (const [k, v] of buckets) if (v.reset <= now) buckets.delete(k);
    }
    return;
  }
  b.count += 1;
  if (b.count > limit) throw new ApiError(429, "Too many requests. Please wait a moment and try again.");
}

export async function limit(key: string, max: number, windowMs: number) {
  rateLimit(key, max, windowMs);
  const { data, error } = await supabaseAdmin().rpc("jh_rate_limit", {
    p_key: key,
    p_limit: max,
    p_window_seconds: Math.ceil(windowMs / 1000),
  });
  if (error) console.error("[api] shared rate limit unavailable:", error.message);
  else if (data === false) throw new ApiError(429, "Too many requests. Please wait a moment and try again.");
}

export const clientIp = (req: Request) =>
  (req.headers.get("x-forwarded-for") || "").split(",")[0].trim() || req.headers.get("x-real-ip") || "unknown";

// ── Database error mapping ───────────────────────────────────────────────────
const DB_ERRORS: Record<string, [number, string]> = {
  INSUFFICIENT_BALANCE: [402, "Insufficient wallet balance."],
  ITEM_UNAVAILABLE: [409, "Someone else has booked this item for those days. Pick other dates."],
  DATES_PASSED: [409, "Those dates have already passed. Pick new ones."],
  INVALID_DATES: [400, "You can book up to 90 days ahead."],
  DAYS_TAKEN: [409, "Someone else has booked the item right after, so there aren't that many extra days."],
  TOO_EARLY: [409, "This booking hasn't started yet. The handover works from its first day."],
  ITEM_NOT_BACK: [409, "The previous renter hasn't returned this item yet."],
  TRUST_BLOCKED: [403, "Your rating or past disputes stop you from renting items worth ₹5,000 or more. You can ask an admin to review this from your Wallet page."],
  INVALID_MEETING: [400, "Pick a time in the future, on one of the booked days."],
  INVALID_PLACE: [400, "Write where to meet, in 3 to 120 characters."],
  MEETING_CHANGED: [409, "The suggestion just changed. Refresh to see the new time and place."],
  REVIEW_CLOSED: [409, "Reviews close 7 days after a rental ends."],
  ALREADY_REVIEWED: [409, "You already reviewed this rental."],
  INVALID_STARS: [400, "Pick 1 to 5 stars."],
  ITEM_NOT_FOUND: [404, "This listing no longer exists."],
  RENTAL_NOT_FOUND: [404, "Rental not found."],
  OWN_ITEM: [400, "You can't rent your own listing."],
  INVALID_DAYS: [400, "That rental length isn't allowed for this item."],
  INVALID_STATE: [409, "This rental can't be changed right now. Refresh and try again."],
  INVALID_METHOD: [400, "Unsupported payment method."],
  FORBIDDEN: [403, "You don't have access to this rental."],
  PROOFS_MISSING: [409, "Both handover and return photos are required first."],
  PROFILE_NOT_FOUND: [409, "Account profile is incomplete. Please contact support."],
  INVALID_AMOUNT: [400, "Invalid amount."],
  PRICE_CHANGED: [409, "The price of this item just changed. Refresh to see the new total."],
  OFFER_EXPIRED: [409, "This offer expired because it wasn't paid within 24 hours. Send a new offer."],
  DUES_OUTSTANDING: [402, "You have an unpaid late fee. Pay it from your Wallet page first."],
  OVERDUE_RENTAL: [409, "You have an overdue item. Return it first."],
  OTP_REQUIRED: [409, "Verify the renter's OTP before the handover photo."],
  DISPUTE_OPEN: [409, "This rental has a dispute, so an admin has to settle it."],
  DISPUTE_NOT_ALLOWED: [409, "You can't report a problem for this rental right now."],
  NOT_HANDED_OVER: [409, "The item hasn't been handed over yet."],
  CANCEL_AFTER_OTP: [409, "The owner already used your code, so you can't cancel. Report a problem instead."],
  OWNER_FUNDS: [409, "This older booking can't be cancelled automatically. Please contact support."],
  INVALID_REASON: [400, "Please describe what happened in a little more detail."],
  ADMIN_IS_PARTY: [403, "You're part of this rental, so another admin has to settle it."],
  RENT_ALREADY_RELEASED: [409, "The rent has already been paid to the owner, so it can't be refunded here."],
  ITEM_RENTED: [409, "This item is currently rented out and can't be removed."],
  INVALID_UPI: [400, "Enter a valid UPI ID, like name@bank."],
  WITHDRAWAL_PENDING: [409, "You already have a withdrawal being processed."],
  REFERENCE_REQUIRED: [400, "Enter the bank or UPI reference number."],
  INVALID_LISTING: [400, "Check the listing: whole rupees only, and the deposit can't be more than 20 days' rent or the item's value."],
  DEPOSIT_TOO_LOW: [400, "Items worth ₹5,000 or more need a deposit of at least 20% of their value."],
  ALREADY_LATE: [409, "The return time has passed, so extra days can't be added."],
  PAYMENT_NOT_FOUND: [404, "Payment not found."],
  PAYMENT_MISMATCH: [409, "Payment mismatch."],
  RATE_LIMITED: [429, "Too many requests. Please wait a moment and try again."],
  RECEIVER_NOT_FOUND: [404, "That person no longer has an account."],
};

/** Turns a Postgres/PostgREST error from our SQL functions into a user-safe ApiError. */
export function dbError(err: { message?: string } | null | undefined): ApiError {
  const msg = err?.message || "";
  for (const [code, [status, text]] of Object.entries(DB_ERRORS)) {
    if (msg.includes(code)) return new ApiError(status, text, code);
  }
  console.error("[api] database error:", msg);
  return new ApiError(500, "Something went wrong. Please try again.");
}
