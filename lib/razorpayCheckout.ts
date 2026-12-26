"use client";

import { api, ApiRequestError } from "@/lib/api";

type OrderRequest =
  | { kind: "checkout"; itemId: string; days: number; startDate: string; expectedTotal: number }
  | { kind: "offer"; rentalId: string }
  | { kind: "topup"; amount: number };

interface OrderResponse {
  orderId: string;
  amount: number;
  currency: string;
  keyId: string;
  description: string;
}

export interface VerifiedPayment {
  status: "paid" | "finalize_failed";
  kind: string;
  rentalId?: string | null;
  otp?: string;
  creditedToWallet?: number | null;
  alreadyProcessed?: boolean;
  errorCode?: string;
}

interface RazorpayResponse {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

interface RazorpayInstance {
  open: () => void;
}

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => RazorpayInstance;
  }
}

let scriptPromise: Promise<boolean> | null = null;

function loadScript(): Promise<boolean> {
  if (typeof window !== "undefined" && window.Razorpay) return Promise.resolve(true);
  scriptPromise ??= new Promise((resolve) => {
    const s = document.createElement("script");
    s.src = "https://checkout.razorpay.com/v1/checkout.js";
    s.async = true;
    s.onload = () => resolve(true);
    s.onerror = () => {
      scriptPromise = null;
      resolve(false);
    };
    document.body.appendChild(s);
  });
  return scriptPromise;
}

/**
 * Full Razorpay flow: the server creates the order (and computes the amount), the user pays in
 * Razorpay's window, then the server verifies the signature and applies the booking/top-up.
 * Resolves only after server verification. Rejects with "cancelled" if the user closes the window.
 */
export async function payWithRazorpay(
  order: OrderRequest,
  prefill: { name?: string; email?: string }
): Promise<VerifiedPayment> {
  const created = await api<OrderResponse>("/api/payments/razorpay/order", { body: order });
  if (!(await loadScript()) || !window.Razorpay) {
    throw new ApiRequestError(0, "Couldn't load the payment window. Check your connection.");
  }

  const response = await new Promise<RazorpayResponse>((resolve, reject) => {
    const rzp = new window.Razorpay!({
      key: created.keyId,
      order_id: created.orderId,
      amount: created.amount,
      currency: created.currency,
      name: "JugaadHub",
      description: created.description,
      theme: { color: "#2E7D32" },
      prefill,
      handler: resolve,
      modal: { ondismiss: () => reject(new ApiRequestError(0, "cancelled", "CANCELLED")) },
    });
    // A failed attempt keeps Razorpay's window open so the user can retry; closing it rejects via ondismiss.
    rzp.open();
  });

  return api<VerifiedPayment>("/api/payments/razorpay/verify", {
    body: {
      orderId: response.razorpay_order_id,
      paymentId: response.razorpay_payment_id,
      signature: response.razorpay_signature,
    },
  });
}
