import { z } from "zod";
import { ApiError, handle, json, limit, readJson, dbError } from "@/lib/server/http";
import { requireUser } from "@/lib/server/auth";
import { supabaseAdmin } from "@/lib/server/supabaseAdmin";
import { DEFAULT_MAX_DAYS, PLATFORM_FEE, minOfferFor, quote } from "@/lib/config";
import { addDays } from "@/lib/dates";

const Body = z.object({
  itemId: z.string().uuid(),
  days: z.number().int().min(1).max(60),
  /** First day. Left out: today. */
  startDate: z.iso.date().optional(),
  offeredPrice: z.number().int().positive(),
});

// Renter proposes a lower daily price. Bounds are checked against the listing in the database.
export const POST = handle(async (req: Request) => {
  const user = await requireUser(req);
  await limit(`offer:${user.id}`, 10, 60_000);
  const { itemId, days, startDate, offeredPrice } = await readJson(req, Body);
  const db = supabaseAdmin();

  const { data: item, error: itemErr } = await db
    .from("items")
    .select("id, title, owner_id, \"dailyRent\", deposit, max_days, archived_at")
    .eq("id", itemId)
    .maybeSingle();
  if (itemErr) throw dbError(itemErr);
  if (!item || item.archived_at) throw new ApiError(404, "This listing no longer exists.");
  if (item.owner_id === user.id) throw new ApiError(400, "You can't rent your own listing.");
  if (days > (item.max_days || DEFAULT_MAX_DAYS)) throw new ApiError(400, "That rental length isn't allowed for this item.");

  const dailyRent = Number(item.dailyRent);
  if (offeredPrice < minOfferFor(dailyRent) || offeredPrice > dailyRent) {
    throw new ApiError(400, `Offers must be between ₹${minOfferFor(dailyRent)} and ₹${dailyRent} per day.`);
  }

  const [blocked, dates, deposits] = await Promise.all([
    db.rpc("jh_assert_can_book", { p_user: user.id }),
    db.rpc("jh_check_dates", { p_item: itemId, p_start: startDate ?? null, p_days: days }),
    db.rpc("jh_booking_deposit", { p_user: user.id, p_item: itemId }),
  ]);
  for (const r of [blocked, dates, deposits]) if (r.error) throw dbError(r.error);
  const endDate = String(dates.data);

  // One open offer per renter per item
  const { data: open } = await db
    .from("rentals")
    .select("id")
    .eq("product_id", itemId)
    .eq("renter_id", user.id)
    .in("offer_status", ["pending", "countered", "accepted"])
    .in("status", ["pending", "pending_payment"]) // finished/legacy rentals don't count as open
    .limit(1);
  if (open && open.length) throw new ApiError(409, "You already have an open offer on this item.");

  const { rent, deposit, total } = quote(offeredPrice, days, Number(deposits.data));
  const { data, error } = await db
    .from("rentals")
    .insert({
      product_id: itemId,
      product_name: item.title,
      renter_id: user.id,
      renter_name: user.name,
      owner_id: item.owner_id,
      rental_days: days,
      start_date: addDays(endDate, -days),
      end_date: endDate,
      offered_price: offeredPrice,
      total_rent: rent,
      deposit,
      platform_fee: PLATFORM_FEE,
      total_amount: total,
      status: "pending",
      offer_status: "pending",
    })
    .select("id")
    .single();
  if (error) throw dbError(error);

  return json({ rentalId: data.id, ownerId: item.owner_id, totalAmount: total });
});
