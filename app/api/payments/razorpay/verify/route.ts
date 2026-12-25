import { z } from "zod";
import { ApiError, handle, json, limit, readJson } from "@/lib/server/http";
import { requireUser } from "@/lib/server/auth";
import { supabaseAdmin } from "@/lib/server/supabaseAdmin";
import { verifyPaymentSignature } from "@/lib/server/razorpay";
import { finalizePayment } from "@/lib/server/payments";

const Body = z.object({
  orderId: z.string().min(1).max(64),
  paymentId: z.string().min(1).max(64),
  signature: z.string().min(1).max(256),
});

// The browser reports a completed Razorpay checkout; we only trust it after checking the HMAC signature.
export const POST = handle(async (req: Request) => {
  const user = await requireUser(req);
  await limit(`rzp-verify:${user.id}`, 20, 60_000);
  const { orderId, paymentId, signature } = await readJson(req, Body);

  const secret = process.env.RAZORPAY_KEY_SECRET;
  if (!secret) throw new ApiError(503, "Online payments are not available right now.");
  if (!verifyPaymentSignature(orderId, paymentId, signature, secret)) {
    throw new ApiError(400, "Payment verification failed. If money was deducted, it will be reconciled.");
  }

  const { data: payment } = await supabaseAdmin().from("payments").select("user_id").eq("order_id", orderId).maybeSingle();
  if (!payment || payment.user_id !== user.id) throw new ApiError(404, "Payment not found.");

  return json(await finalizePayment(orderId, paymentId));
});
