import { handle, json, limit, dbError } from "@/lib/server/http";
import { requireUser, routeId } from "@/lib/server/auth";
import { supabaseAdmin } from "@/lib/server/supabaseAdmin";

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
