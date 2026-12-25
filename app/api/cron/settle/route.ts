import { createHash, timingSafeEqual } from "crypto";
import { ApiError, handle, json, dbError } from "@/lib/server/http";
import { supabaseAdmin } from "@/lib/server/supabaseAdmin";

export const dynamic = "force-dynamic";

const digest = (s: string) => createHash("sha256").update(s).digest();

// Daily job (vercel.json): refunds deposits 48 hours after the return photo and expires unpaid offers.
// Vercel sends CRON_SECRET as a bearer token.
export const GET = handle(async (req: Request) => {
  const secret = process.env.CRON_SECRET;
  if (!secret) throw new ApiError(503, "Not configured.");
  if (!timingSafeEqual(digest(req.headers.get("authorization") || ""), digest(`Bearer ${secret}`))) throw new ApiError(401, "Unauthorized.");
  const { data, error } = await supabaseAdmin().rpc("jh_auto_settle", { p_user: null });
  if (error) throw dbError(error);
  return json({ settled: Number(data) || 0 });
});
