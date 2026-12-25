import { z } from "zod";
import { ApiError, handle, json, limit, dbError } from "@/lib/server/http";
import { requireUser } from "@/lib/server/auth";
import { supabaseAdmin } from "@/lib/server/supabaseAdmin";

// Owner confirms they got the item back in order → rental completes and the deposit
// (minus any late fee) is credited to the renter's wallet. If the owner does nothing, jh_auto_settle
// does the same 48 hours after the return photo.
export const POST = handle(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const user = await requireUser(req);
  await limit(`settle:${user.id}`, 10, 60_000);
  const { id } = await ctx.params;
  if (!z.string().uuid().safeParse(id).success) throw new ApiError(400, "Invalid rental.");

  const { data, error } = await supabaseAdmin().rpc("jh_settle_rental", { p_owner: user.id, p_rental: id });
  if (error) throw dbError(error);

  const r = data as { id: string; deposit: number; late_fee: number; renter_id: string; product_name: string | null };
  const lateFee = Number(r.late_fee || 0);
  return json({ rentalId: r.id, lateFee, depositRefunded: Math.max(0, Number(r.deposit || 0) - lateFee), renterId: r.renter_id, productName: r.product_name });
});
