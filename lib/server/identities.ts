import { buildIdentity, type PublicIdentity } from "@/lib/identity";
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
