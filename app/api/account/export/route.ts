import { dbError, handle, json, limit } from "@/lib/server/http";
import { requireUser } from "@/lib/server/auth";
import { supabaseAdmin } from "@/lib/server/supabaseAdmin";

export const dynamic = "force-dynamic";

// "Download my data": everything JugaadHub stores that is linked to the signed-in account.
export const GET = handle(async (req: Request) => {
  const user = await requireUser(req);
  await limit(`export:${user.id}`, 3, 60 * 60_000);
  const db = supabaseAdmin();

  const rentalCols =
    "id, product_id, product_name, renter_id, owner_id, rental_days, total_rent, deposit, total_amount, platform_fee, status, offer_status, offered_price, payment_method, started_at, expected_return_at, completed_at, handed_over_at, returned_at, cancelled_at, late_fee, dispute_status, dispute_reason, dispute_note, deposit_to_owner, condition_ok, condition_note, before_image, after_image, start_date, end_date, meet_at, meet_place, meet_status, created_at";

  const [profile, items, rentalsAsRenter, rentalsAsOwner, messages, logins, payments, requests, ledger, withdrawals, dues, reports, written, received] = await Promise.all([
    db.from("profiles").select("id, email, full_name, phone, role, is_verified, wallet_balance, created_at, updated_at").eq("id", user.id).maybeSingle(),
    db.from("items").select("*").eq("owner_id", user.id),
    db.from("rentals").select(rentalCols).eq("renter_id", user.id),
    db.from("rentals").select(rentalCols).eq("owner_id", user.id),
    db.from("messages").select("id, created_at, text, sender_id, receiver_id, sender_name, is_read").or(`sender_id.eq.${user.id},receiver_id.eq.${user.id}`),
    db.from("logins").select("created_at, ip, user_agent").eq("email", user.email),
    db.from("payments").select("kind, order_id, payment_id, amount_paise, currency, status, rental_id, created_at").eq("user_id", user.id),
    db.from("data_requests").select("kind, status, details, created_at").eq("user_id", user.id),
    db.from("wallet_transactions").select("amount, balance_after, kind, rental_id, ref, created_at").eq("user_id", user.id).order("created_at"),
    db.from("withdrawals").select("amount, upi_id, status, reference, created_at, processed_at").eq("user_id", user.id),
    db.from("dues").select("rental_id, amount, remaining, created_at").eq("user_id", user.id),
    db.from("item_reports").select("item_id, reason, details, status, created_at").eq("reporter_id", user.id),
    db.from("reviews").select("rental_id, role, stars, comment, created_at").eq("reviewer_id", user.id),
    db.from("reviews").select("role, stars, comment, visible_at").eq("reviewee_id", user.id).eq("hidden", false).lte("visible_at", new Date().toISOString()),
  ]);
  // An incomplete copy must not look complete
  for (const r of [profile, items, rentalsAsRenter, rentalsAsOwner, messages, logins, payments, requests, ledger, withdrawals, dues, reports, written, received]) {
    if (r.error) throw dbError(r.error);
  }

  const body = {
    exportedAt: new Date().toISOString(),
    account: { id: user.id, email: user.email, name: user.name },
    profile: profile.data,
    listings: items.data ?? [],
    rentals: { asRenter: rentalsAsRenter.data ?? [], asOwner: rentalsAsOwner.data ?? [] },
    messages: messages.data ?? [],
    signInLog: logins.data ?? [],
    payments: payments.data ?? [],
    walletHistory: ledger.data ?? [],
    withdrawals: withdrawals.data ?? [],
    lateFeesOwed: dues.data ?? [],
    listingReports: reports.data ?? [],
    reviews: { written: written.data ?? [], received: received.data ?? [] },
    privacyRequests: requests.data ?? [],
  };

  return new Response(JSON.stringify(body, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="jugaadhub-data-${new Date().toISOString().slice(0, 10)}.json"`,
      "Cache-Control": "no-store",
    },
  });
});

export const POST = () => json({ error: "Method not allowed" }, 405);
