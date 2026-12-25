import { createHmac, randomInt, timingSafeEqual } from "crypto";
import { ApiError } from "./http";

export const razorpayConfigured = () => !!(process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET);

/** Payouts are real money, so they stay off while Razorpay is in test mode, where anyone can top up with a test card. */
export const withdrawalsEnabled = () => razorpayConfigured() && !!process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID?.startsWith("rzp_live_");

function safeEqualHex(a: string, b: string) {
  const ab = Buffer.from(a, "utf8");
  const bb = Buffer.from(b, "utf8");
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}

/** Checkout signature: HMAC_SHA256(order_id + "|" + payment_id, key_secret). */
export function verifyPaymentSignature(orderId: string, paymentId: string, signature: string, secret: string) {
  const expected = createHmac("sha256", secret).update(`${orderId}|${paymentId}`).digest("hex");
  return safeEqualHex(expected, signature);
}

/** Webhook signature: HMAC_SHA256(raw body, webhook_secret). */
export function verifyWebhookSignature(rawBody: string, signature: string, secret: string) {
  const expected = createHmac("sha256", secret).update(rawBody).digest("hex");
  return safeEqualHex(expected, signature);
}

export async function createOrder(amountPaise: number, receipt: string, notes: Record<string, string>) {
  const keyId = process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID;
  const secret = process.env.RAZORPAY_KEY_SECRET;
  if (!keyId || !secret) throw new ApiError(503, "Online payments are not available right now. Please use your wallet.");

  const res = await fetch("https://api.razorpay.com/v1/orders", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Basic ${Buffer.from(`${keyId}:${secret}`).toString("base64")}`,
    },
    body: JSON.stringify({ amount: amountPaise, currency: "INR", receipt: receipt.slice(0, 40), notes }),
    cache: "no-store",
  });
  if (!res.ok) {
    console.error("[razorpay] order creation failed with status", res.status);
    throw new ApiError(502, "Couldn't start the payment. Please try again.");
  }
  const data = (await res.json()) as { id: string; amount: number; currency: string };
  return { orderId: data.id, amount: data.amount, currency: data.currency, keyId };
}

/** What Razorpay itself says about a payment. Authorised payments are captured here, so no money is left in limbo. */
export async function confirmCaptured(paymentId: string, orderId: string): Promise<{ amount: number }> {
  const keyId = process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID;
  const secret = process.env.RAZORPAY_KEY_SECRET;
  if (!keyId || !secret) throw new ApiError(503, "Online payments are not available right now.");
  const headers = { Authorization: `Basic ${Buffer.from(`${keyId}:${secret}`).toString("base64")}`, "Content-Type": "application/json" };
  const url = `https://api.razorpay.com/v1/payments/${encodeURIComponent(paymentId)}`;
  type Payment = { order_id: string; amount: number; currency: string; status: string };

  const get = async () => {
    const res = await fetch(url, { headers, cache: "no-store", signal: AbortSignal.timeout(10_000) });
    if (!res.ok) throw new ApiError(502, "Couldn't confirm the payment with Razorpay. It will be checked again automatically.");
    return (await res.json()) as Payment;
  };

  let p = await get();
  if (p.order_id !== orderId || p.currency !== "INR") throw new ApiError(409, "Payment mismatch.", "PAYMENT_MISMATCH");
  if (p.status === "authorized") {
    await fetch(`${url}/capture`, {
      method: "POST",
      headers,
      body: JSON.stringify({ amount: p.amount, currency: p.currency }),
      signal: AbortSignal.timeout(10_000),
    });
    p = await get(); // the webhook may have captured it at the same time, so trust the state, not our call
  }
  if (p.status !== "captured") throw new ApiError(409, "This payment hasn't gone through yet. We'll confirm it automatically once it does.");
  return { amount: p.amount };
}

/** 4-digit handover OTP from a CSPRNG. */
export const generateOtp = () => String(randomInt(1000, 10000));
