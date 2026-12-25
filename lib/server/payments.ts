import { supabaseAdmin } from "./supabaseAdmin";
import { ApiError, dbError } from "./http";
import { confirmCaptured, generateOtp } from "./razorpay";

export const demoWalletEnabled = () => process.env.DEMO_WALLET === "true";
export const demoKycEnabled = () => process.env.DEMO_KYC === "true";

export interface FinalizeResult {
  status: "paid" | "finalize_failed";
  kind: string;
  rentalId?: string | null;
  otp?: string;
  /** Booking failed after capture; the amount was credited to the user's wallet instead. */
  creditedToWallet?: number | null;
  alreadyProcessed?: boolean;
  errorCode?: string;
}

/**
 * Applies a Razorpay payment exactly once. Called by both the client verify route and the webhook.
 * The amount comes from Razorpay, and the booking (or the refund to the wallet) happens in one
 * database transaction: if it fails, the payment stays "created" and the webhook retries it.
 */
export async function finalizePayment(orderId: string, paymentId: string): Promise<FinalizeResult> {
  const db = supabaseAdmin();
  const { data: known, error: readErr } = await db.from("payments").select("id").eq("order_id", orderId).maybeSingle();
  if (readErr) throw dbError(readErr);
  if (!known) throw new ApiError(404, "Payment not found.");

  const { amount } = await confirmCaptured(paymentId, orderId);
  const { data, error } = await db.rpc("jh_finalize_payment", {
    p_order: orderId,
    p_payment: paymentId,
    p_amount_paise: amount,
    p_otp: generateOtp(),
  });
  if (error) throw dbError(error);
  return data as FinalizeResult;
}
