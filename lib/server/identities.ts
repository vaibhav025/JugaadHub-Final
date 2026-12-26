import { buildIdentity, type PublicIdentity, type Rating } from "@/lib/identity";
import { supabaseAdmin } from "./supabaseAdmin";
import { dbError } from "./http";

const TTL_MS = 10 * 60_000;
const cache = new Map<string, { value: PublicIdentity; expires: number }>();

/**
 * Display identities for the given user ids, built from each account's verified email
 * (plus their chosen name when it matches). Emails never leave the server.
 */
export async function getIdentities(ids: string[], now = Date.now()): Promise<PublicIdentity[]> {
  const result: PublicIdentity[] = [];
  const missing: string[] = [];
  for (const id of ids) {
    const hit = cache.get(id);
    if (hit && hit.expires > now) result.push(hit.value);
    else missing.push(id);
  }
  if (missing.length === 0) return result;

  const db = supabaseAdmin();
  const { data, error } = await db.from("profiles").select("id, email, full_name").in("id", missing);
  if (error) throw dbError(error);

  const fresh = await Promise.all(
    (data ?? []).map(async (p: { id: string; email: string | null; full_name: string | null }) => {
      // The name entered at sign-up lives in auth metadata; fall back to the profile name.
      const { data: auth } = await db.auth.admin.getUserById(p.id);
      const meta = auth?.user?.user_metadata as { name?: string; full_name?: string } | undefined;
      const email = p.email || auth?.user?.email || "";
      return buildIdentity(p.id, email, meta?.full_name || meta?.name || p.full_name);
    })
  );

  for (const value of fresh) cache.set(value.id, { value, expires: now + TTL_MS });
  if (cache.size > 5_000) for (const [k, v] of cache) if (v.expires <= now) cache.delete(k);
  return [...result, ...fresh];
}

/** Ratings change after every rental, so they aren't cached. A failure only hides the stars. */
export async function getRatings(ids: string[]): Promise<Map<string, Rating>> {
  const { data, error } = await supabaseAdmin().rpc("jh_ratings", { p_ids: ids });
  if (error) console.error("[profiles] ratings unavailable:", error.message);
  type Row = {
    user_id: string; renter_stars: number | null; renter_reviews: number; owner_stars: number | null; owner_reviews: number;
    late_returns: number; lost_disputes: number; unpaid_fees: boolean;
  };
  const stars = (v: number | null) => (v === null ? null : Number(v));
  return new Map(
    ((data as Row[] | null) ?? []).map((r) => [
      r.user_id,
      {
        renterStars: stars(r.renter_stars), renterReviews: r.renter_reviews, ownerStars: stars(r.owner_stars), ownerReviews: r.owner_reviews,
        lateReturns: r.late_returns, lostDisputes: r.lost_disputes, unpaidFees: r.unpaid_fees,
      },
    ])
  );
}
