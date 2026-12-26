import { z } from "zod";
import { ApiError, handle, json, limit, readJson, dbError } from "@/lib/server/http";
import { requireUser } from "@/lib/server/auth";
import { supabaseAdmin } from "@/lib/server/supabaseAdmin";

const Body = z.object({ otp: z.string().regex(/^\d{4}$/, "Enter the 4-digit code.") });

const RESULTS: Record<string, [number, string]> = {
  NOT_FOUND: [404, "Rental not found."],
  FORBIDDEN: [403, "Only the owner can verify the handover."],
  INVALID_STATE: [409, "This rental isn't awaiting handover."],
  MISMATCH: [400, "That code doesn't match. Ask the renter to read it again."],
  TOO_EARLY: [409, "This booking hasn't started yet. The code works from its first day."],
  EXPIRED: [409, "The booked days have passed, so this booking is being refunded."],
  LOCKED: [423, "Too many wrong attempts. Ask the renter to contact support."],
};

// Owner enters the renter's OTP at handover. Attempts are counted (max 5) in the database.
export const POST = handle(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const user = await requireUser(req);
  await limit(`otp:${user.id}`, 10, 60_000);
  const { id } = await ctx.params;
  if (!z.string().uuid().safeParse(id).success) throw new ApiError(400, "Invalid rental.");
  const { otp } = await readJson(req, Body);

  const { data, error } = await supabaseAdmin().rpc("jh_verify_handover_otp", { p_owner: user.id, p_rental: id, p_otp: otp });
  if (error) throw dbError(error);

  const result = String(data);
  if (result === "OK") return json({ ok: true });
  const [status, message] = RESULTS[result] || [400, "Verification failed."];
  throw new ApiError(status, message, result);
});
