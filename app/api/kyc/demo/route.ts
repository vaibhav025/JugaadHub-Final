import { ApiError, handle, json, limit, dbError } from "@/lib/server/http";
import { requireUser } from "@/lib/server/auth";
import { supabaseAdmin } from "@/lib/server/supabaseAdmin";
import { demoKycEnabled } from "@/lib/server/payments";

// DEMO ONLY (DEMO_KYC=true): marks the account verified after the mock DigiLocker flow.
// There is no real identity check, so it's disabled by default — a "Verified" badge shown to
// other students must not be self-assigned in production.
export const POST = handle(async (req: Request) => {
  if (!demoKycEnabled()) throw new ApiError(403, "Identity verification isn't available yet.");
  const user = await requireUser(req);
  await limit(`demo-kyc:${user.id}`, 3, 60_000);
  const { error } = await supabaseAdmin().from("profiles").update({ is_verified: true }).eq("id", user.id);
  if (error) throw dbError(error);
  return json({ ok: true });
});
