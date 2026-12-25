"use client";

import { useState } from "react";
import { ShieldCheck, CheckCircle2, Wallet, Info } from "lucide-react";
import { useApp } from "@/context/AppContext";
import Modal from "@/components/ui/Modal";
import { api, errorMessage, useServerConfig } from "@/lib/api";
import { payWithRazorpay } from "@/lib/razorpayCheckout";
import { TOPUP_MAX, TOPUP_MIN } from "@/lib/config";

type FlowState = "input" | "processing" | "success";

// Top-ups are credited only by the server: after a verified Razorpay payment, or — when
// DEMO_WALLET is enabled — as clearly labelled demo credit with no real money involved.
export default function AddMoneyModal({ onClose, onSuccess }: { onClose: () => void, onSuccess: () => void }) {
  const { user, showToast } = useApp();
  const config = useServerConfig();
  const [flow, setFlow] = useState<FlowState>("input");
  const [amount, setAmount] = useState<number | "">("");

  const mode: "razorpay" | "demo" | "unavailable" | "loading" =
    !config ? "loading" : config.razorpay ? "razorpay" : config.demoWallet ? "demo" : "unavailable";

  const valid = typeof amount === "number" && amount >= TOPUP_MIN && amount <= TOPUP_MAX && Number.isInteger(amount);

  const handleProceed = async () => {
    if (!user) return;
    if (!valid) {
      showToast({ message: `Enter a whole amount between ₹${TOPUP_MIN} and ₹${TOPUP_MAX.toLocaleString()}.`, type: "error" });
      return;
    }
    setFlow("processing");
    try {
      if (mode === "razorpay") {
        const result = await payWithRazorpay({ kind: "topup", amount: amount as number }, { name: user.name, email: user.email });
        if (result.status !== "paid") throw new Error("Payment received but couldn't be credited. Please contact support.");
      } else {
        await api("/api/wallet/demo", { body: { action: "topup", amount } });
      }
      setFlow("success");
      setTimeout(() => {
        onSuccess(); // Refresh parent page
        onClose();
      }, 2000);
    } catch (err) {
      const cancelled = err instanceof Error && err.message === "cancelled";
      showToast({ message: cancelled ? "Payment cancelled. No money was taken." : errorMessage(err, "Failed to add funds."), type: cancelled ? "info" : "error" });
      setFlow("input");
    }
  };

  return (
    <Modal
      title="Top-up Wallet"
      icon={<Wallet className="w-5 h-5" />}
      onClose={onClose}
      locked={flow === "processing"}
      size="sm"
    >
        {flow === "input" && mode === "unavailable" && (
          <div className="space-y-4 text-sm text-muted-foreground">
            <p className="flex gap-2 rounded-lg border border-border bg-muted px-3 py-3">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
              Wallet top-ups aren&apos;t available right now. You can still pay for rentals directly at checkout when online payments are enabled.
            </p>
            <button onClick={onClose} className="btn-outline w-full">Close</button>
          </div>
        )}

        {/* ── 1. INPUT STATE ── */}
        {flow === "input" && mode !== "unavailable" && (
          <div className="space-y-6">
            {mode === "demo" && (
              <p className="rounded-lg border border-warning/40 bg-warning/15 px-3 py-2 text-xs font-medium text-warning-foreground">
                Demo mode: this adds test credit only. No real money is charged.
              </p>
            )}
            <div>
              <label htmlFor="topup-amount" className="label">Enter Amount to Add</label>
              <div className="relative">
                <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-2xl font-black text-muted-foreground">₹</span>
                <input
                  id="topup-amount"
                  type="number"
                  inputMode="numeric"
                  min={TOPUP_MIN}
                  max={TOPUP_MAX}
                  value={amount}
                  onChange={(e) => setAmount(Number(e.target.value) || "")}
                  placeholder="0"
                  aria-describedby="topup-hint"
                  className="input-field pl-10 pr-4 py-4 rounded-xl font-black text-3xl text-foreground tabular-nums"
                />
              </div>
              <p id="topup-hint" className="mt-2 text-xs text-muted-foreground">
                Minimum ₹{TOPUP_MIN} · Maximum ₹{TOPUP_MAX.toLocaleString()}
              </p>
            </div>

            {/* Quick Select Buttons */}
            <div className="grid grid-cols-3 gap-2 sm:gap-3">
              {[500, 1000, 2000].map((val) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setAmount(val)}
                  aria-pressed={amount === val}
                  className={`btn border px-2 py-2 tabular-nums ${amount === val ? "border-primary bg-secondary text-secondary-foreground ring-2 ring-primary/20" : "border-border bg-card text-foreground hover:border-primary/40 hover:bg-muted"}`}
                >
                  +₹{val}
                </button>
              ))}
            </div>

            <button
              onClick={handleProceed}
              disabled={!valid || mode === "loading"}
              className="btn-primary w-full py-3.5 text-base rounded-xl"
            >
              <ShieldCheck className="w-5 h-5" />
              {mode === "demo" ? "Add Demo Credit" : "Pay Securely"}
            </button>
          </div>
        )}

        {/* ── 2. PROCESSING STATE ── */}
        {flow === "processing" && (
          <div role="status" aria-live="polite" className="py-12 flex flex-col items-center text-center">
            <div className="w-20 h-20 rounded-full surface-muted flex items-center justify-center mb-6 relative">
              <div className="absolute inset-0 border-4 border-border border-t-primary rounded-full animate-spin"></div>
              <Wallet className="w-8 h-8 text-primary animate-pulse" />
            </div>
            <h3 className="font-display text-xl font-bold text-foreground mb-2">Adding Funds...</h3>
            <p className="text-muted-foreground text-sm font-medium">Please wait while we confirm your payment.</p>
          </div>
        )}

        {/* ── 3. SUCCESS STATE ── */}
        {flow === "success" && (
          <div role="status" aria-live="polite" className="py-12 flex flex-col items-center text-center animate-scale-in">
            <div className="w-20 h-20 bg-secondary border border-primary/30 rounded-full flex items-center justify-center mb-4">
              <CheckCircle2 className="w-10 h-10 text-primary" />
            </div>
            <h3 className="font-display text-2xl font-bold text-foreground tabular-nums">₹{Number(amount).toLocaleString()} Added!</h3>
            <p className="text-sm text-muted-foreground mt-2 font-medium">Successfully credited to your wallet.</p>
          </div>
        )}
    </Modal>
  );
}
