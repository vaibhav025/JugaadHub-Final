import { z } from "zod";
import { ApiError, handle, json, limit, readJson, dbError } from "@/lib/server/http";
import { requireUser, routeId } from "@/lib/server/auth";
import { supabaseAdmin } from "@/lib/server/supabaseAdmin";

const Body = z.object({
  reason: z.enum(["fake", "prohibited", "wrong_info", "other"]),
  details: z.string().trim().max(1000).optional(),
});

// Flag a listing for admin review.
export const POST = handle(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const user = await requireUser(req);
  await limit(`item-report:${user.id}`, 10, 60 * 60_000);
  const id = routeId((await ctx.params).id);
  const { reason, details } = await readJson(req, Body);
  const db = supabaseAdmin();

  const { data: item, error } = await db.from("items").select("id, owner_id").eq("id", id).is("archived_at", null).maybeSingle();
  if (error) throw dbError(error);
  if (!item) throw new ApiError(404, "This listing no longer exists.");
  if (item.owner_id === user.id) throw new ApiError(400, "This is your own listing.");

  const { error: insErr } = await db.from("item_reports").insert({ item_id: id, reporter_id: user.id, reason, details: details || null });
  if (insErr?.code === "23505") throw new ApiError(409, "You've already reported this listing.");
  if (insErr) throw dbError(insErr);
  return json({ ok: true });
});
