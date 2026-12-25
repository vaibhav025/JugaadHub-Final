import { ApiError, handle, json, limit, dbError } from "@/lib/server/http";
import { isAdmin, requireUser, routeId } from "@/lib/server/auth";
import { PROOF_BUCKET, proofUrl } from "@/lib/server/proofs";
import { supabaseAdmin } from "@/lib/server/supabaseAdmin";
import { PROOF_MAX_BYTES } from "@/lib/config";
import { sniffImage } from "@/lib/server/images";

const EXT = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" } as const;

// Upload a handover ("before", by the owner) or return ("after", by the renter) photo.
export const POST = handle(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const user = await requireUser(req);
  await limit(`proof:${user.id}`, 10, 60_000);
  const { id } = await ctx.params;
  routeId(id);

  const len = Number(req.headers.get("content-length") || 0);
  if (len > PROOF_MAX_BYTES + 64 * 1024) throw new ApiError(413, "Photo must be under 4 MB.");

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    throw new ApiError(400, "Invalid upload.");
  }
  const type = form.get("type");
  const file = form.get("file");
  if (type !== "before" && type !== "after") throw new ApiError(400, "Invalid proof type.");
  if (!(file instanceof Blob) || file.size === 0) throw new ApiError(400, "Photo is missing.");
  if (file.size > PROOF_MAX_BYTES) throw new ApiError(413, "Photo must be under 4 MB.");

  const bytes = new Uint8Array(await file.arrayBuffer());
  const mime = sniffImage(bytes);
  if (!mime) throw new ApiError(415, "Only JPEG, PNG or WebP photos are accepted.");

  const db = supabaseAdmin();
  const { data: r, error } = await db
    .from("rentals")
    .select("id, owner_id, renter_id, status, otp, otp_verified_at, before_image, after_image")
    .eq("id", id)
    .maybeSingle();
  if (error) throw dbError(error);
  if (!r) throw new ApiError(404, "Rental not found.");
  if (r.status !== "active") throw new ApiError(409, "This rental isn't active.");

  if (type === "before") {
    if (r.owner_id !== user.id) throw new ApiError(403, "Only the owner can add the handover photo.");
    if (r.before_image) throw new ApiError(409, "The handover photo is already saved.");
    if (r.otp && !r.otp_verified_at) throw new ApiError(409, "Verify the renter's OTP before the handover photo.");
  } else {
    if (r.renter_id !== user.id) throw new ApiError(403, "Only the renter can add the return photo.");
    if (!r.before_image) throw new ApiError(409, "The handover hasn't been recorded yet.");
    if (r.after_image) throw new ApiError(409, "The return photo is already saved.");
  }

  const path = `${id}/${type}_${Date.now()}.${EXT[mime]}`;
  const bucket = db.storage.from(PROOF_BUCKET);
  const { error: upErr } = await bucket.upload(path, bytes, { contentType: mime, upsert: false });
  if (upErr) {
    console.error("[proof] upload failed:", upErr.message);
    throw new ApiError(502, "Couldn't save the photo. Please try again.");
  }

  // Saves the photo and, at handover, starts the rental clock and pays the held rent to the owner
  const { error: recErr } =
    type === "before"
      ? await db.rpc("jh_record_handover", { p_owner: user.id, p_rental: id, p_image: path })
      : await db.rpc("jh_record_return", { p_renter: user.id, p_rental: id, p_image: path });
  if (recErr) {
    await bucket.remove([path]);
    throw dbError(recErr);
  }

  return json({ ok: true, awaitingOwnerConfirmation: type === "after" });
});

// Short-lived link to a proof photo, for the two parties and admins only.
export const GET = handle(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const user = await requireUser(req);
  await limit(`proof-view:${user.id}`, 60, 60_000);
  const { id } = await ctx.params;
  routeId(id);
  const column = new URL(req.url).searchParams.get("type") === "after" ? "after_image" : "before_image";

  const { data: r, error } = await supabaseAdmin()
    .from("rentals")
    .select("owner_id, renter_id, before_image, after_image")
    .eq("id", id)
    .maybeSingle();
  if (error) throw dbError(error);
  if (!r) throw new ApiError(404, "Rental not found.");
  if (r.owner_id !== user.id && r.renter_id !== user.id && !(await isAdmin(user.id))) throw new ApiError(403, "You don't have access to this rental.");
  const url = r[column] ? await proofUrl(r[column]) : null;
  if (!url) throw new ApiError(404, "Photo not found.");
  return json({ url });
});
