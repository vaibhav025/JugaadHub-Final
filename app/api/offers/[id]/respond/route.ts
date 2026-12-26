import { z } from "zod";
import { ApiError, handle, json, limit, readJson, dbError } from "@/lib/server/http";
import { requireUser } from "@/lib/server/auth";
import { supabaseAdmin } from "@/lib/server/supabaseAdmin";
import { minOfferFor, quote } from "@/lib/config";

const Body = z.object({
  action: z.enum(["accept", "counter", "reject"]),
  counterPrice: z.number().int().positive().optional(),
});

// Negotiation state machine. Whose turn it is:
//   offer_status "pending"   → owner responds
//   offer_status "countered" → renter responds
export const POST = handle(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const user = await requireUser(req);
  await limit(`offer-respond:${user.id}`, 20, 60_000);
  const { id } = await ctx.params;
  if (!z.string().uuid().safeParse(id).success) throw new ApiError(400, "Invalid offer.");
  const { action, counterPrice } = await readJson(req, Body);
  const db = supabaseAdmin();

  const { data: rental, error } = await db
    .from("rentals")
    .select("id, product_id, owner_id, renter_id, offer_status, status, rental_days, deposit, start_date")
    .eq("id", id)
    .maybeSingle();
  if (error) throw dbError(error);
  if (!rental) throw new ApiError(404, "Offer not found.");

  const isOwner = rental.owner_id === user.id;
  const isRenter = rental.renter_id === user.id;
  if (!isOwner && !isRenter) throw new ApiError(403, "You don't have access to this offer.");
  const myTurn = (isOwner && rental.offer_status === "pending") || (isRenter && rental.offer_status === "countered");
  // Either side may walk away before money moves: the renter can withdraw their own pending offer,
  // and both can cancel an accepted offer that hasn't been paid. jh_pay_offer refuses cancelled offers.
  const canCancel =
    action === "reject" &&
    ((isRenter && rental.offer_status === "pending") ||
      (rental.offer_status === "accepted" && rental.status === "pending_payment"));
  if (!myTurn && !canCancel) {
    throw new ApiError(409, rental.offer_status === "paid" ? "This offer has already been paid." : "It isn't your turn to respond to this offer.");
  }

  let patch: Record<string, unknown>;
  if (action !== "reject") {
    const { data: listing } = await db.from("items").select("archived_at").eq("id", rental.product_id).maybeSingle();
    if (!listing || listing.archived_at) throw new ApiError(404, "This listing no longer exists.");
    const { error: dates } = await db.rpc("jh_check_dates", {
      p_item: rental.product_id,
      p_start: rental.start_date ?? null,
      p_days: rental.rental_days,
      p_exclude: rental.id,
    });
    if (dates) throw dbError(dates);
  }
  if (action === "accept") {
    patch = { offer_status: "accepted", status: "pending_payment" };
  } else if (action === "reject") {
    patch = { offer_status: "rejected", status: "cancelled" };
  } else {
    if (!counterPrice) throw new ApiError(400, "Enter a counter price.");
    const { data: item } = await db.from("items").select("\"dailyRent\"").eq("id", rental.product_id).maybeSingle();
    const dailyRent = Number(item?.dailyRent || 0);
    if (!dailyRent) throw new ApiError(404, "This listing no longer exists.");
    if (counterPrice < minOfferFor(dailyRent) || counterPrice > dailyRent) {
      throw new ApiError(400, `Counter offers must be between ₹${minOfferFor(dailyRent)} and ₹${dailyRent} per day.`);
    }
    const { rent, total } = quote(counterPrice, rental.rental_days, Number(rental.deposit));
    patch = {
      offer_status: isOwner ? "countered" : "pending",
      offered_price: counterPrice,
      total_rent: rent,
      total_amount: total,
    };
  }

  // Conditional update: only applies if nobody changed the offer since we read it.
  const { data: updated, error: upErr } = await db
    .from("rentals")
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq("id", id)
    .eq("offer_status", rental.offer_status)
    .select("id, offer_status, status, offered_price")
    .maybeSingle();
  if (upErr) throw dbError(upErr);
  if (!updated) throw new ApiError(409, "This offer was just updated. Refresh and try again.");

  return json({ rental: updated, counterpartyId: isOwner ? rental.renter_id : rental.owner_id });
});
