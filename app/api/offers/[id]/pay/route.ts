import { z } from "zod";
import { ApiError, handle, json, limit, readJson, dbError } from "@/lib/server/http";
import { requireUser } from "@/lib/server/auth";
import { supabaseAdmin } from "@/lib/server/supabaseAdmin";
import { generateOtp } from "@/lib/server/razorpay";

const Body = z.object({ expectedTotal: z.number().int().positive() });

// Pay for an accepted offer from the wallet. Amounts are computed in the database from the agreed price.
export const POST = handle(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const user = await requireUser(req);
  await limit(`offer-pay:${user.id}`, 10, 60_000);
  const { id } = await ctx.params;
  if (!z.string().uuid().safeParse(id).success) throw new ApiError(400, "Invalid offer.");

  const { expectedTotal } = await readJson(req, Body);
  const otp = generateOtp();
  const { data, error } = await supabaseAdmin().rpc("jh_pay_offer", {
    p_renter: user.id,
    p_rental: id,
    p_method: "wallet",
    p_otp: otp,
    p_expected_total: expectedTotal,
  });
  if (error) throw dbError(error);

  const rental = data as { id: string; total_amount: number; owner_id: string };
  return json({ rentalId: rental.id, otp, totalAmount: rental.total_amount, ownerId: rental.owner_id });
});
