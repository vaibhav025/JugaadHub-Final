import { ApiError, json } from "@/lib/server/http";
import { verifyWebhookSignature } from "@/lib/server/razorpay";
import { finalizePayment } from "@/lib/server/payments";
import { supabaseAdmin } from "@/lib/server/supabaseAdmin";

export const dynamic = "force-dynamic";

/**
 * Razorpay webhook (configure in Dashboard → Webhooks with events payment.captured, payment.authorized and payment.failed).
 * Completes bookings even if the buyer closed the tab before the browser could call /verify.
 * Idempotent: finalizePayment applies each order once, and captures payments that are only authorised.
 */
export async function POST(req: Request) {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (!secret) return json({ error: "Webhook not configured" }, 503);

  const raw = await req.text();
  if (raw.length > 256 * 1024) return json({ error: "Too large" }, 413);
  const signature = req.headers.get("x-razorpay-signature") || "";
  if (!signature || !verifyWebhookSignature(raw, signature, secret)) return json({ error: "Invalid signature" }, 401);

  try {
    const event = JSON.parse(raw) as {
      event: string;
      payload?: { payment?: { entity?: { id: string; order_id: string; error_code?: string } } };
    };
    const entity = event.payload?.payment?.entity;
    if (!entity?.order_id) return json({ ok: true, ignored: true });

    if (event.event === "payment.captured" || event.event === "payment.authorized") {
      await finalizePayment(entity.order_id, entity.id);
    } else if (event.event === "payment.failed") {
      // A failed attempt doesn't close the order — the buyer can retry and succeed — so only note it.
      await supabaseAdmin()
        .from("payments")
        .update({ error: entity.error_code || "payment_failed", updated_at: new Date().toISOString() })
        .eq("order_id", entity.order_id)
        .eq("status", "created");
    }
    return json({ ok: true });
  } catch (err) {
    // Unknown orders (e.g. created outside this app) are acknowledged so Razorpay stops retrying;
    // anything else returns 500 so Razorpay retries the delivery later.
    if (err instanceof ApiError && err.status === 404) return json({ ok: true, ignored: true });
    console.error("[razorpay webhook]", err instanceof Error ? err.message : err);
    return json({ error: "Processing failed" }, 500);
  }
}
