import { supabaseAdmin } from "./supabaseAdmin";

export const PROOF_BUCKET = "handover_images";

/**
 * Link to a handover/return photo. The bucket is private, so links expire after 10 minutes.
 * Older rows hold a full public URL instead of a path; those are converted.
 */
export async function proofUrl(stored: string): Promise<string | null> {
  const marker = `/${PROOF_BUCKET}/`;
  let path = stored;
  if (/^https?:/i.test(stored)) {
    const at = stored.indexOf(marker);
    if (at === -1) return stored; // stored elsewhere (very old rows)
    path = decodeURIComponent(stored.slice(at + marker.length).split("?")[0]);
  }
  const { data, error } = await supabaseAdmin().storage.from(PROOF_BUCKET).createSignedUrl(path, 600);
  if (error) console.error("[proof] signing failed:", error.message);
  return data?.signedUrl ?? null;
}
