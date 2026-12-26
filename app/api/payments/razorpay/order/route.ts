import { z } from "zod";
import { ApiError, handle, json, limit, readJson, dbError } from "@/lib/server/http";
import { requireUser } from "@/lib/server/auth";
import { supabaseAdmin } from "@/lib/server/supabaseAdmin";
import { createOrder } from "@/lib/server/razorpay";
import { DEFAULT_MAX_DAYS, OFFER_VALID_HOURS, TOPUP_MAX, TOPUP_MIN, quote } from "@/lib/config";

const Body = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("checkout"), itemId: z.string().uuid(), days: z.number().int().min(1).max(60), startDate: z.iso.date().optional(), expectedTotal: z.number().int().positive().optional() }),
  z.object({ kind: z.literal("offer"), rentalId: z.string().uuid() }),
  z.object({ kind: z.literal("topup"), amount: z.number().int().min(TOPUP_MIN).max(TOPUP_MAX) }),
]);

// Creates a Razorpay order for an amount computed on the server and records it for verification.
export const POST = handle(async (req: Request) => {
  const user = await requireUser(req);
  await limit(`rzp-order:${user.id}`, 10, 60_000);
  const body = await readJson(req, Body);
  const db = supabaseAdmin();

  let rupees: number;
  let context: Record<string, unknown>;
  let description: string;

  if (body.kind !== "topup") {
    // Checked again when the payment is applied; here it avoids taking money for a booking we'd refuse
    const { error } = await db.rpc("jh_assert_can_book", { p_user: user.id });
    if (error) throw dbError(error);
  }

  /** Free on those days, and allowed for this person? Returns the deposit they pay. */
  const checkBooking = async (item: string, start: string | null, days: number) => {
    const [dates, deposit] = await Promise.all([
      db.rpc("jh_check_dates", { p_item: item, p_start: start, p_days: days }),
      db.rpc("jh_booking_deposit", { p_user: user.id, p_item: item }),
    ]);
    if (dates.error || deposit.error) throw dbError(dates.error || deposit.error);
    return Number(deposit.data);
  };

  if (body.kind === "checkout") {
    const { data: item, error } = await db
      .from("items")
      .select("id, title, owner_id, \"dailyRent\", deposit, max_days, archived_at")
      .eq("id", body.itemId)
      .maybeSingle();
    if (error) throw dbError(error);
    if (!item || item.archived_at) throw new ApiError(404, "This listing no longer exists.");
    if (item.owner_id === user.id) throw new ApiError(400, "You can't rent your own listing.");
    if (body.days > (item.max_days || DEFAULT_MAX_DAYS)) throw new ApiError(400, "That rental length isn't allowed for this item.");
    const deposit = await checkBooking(item.id, body.startDate ?? null, body.days);
    rupees = quote(Number(item.dailyRent), body.days, deposit).total;
    if (body.expectedTotal !== undefined && body.expectedTotal !== rupees) throw dbError({ message: "PRICE_CHANGED" });
    context = { itemId: item.id, days: body.days, startDate: body.startDate ?? null, renterName: user.name };
    description = `Rent ${item.title} for ${body.days} day(s)`;
  } else if (body.kind === "offer") {
    const { data: r, error } = await db
      .from("rentals")
      .select("id, renter_id, offer_status, status, offered_price, rental_days, deposit, product_id, product_name, start_date, updated_at, items(archived_at)")
      .eq("id", body.rentalId)
      .maybeSingle();
    if (error) throw dbError(error);
    if (!r || r.renter_id !== user.id) throw new ApiError(404, "Offer not found.");
    if (r.offer_status !== "accepted" || r.status !== "pending_payment") throw new ApiError(409, "This offer isn't awaiting payment.");
    if (Date.now() - Date.parse(r.updated_at) > OFFER_VALID_HOURS * 3_600_000) throw dbError({ message: "OFFER_EXPIRED" });
    const listing = r.items as unknown as { archived_at: string | null } | null;
    if (!listing || listing.archived_at) throw dbError({ message: "ITEM_NOT_FOUND" });
    await checkBooking(r.product_id, r.start_date, r.rental_days);
    rupees = quote(Number(r.offered_price), r.rental_days, Number(r.deposit)).total;
    context = { rentalId: r.id };
    description = `Offer payment: ${r.product_name || "item"}`;
  } else {
    rupees = body.amount;
    context = {};
    description = "Wallet top-up";
  }

  const amountPaise = Math.round(rupees * 100);
  const order = await createOrder(amountPaise, `${body.kind}_${Date.now()}`, { kind: body.kind, user: user.id });

  const { error: insErr } = await db.from("payments").insert({
    user_id: user.id,
    kind: body.kind,
    order_id: order.orderId,
    amount_paise: amountPaise,
    context,
  });
  if (insErr) throw dbError(insErr);

  return json({ orderId: order.orderId, amount: order.amount, currency: order.currency, keyId: order.keyId, description });
});
