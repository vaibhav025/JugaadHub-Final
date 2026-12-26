import { dbError, handle, json, limit } from "@/lib/server/http";
import { requireUser } from "@/lib/server/auth";
import { supabaseAdmin } from "@/lib/server/supabaseAdmin";

export const dynamic = "force-dynamic";

// The signed-in user's own limit on costly items: "ok", "double" (deposit) or "blocked".
export const GET = handle(async (req: Request) => {
  const user = await requireUser(req);
  await limit(`limits:${user.id}`, 60, 60_000);
  const { data, error } = await supabaseAdmin().rpc("jh_trust_level", { p_user: user.id });
  if (error) throw dbError(error);
  return json({ level: data });
});
