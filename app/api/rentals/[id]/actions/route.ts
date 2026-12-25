import { z } from "zod";
import { handle, json, limit, readJson, dbError } from "@/lib/server/http";
import { requireUser, routeId } from "@/lib/server/auth";
import { supabaseAdmin } from "@/lib/server/supabaseAdmin";

const Body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("cancel") }),
  z.object({ action: z.literal("dispute"), reason: z.string().trim().min(10, "Describe the problem in at least 10 characters.").max(1000) }),
  z.object({ action: z.literal("extend"), step: z.enum(["request", "approve", "decline", "pay"]), days: z.number().int().min(1).max(30).optional() }),
  z.object({ action: z.literal("condition"), ok: z.boolean(), note: z.string().trim().max(1000).optional() }),
]);

// Things either party can do to a paid booking. Who may do what, and when, is decided in the SQL functions.
export const POST = handle(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const user = await requireUser(req);
  await limit(`rental-action:${user.id}`, 20, 60_000);
  const id = routeId((await ctx.params).id);
  const body = await readJson(req, Body);
  const db = supabaseAdmin();

  const { error } =
    body.action === "cancel"
      ? await db.rpc("jh_cancel_booking", { p_user: user.id, p_rental: id })
      : body.action === "dispute"
        ? await db.rpc("jh_open_dispute", { p_user: user.id, p_rental: id, p_reason: body.reason })
        : body.action === "extend"
          ? await db.rpc("jh_extension", { p_user: user.id, p_rental: id, p_action: body.step, p_days: body.days ?? null })
          : await db.rpc("jh_confirm_condition", { p_renter: user.id, p_rental: id, p_ok: body.ok, p_note: body.note ?? null });
  if (error) throw dbError(error);
  return json({ ok: true });
});
