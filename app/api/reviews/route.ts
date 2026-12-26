import { ApiError, dbError, handle, json, limit } from "@/lib/server/http";
import { requireUser } from "@/lib/server/auth";
import { supabaseAdmin } from "@/lib/server/supabaseAdmin";

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

// Reviews about one student that are already visible. Who wrote them, and for what item, is not
// included: rentals are private to the two people in them.
export const GET = handle(async (req: Request) => {
  const user = await requireUser(req);
  await limit(`reviews:${user.id}`, 60, 60_000);
  const id = new URL(req.url).searchParams.get("user") ?? "";
  if (!UUID.test(id)) throw new ApiError(400, "Invalid user.");
  const { data, error } = await supabaseAdmin()
    .from("reviews")
    .select("id, role, stars, comment, visible_at")
    .eq("reviewee_id", id)
    .eq("hidden", false)
    .lte("visible_at", new Date().toISOString())
    .order("visible_at", { ascending: false })
    .limit(20);
  if (error) throw dbError(error);
  return json({ reviews: data ?? [] });
});
