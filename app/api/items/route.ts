import { randomUUID } from "crypto";
import { z } from "zod";
import { ApiError, handle, json, limit, dbError } from "@/lib/server/http";
import { requireUser } from "@/lib/server/auth";
import { supabaseAdmin } from "@/lib/server/supabaseAdmin";
import { sniffImage } from "@/lib/server/images";
import { CATEGORIES, PROOF_MAX_BYTES } from "@/lib/config";

const EXT = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" } as const;
const BUCKET = "item-photos";

const rupees = (max: number) => z.coerce.number("Enter whole rupees.").int("Enter whole rupees.").min(0).max(max);
const Fields = z.object({
  title: z.string().trim().min(3, "Give the item a name.").max(120),
  category: z.enum(CATEGORIES),
  description: z.string().trim().max(2000),
  dailyRent: rupees(100_000).min(1, "Enter the rent per day."),
  deposit: rupees(1_000_000),
  itemValue: rupees(1_000_000).min(1, "Enter what the item is worth."),
  maxDays: z.coerce.number().int().min(1).max(60),
});

// Create a listing. The photo goes through the server, so only real images from signed-in students are stored.
// Price and deposit rules are enforced by the jh_validate_item trigger.
export const POST = handle(async (req: Request) => {
  const user = await requireUser(req);
  await limit(`item-create:${user.id}`, 10, 60 * 60_000);
  if (Number(req.headers.get("content-length") || 0) > PROOF_MAX_BYTES + 64 * 1024) throw new ApiError(413, "Photo must be under 4 MB.");

  const form = await req.formData().catch(() => {
    throw new ApiError(400, "Invalid upload.");
  });
  const parsed = Fields.safeParse(Object.fromEntries([...form].filter(([, v]) => typeof v === "string")));
  if (!parsed.success) {
    const m = parsed.error.issues[0]?.message;
    throw new ApiError(400, m && !/^(Invalid|Too )/.test(m) ? m : "Check the listing details and try again.");
  }
  const file = form.get("file");
  if (!(file instanceof Blob) || file.size === 0) throw new ApiError(400, "Add a photo of the item.");
  if (file.size > PROOF_MAX_BYTES) throw new ApiError(413, "Photo must be under 4 MB.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const mime = sniffImage(bytes);
  if (!mime) throw new ApiError(415, "Only JPEG, PNG or WebP photos are accepted.");

  const db = supabaseAdmin();
  const bucket = db.storage.from(BUCKET);
  const path = `${user.id}/${randomUUID()}.${EXT[mime]}`;
  const { error: upErr } = await bucket.upload(path, bytes, { contentType: mime, upsert: false, cacheControl: "31536000" });
  if (upErr) {
    console.error("[items] upload failed:", upErr.message);
    throw new ApiError(502, "Couldn't save the photo. Please try again.");
  }

  const f = parsed.data;
  const { data, error } = await db
    .from("items")
    .insert({
      title: f.title,
      category: f.category,
      description: f.description || null,
      dailyRent: f.dailyRent,
      deposit: f.deposit,
      item_value: f.itemValue,
      max_days: f.maxDays,
      image: bucket.getPublicUrl(path).data.publicUrl,
      owner: user.email,
      owner_id: user.id,
      owner_name: user.name,
      rating: 5,
      reviews: 0,
      is_available: true,
    })
    .select("id")
    .single();
  if (error) {
    await bucket.remove([path]);
    throw dbError(error);
  }
  return json({ id: data.id }, 201);
});
