import { z } from "zod";
import { ApiError, handle, json, limit, readJson, dbError } from "@/lib/server/http";
import { requireUser } from "@/lib/server/auth";
import { supabaseAdmin } from "@/lib/server/supabaseAdmin";
import { demoWalletEnabled } from "@/lib/server/payments";
import { TOPUP_MAX, TOPUP_MIN } from "@/lib/config";

const Body = z.object({
  action: z.enum(["topup", "withdraw"]),
  amount: z.number().int().positive().max(TOPUP_MAX),
});

// DEMO ONLY (DEMO_WALLET=true): simulated top-ups/withdrawals with no real money movement.
// Disabled by default so production balances can only change through verified payments and bookings.
export const POST = handle(async (req: Request) => {
  if (!demoWalletEnabled()) throw new ApiError(403, "This feature isn't available yet.");
  const user = await requireUser(req);
  await limit(`demo-wallet:${user.id}`, 5, 60_000);
  const { action, amount } = await readJson(req, Body);
  if (action === "topup" && amount < TOPUP_MIN) throw new ApiError(400, `Minimum top-up is ₹${TOPUP_MIN}.`);

  const db = supabaseAdmin();
  const { error } =
    action === "topup"
      ? await db.rpc("jh_wallet_credit", { p_user: user.id, p_amount: amount })
      : await db.rpc("jh_wallet_debit", { p_user: user.id, p_amount: amount });
  if (error) throw dbError(error);
  return json({ ok: true });
});
