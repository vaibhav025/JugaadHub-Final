import { z } from "zod";
import { handle, json, limit, readJson, dbError } from "@/lib/server/http";
import { requireUser } from "@/lib/server/auth";
import { supabaseAdmin } from "@/lib/server/supabaseAdmin";
import { generateOtp } from "@/lib/server/razorpay";

const Body = z.object({
  itemId: z.string().uuid(),
  days: z.number().int().min(1).max(60),
  /** First day. Left out: today. */
  startDate: z.iso.date().optional(),
  // The total the renter saw. If the listing changed since, the booking is refused.
  expectedTotal: z.number().int().positive(),
});

// Book an item at its listed price, paid from the renter's wallet. Price, deposit and fee come
// from the database; the date check, debit and rental row are one transaction.
export const POST = handle(async (req: Request) => {
  const user = await requireUser(req);
  await limit(`checkout:${user.id}`, 10, 60_000);
  const { itemId, days, startDate, expectedTotal } = await readJson(req, Body);

  const otp = generateOtp();
  const { data, error } = await supabaseAdmin().rpc("jh_checkout", {
    p_renter: user.id,
    p_item: itemId,
    p_days: days,
    p_method: "wallet",
    p_otp: otp,
    p_renter_name: user.name,
    p_expected_total: expectedTotal,
    p_start: startDate ?? null,
  });
  if (error) throw dbError(error);

  const rental = data as { id: string; total_amount: number; total_rent: number };
  return json({ rentalId: rental.id, otp, totalAmount: rental.total_amount, totalRent: rental.total_rent });
});
