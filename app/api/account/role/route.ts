import { handle, json } from "@/lib/server/http";
import { isAdmin, requireUser } from "@/lib/server/auth";

export const dynamic = "force-dynamic";

// The signed-in user's role, read server-side so the UI doesn't depend on browser column grants.
export const GET = handle(async (req: Request) => {
  const user = await requireUser(req);
  return json({ isAdmin: await isAdmin(user.id) });
});
