import { z } from "zod";
import { handle, json, limit, readJson, dbError } from "@/lib/server/http";
import { requireAdmin } from "@/lib/server/auth";
import { supabaseAdmin } from "@/lib/server/supabaseAdmin";
import { getIdentities } from "@/lib/server/identities";

export const dynamic = "force-dynamic";

const RENTAL =
  "id, product_name, renter_id, owner_id, rental_days, total_rent, deposit, total_amount, created_at, handed_over_at, returned_at, expected_return_at, rent_released_at, before_image, after_image, dispute_reason, disputed_at, disputed_by, condition_ok, condition_note";

// Everything waiting for an admin decision.
export const GET = handle(async (req: Request) => {
  await requireAdmin(req);
  const db = supabaseAdmin();
  const [disputes, withdrawals, locked, legacy, reports, requests, reviews] = await Promise.all([
    db.from("rentals").select(RENTAL).eq("status", "active").eq("dispute_status", "open").order("disputed_at").limit(200),
    db.from("withdrawals").select("id, user_id, amount, upi_id, created_at").eq("status", "pending").order("created_at").limit(200),
    db.from("rentals").select(RENTAL).eq("status", "active").is("otp_verified_at", null).gte("otp_attempts", 5).limit(200),
    db.from("rentals").select(RENTAL).eq("status", "active").is("handed_over_at", null).not("rent_released_at", "is", null).order("created_at").limit(200),
    db.from("item_reports").select("id, item_id, reporter_id, reason, details, created_at").eq("status", "open").order("created_at").limit(200),
    db.from("data_requests").select("id, user_id, email, kind, details, status, created_at").in("status", ["open", "in_progress"]).order("created_at").limit(200),
    db.from("reviews").select("id, reviewer_id, reviewee_id, role, stars, comment, hidden, created_at").not("comment", "is", null).order("created_at", { ascending: false }).limit(30),
  ]);
  for (const r of [disputes, withdrawals, locked, legacy, reports, requests, reviews]) if (r.error) throw dbError(r.error);

  const itemIds = [...new Set((reports.data ?? []).map((r) => r.item_id))];
  const items = itemIds.length ? await db.from("items").select("id, title, image, owner_id").in("id", itemIds) : { data: [], error: null };
  if (items.error) throw dbError(items.error);

  const people = [
    ...[...(disputes.data ?? []), ...(locked.data ?? []), ...(legacy.data ?? [])].flatMap((r) => [r.owner_id, r.renter_id]),
    ...(withdrawals.data ?? []).map((w) => w.user_id),
    ...(reports.data ?? []).map((r) => r.reporter_id),
    ...(reviews.data ?? []).flatMap((r) => [r.reviewer_id, r.reviewee_id]),
    ...(items.data ?? []).map((i) => i.owner_id),
  ].filter(Boolean) as string[];

  return json({
    disputes: disputes.data,
    withdrawals: withdrawals.data,
    locked: locked.data,
    legacy: legacy.data,
    reports: (reports.data ?? []).map((r) => ({ ...r, item: (items.data ?? []).find((i) => i.id === r.item_id) ?? null })),
    requests: requests.data,
    reviews: reviews.data,
    people: Object.fromEntries((await getIdentities([...new Set(people)])).map((p) => [p.id, p])),
  });
});

const id = z.string().uuid();
const Body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("resolve_dispute"), id, depositToOwner: z.number().int().min(0), refundRent: z.boolean(), note: z.string().trim().min(5, "Write a short reason. Both people will see it.").max(1000) }),
  z.object({ action: z.literal("withdrawal"), id, paid: z.boolean(), reference: z.string().trim().max(200) }),
  z.object({ action: z.literal("reset_otp"), id }),
  z.object({ action: z.literal("close_legacy"), id, refundDeposit: z.boolean() }),
  z.object({ action: z.literal("report"), id, remove: z.boolean() }),
  z.object({ action: z.literal("request"), id, status: z.enum(["in_progress", "closed", "rejected"]) }),
  z.object({ action: z.literal("clear_limits"), id }),
  z.object({ action: z.literal("review"), id, hidden: z.boolean() }),
]);

export const POST = handle(async (req: Request) => {
  const admin = await requireAdmin(req);
  await limit(`admin:${admin.id}`, 60, 60_000);
  const body = await readJson(req, Body);
  const db = supabaseAdmin();
  const check = ({ error }: { error: { message: string } | null }) => {
    if (error) throw dbError(error);
  };

  switch (body.action) {
    case "resolve_dispute":
      check(await db.rpc("jh_resolve_dispute", { p_admin: admin.id, p_rental: body.id, p_deposit_to_owner: body.depositToOwner, p_refund_rent: body.refundRent, p_note: body.note }));
      break;
    case "withdrawal":
      check(await db.rpc("jh_process_withdrawal", { p_admin: admin.id, p_id: body.id, p_paid: body.paid, p_reference: body.reference }));
      break;
    case "reset_otp":
      check(await db.rpc("jh_reset_otp_attempts", { p_admin: admin.id, p_rental: body.id }));
      break;
    case "close_legacy":
      check(await db.rpc("jh_close_legacy_rental", { p_admin: admin.id, p_rental: body.id, p_refund_deposit: body.refundDeposit }));
      break;
    case "report": {
      const { data: report, error } = await db.from("item_reports").select("item_id").eq("id", body.id).maybeSingle();
      check({ error });
      if (!report) throw dbError({ message: "INVALID_STATE" });
      if (body.remove) {
        const { error: archErr } = await db.rpc("jh_archive_item", { p_user: admin.id, p_item: report.item_id });
        if (archErr && !archErr.message.includes("ITEM_NOT_FOUND")) throw dbError(archErr); // already gone is fine
      }
      // Other open reports about the same listing are answered by the same decision
      check(await db.from("item_reports").update({ status: body.remove ? "removed" : "dismissed" }).eq("item_id", report.item_id).eq("status", "open"));
      break;
    }
    case "request":
      check(await db.from("data_requests").update({ status: body.status }).eq("id", body.id));
      break;
    // A "[Rental limit]" request: the person's record starts fresh from now
    case "clear_limits": {
      const { data: request, error } = await db.from("data_requests").select("user_id").eq("id", body.id).maybeSingle();
      check({ error });
      if (!request) throw dbError({ message: "INVALID_STATE" });
      check(await db.rpc("jh_clear_limits", { p_admin: admin.id, p_user: request.user_id }));
      check(await db.from("data_requests").update({ status: "closed" }).eq("id", body.id));
      break;
    }
    case "review":
      check(await db.from("reviews").update({ hidden: body.hidden }).eq("id", body.id));
      break;
  }
  return json({ ok: true });
});
