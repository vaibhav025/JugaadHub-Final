import { json } from "@/lib/server/http";
import { razorpayConfigured, withdrawalsEnabled } from "@/lib/server/razorpay";
import { demoKycEnabled, demoWalletEnabled } from "@/lib/server/payments";

export const dynamic = "force-dynamic";

// Public feature flags so the UI only offers what the server will actually accept.
export async function GET() {
  return json({
    razorpay: razorpayConfigured(),
    withdrawals: withdrawalsEnabled(),
    demoWallet: demoWalletEnabled(),
    demoKyc: demoKycEnabled(),
  });
}
