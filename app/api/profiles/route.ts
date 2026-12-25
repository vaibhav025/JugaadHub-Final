import { z } from "zod";
import { handle, json, limit, readJson } from "@/lib/server/http";
import { requireUser } from "@/lib/server/auth";
import { getIdentities } from "@/lib/server/identities";

export const dynamic = "force-dynamic";

const Body = z.object({ ids: z.array(z.string().uuid()).min(1).max(100) });

// Name + enrollment number for listing owners and chat contacts. Signed-in students only,
// so enrollment numbers aren't exposed to anonymous visitors.
export const POST = handle(async (req: Request) => {
  const user = await requireUser(req);
  await limit(`profiles:${user.id}`, 60, 60_000);
  const { ids } = await readJson(req, Body);
  return json({ profiles: await getIdentities([...new Set(ids)]) });
});
