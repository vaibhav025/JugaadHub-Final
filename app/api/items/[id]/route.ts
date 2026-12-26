import { z } from "zod";
import { ApiError, handle, json, limit, readJson, dbError } from "@/lib/server/http";
import { requireUser, routeId } from "@/lib/server/auth";
import { supabaseAdmin } from "@/lib/server/supabaseAdmin";

const Edit = z.object({
  itemValue: z.number("Enter whole rupees.").int("Enter whole rupees.").min(1, "Enter what the item is worth.").max(1_000_000),
  deposit: z.number("Enter whole rupees.").int("Enter whole rupees.").min(0).max(1_000_000),
});

// The owner sets what the item is worth and its deposit (listings from before item values have none).
// Limits are enforced by the jh_validate_item trigger. Paid bookings and open offers keep their deposit.
export const PATCH = handle(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const user = await requireUser(req);
  await limit(`item-edit:${user.id}`, 20, 60_000);
  const id = routeId((await ctx.params).id);
  const { itemValue, deposit } = await readJson(req, Edit);
  const { data, error } = await supabaseAdmin()
    .from("items")
    .update({ item_value: itemValue, deposit })
    .eq("id", id)
    .eq("owner_id", user.id)
    .is("archived_at", null)
    .select("id")
    .maybeSingle();
  if (error) throw dbError(error);
  if (!data) throw new ApiError(404, "Listing not found.");
  return json({ ok: true });
});

// Take a listing down (owner or admin). The row is archived, not deleted, because past rentals refer
// to it; open offers are cancelled, and an item that's rented out can't be removed.
export const DELETE = handle(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const user = await requireUser(req);
  await limit(`item-delete:${user.id}`, 10, 60_000);
  const id = routeId((await ctx.params).id);
  const { error } = await supabaseAdmin().rpc("jh_archive_item", { p_user: user.id, p_item: id });
  if (error) throw dbError(error);
  return json({ message: "Item removed" });
});
