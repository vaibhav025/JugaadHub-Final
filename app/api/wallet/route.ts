import { z } from "zod";
import { ApiError, handle, json, limit, readJson, dbError } from "@/lib/server/http";
import { requireUser } from "@/lib/server/auth";
import { withdrawalsEnabled } from "@/lib/server/razorpay";
import { supabaseAdmin } from "@/lib/server/supabaseAdmin";
import { TOPUP_MAX, WITHDRAW_MIN } from "@/lib/config";

const Body = z.discriminatedUnion("action", [
  // Close this person's rentals whose 48-hour window has passed (the daily job covers everyone else)
  z.object({ action: z.literal("sync") }),
  z.object({ action: z.literal("pay_dues") }),
  z.object({
    action: z.literal("withdraw"),
    amount: z.number().int().min(WITHDRAW_MIN, `Minimum withdrawal is ₹${WITHDRAW_MIN}.`).max(TOPUP_MAX * 10),
    upi: z.string().trim().min(5, "Enter your UPI ID.").max(100),
  }),
]);

export const POST = handle(async (req: Request) => {
  const user = await requireUser(req);
  await limit(`wallet:${user.id}`, 30, 60_000);
  const body = await readJson(req, Body);
  const db = supabaseAdmin();

  if (body.action === "sync") {
    const { error } = await db.rpc("jh_auto_settle", { p_user: user.id });
    if (error) throw dbError(error);
    return json({ ok: true });
  }
  if (body.action === "pay_dues") {
    const { data, error } = await db.rpc("jh_pay_dues", { p_user: user.id });
    if (error) throw dbError(error);
    return json({ remaining: Number(data) || 0 });
  }
  if (!withdrawalsEnabled()) throw new ApiError(503, "Withdrawals open when online payments go live.");
  // The amount leaves the wallet now; an admin sends it and records the reference, or rejects it (money returns)
  const { error } = await db.rpc("jh_request_withdrawal", { p_user: user.id, p_amount: body.amount, p_upi: body.upi });
  if (error) throw dbError(error);
  return json({ ok: true });
});
