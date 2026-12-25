import { z } from "zod";
import { ApiError, handle, json, limit, readJson, dbError } from "@/lib/server/http";
import { requireUser } from "@/lib/server/auth";
import { supabaseAdmin } from "@/lib/server/supabaseAdmin";
import { WITHDRAW_MIN } from "@/lib/config";

const Body = z.object({
  kind: z.enum(["deletion", "correction", "other"]),
  details: z.string().trim().max(1000).optional(),
});

// Records a privacy request (account deletion, correction, …) for the grievance officer to action.
// Deletion is reviewed by a person because rental/payment records may have to be retained.
export const POST = handle(async (req: Request) => {
  const user = await requireUser(req);
  await limit(`privacy-req:${user.id}`, 3, 60 * 60_000);
  const { kind, details } = await readJson(req, Body);

  const db = supabaseAdmin();
  if (kind === "deletion") {
    const [open, dues, profile] = await Promise.all([
      db.from("rentals").select("id").eq("status", "active").or(`owner_id.eq.${user.id},renter_id.eq.${user.id}`).limit(1),
      db.from("dues").select("id").eq("user_id", user.id).gt("remaining", 0).limit(1),
      db.from("profiles").select("wallet_balance").eq("id", user.id).maybeSingle(),
    ]);
    if (open.error || dues.error || profile.error) throw dbError(open.error || dues.error || profile.error);
    if (open.data?.length) throw new ApiError(409, "Finish your active rentals before deleting your account.");
    if (dues.data?.length) throw new ApiError(409, "Pay your outstanding late fees before deleting your account.");
    if (Number(profile.data?.wallet_balance) >= WITHDRAW_MIN) throw new ApiError(409, "Withdraw your wallet balance before deleting your account.");
  }

  const { data, error } = await db
    .from("data_requests")
    .insert({ user_id: user.id, email: user.email, kind, details: details || null })
    .select("id, kind, status, created_at")
    .single();
  if (error) throw dbError(error);
  return json({ request: data });
});
