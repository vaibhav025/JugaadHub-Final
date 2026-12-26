"use client";

import { useState, useEffect } from "react";
import { X, ShieldCheck, CheckCircle2, Wallet, CreditCard, Loader2, Copy } from "lucide-react";
import { supabase } from "@/lib/supabaseClient";
import { useApp } from "@/context/AppContext";
import EscrowTimeline from "@/components/ui/EscrowTimeline";
import { api, errorMessage, useServerConfig } from "@/lib/api";
import { payWithRazorpay } from "@/lib/razorpayCheckout";
import { PLATFORM_FEE, quote } from "@/lib/config";
import { rangeLabel } from "@/lib/dates";
import type { OfferRental } from "@/components/OwnerOfferModal";

export default function FinalPaymentModal({ rental, onClose }: { rental: OfferRental, onClose: () => void }) {
  const { showToast, sendMessage, user } = useApp();
  
  const [step, setStep] = useState<"pay" | "processing" | "success" | "otp">("pay");
  const [method, setMethod] = useState<"wallet" | "razorpay">("wallet");
  const [otp, setOtp] = useState("");
  const [renterBalance, setRenterBalance] = useState<number>(0);

  const item = rental.items; // rental itself has no title, so fall through to product_name
  const platformFee = PLATFORM_FEE;
  const deposit = rental.deposit || 0;

  const { rent: exactTotalRent, total: exactTotalPayable } = quote(rental.offered_price, rental.rental_days, deposit);

  const config = useServerConfig();
  const razorpayAvailable = !!config?.razorpay;

  // Own balance only, via a function that returns the caller's balance (display only — the server re-checks)
  useEffect(() => {
    const fetchBalance = async () => {
      if (user) {
        const { data } = await supabase.rpc("jh_my_wallet_balance");
        setRenterBalance(Number(data) || 0);
      }
    };
    fetchBalance();
  }, [user]);

  const hasInsufficientBalance = renterBalance < exactTotalPayable;
  const isWalletLow = method === "wallet" && hasInsufficientBalance;

  // "Decide later": remembered across refreshes so the reminder doesn't pop up on every visit.
  // The owner's chat message keeps a pay link (/chat?pay=…) that reopens it.
  const handleDismiss = () => {
    try {
      localStorage.setItem(`dismissed_pay_${rental.id}`, "1");
    } catch {}
    onClose();
  };

  const [confirmDecline, setConfirmDecline] = useState(false);
  const [declining, setDeclining] = useState(false);
  const handleDecline = async () => {
    if (!confirmDecline) return setConfirmDecline(true);
    setDeclining(true);
    try {
      await api(`/api/offers/${rental.id}/respond`, { body: { action: "reject" } });
      await sendMessage(`❌ OFFER DECLINED: I've decided not to go ahead with ${title}. No payment was made.`, rental.owner_id).catch(() => {});
      showToast({ message: "Offer declined. It won't show up again.", type: "success" });
      onClose();
    } catch (err) {
      showToast({ message: errorMessage(err, "Couldn't decline this offer. Try again."), type: "error" });
      setConfirmDecline(false);
    } finally {
      setDeclining(false);
    }
  };

  const title = item?.title || rental.product_name || "Item";

  const onPaid = async (code: string, via: string) => {
    await sendMessage(
      `✅ OFFER PAYMENT DONE!

I have paid ₹${exactTotalPayable} for ${title} via ${via}. I'll share the 4-digit handover OTP when we meet — please verify it from your Wallet page. We can set a time and place there too.`,
      rental.owner_id
    ).catch(() => {});
    if (code) showToast({ message: `🎉 Payment Success! Handover OTP: ${code}`, type: "success" });
    setOtp(code);
    setStep("success");
    setTimeout(() => { setStep("otp"); }, 1500);
  };

  // Amounts are recomputed and charged on the server from the agreed offer
  const handleFinalPaymentClick = async () => {
    if (isWalletLow) {
      showToast({ message: "Insufficient Wallet Balance!", type: "error" });
      return;
    }
    setStep("processing");
    try {
      if (method === "wallet") {
        const res = await api<{ otp: string }>(`/api/offers/${rental.id}/pay`, { body: { expectedTotal: exactTotalPayable } });
        await onPaid(res.otp, "WALLET");
        return;
      }
      const result = await payWithRazorpay({ kind: "offer", rentalId: rental.id }, { name: user?.name, email: user?.email });
      if (result.status === "finalize_failed") {
        showToast({
          message: result.creditedToWallet
            ? `Payment received, but the item is no longer available. ₹${result.creditedToWallet} has been added to your wallet.`
            : "Payment received, but the booking couldn't be completed. Please contact support.",
          type: "info",
        });
        onClose();
        return;
      }
      let code = result.otp;
      if (!code && result.rentalId) {
        const { data } = await supabase.rpc("jh_my_rental_otp", { p_rental: result.rentalId });
        code = data ? String(data) : undefined;
      }
      await onPaid(code || "", "RAZORPAY");
    } catch (err) {
      const cancelled = err instanceof Error && err.message === "cancelled";
      showToast({ message: cancelled ? "Payment cancelled. No money was taken." : errorMessage(err, "Payment failed"), type: cancelled ? "info" : "error" });
      setStep("pay");
    }
  };

  return (
    <div className="overlay z-[110] flex items-end justify-center animate-fade-in sm:items-center sm:p-4" onClick={(e) => { if (e.target === e.currentTarget && step === "pay") handleDismiss(); }}>
      <div role="dialog" aria-modal="true" aria-label="Final Payment" className="surface-raised relative flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-2xl animate-slide-up sm:max-w-sm sm:rounded-2xl">

        <div className="flex items-center justify-between gap-3 border-b divider px-5 py-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-secondary text-secondary-foreground">
              <ShieldCheck className="w-4 h-4" />
            </span>
            <span className="font-display text-base font-bold tracking-tight text-foreground">Final Payment</span>
          </div>
          {step !== "processing" && (
            <button onClick={handleDismiss} className="icon-btn -mr-2" aria-label="Close dialog">
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        <div className="flex-1 overflow-y-auto p-5 sm:p-6">
          {step === "pay" && (
            <>
              <div className="text-center mb-5">
                <p className="label mb-1 tracking-widest">Agreed Price Total</p>
                <h2 className="font-display text-4xl font-bold tracking-tight text-foreground">₹{exactTotalPayable}</h2>
                {rental.start_date && rental.end_date && <p className="mt-1 text-sm text-muted-foreground">{title}, {rangeLabel(rental.start_date, rental.end_date)}</p>}
              </div>

              <div className="surface-muted rounded-xl p-4 space-y-2 text-sm mb-6">
                <div className="flex justify-between gap-3 text-muted-foreground font-medium">
                  <span>Rent ({rental.rental_days} {rental.rental_days === 1 ? "day" : "days"} @ ₹{rental.offered_price})</span>
                  <span className="font-bold text-foreground">₹{exactTotalRent}</span>
                </div>
                <div className="flex justify-between gap-3 text-muted-foreground font-medium">
                  <span>Platform Fee</span>
                  <span className="font-bold text-foreground">₹{platformFee}</span>
                </div>
                <div className="flex justify-between gap-3 text-muted-foreground font-medium items-center">
                  <span>Security Deposit <span className="chip ml-1.5 border-primary/30 bg-secondary px-1.5 py-0.5 text-[9px] uppercase text-secondary-foreground">Refundable</span></span>
                  <span className="font-bold text-foreground">₹{deposit}</span>
                </div>
                <div className="border-t divider pt-3 mt-3 flex justify-between items-center">
                  <span className="font-bold text-foreground text-sm uppercase tracking-wide">Total Payable</span>
                  <span className="font-black text-primary text-lg">₹{exactTotalPayable}</span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 mb-6">
                <button onClick={() => setMethod("wallet")} aria-pressed={method === "wallet"} className={`p-4 rounded-xl border flex flex-col items-center gap-1 transition-all duration-200 ${method==='wallet' ? 'border-primary bg-secondary ring-2 ring-primary/20' : 'border-border bg-card hover:border-primary/40 hover:bg-muted'}`}>
                  <Wallet className={`w-6 h-6 ${method==='wallet' ? 'text-primary' : 'text-muted-foreground'}`} />
                  <div className="flex flex-col items-center">
                    <span className={`text-[10px] font-black tracking-wider ${method==='wallet' ? 'text-secondary-foreground' : 'text-muted-foreground'}`}>WALLET</span>
                    <span className={`text-[10px] font-bold mt-0.5 ${hasInsufficientBalance ? 'text-destructive-text' : 'text-muted-foreground'}`}>
                      Bal: ₹{renterBalance.toLocaleString()}
                    </span>
                  </div>
                </button>
                <button type="button" onClick={() => setMethod("razorpay")} disabled={!razorpayAvailable} title={razorpayAvailable ? undefined : "Online payments are unavailable right now"} aria-pressed={method === "razorpay"} className={`disabled:cursor-not-allowed disabled:opacity-50 p-4 rounded-xl border flex flex-col items-center gap-1 transition-all duration-200 ${method==='razorpay' ? 'border-primary bg-secondary ring-2 ring-primary/20' : 'border-border bg-card hover:border-primary/40 hover:bg-muted'}`}>
                  <CreditCard className={`w-6 h-6 ${method==='razorpay' ? 'text-primary' : 'text-muted-foreground'}`} />
                  <span className={`text-[10px] font-black tracking-wider mt-1 ${method==='razorpay' ? 'text-secondary-foreground' : 'text-muted-foreground'}`}>RAZORPAY</span>
                </button>
              </div>

              <button
                onClick={handleFinalPaymentClick}
                disabled={isWalletLow}
                className={`w-full py-3.5 text-base ${isWalletLow ? 'btn-danger disabled:opacity-100' : 'btn-primary'}`}
              >
                {isWalletLow ? "Low Wallet Balance" : method === "wallet" ? "Pay & Get OTP" : "Pay via Razorpay"}
              </button>

              <div className="mt-3 flex items-center justify-between gap-2">
                <button type="button" onClick={handleDismiss} disabled={declining} className="btn-ghost px-3 py-2 text-sm">
                  Decide later
                </button>
                <button
                  type="button"
                  onClick={handleDecline}
                  onBlur={() => !declining && setConfirmDecline(false)}
                  disabled={declining}
                  className={confirmDecline ? "btn-danger px-3 py-2 text-sm" : "btn-ghost px-3 py-2 text-sm text-destructive-text"}
                >
                  {declining ? "Declining…" : confirmDecline ? "Tap again to decline" : "Decline offer"}
                </button>
              </div>
            </>
          )}

          {step === "processing" && (
            <div className="py-10 text-center" role="status" aria-live="polite">
              <Loader2 className="w-12 h-12 animate-spin mx-auto text-primary" />
              <p className="mt-4 font-bold text-foreground">Securing Payment...</p>
            </div>
          )}

          {step === "success" && (
            <div className="py-10 text-center text-primary animate-scale-in" role="status" aria-live="polite">
              <span className="mx-auto flex h-20 w-20 items-center justify-center rounded-full border border-primary/30 bg-secondary">
                <CheckCircle2 className="w-12 h-12" />
              </span>
              <h3 className="font-display text-xl font-bold mt-4 text-foreground">Payment Success!</h3>
            </div>
          )}

          {step === "otp" && (
            <div className="py-2 flex flex-col items-center text-center animate-slide-up">
              <h3 className="font-display text-xl font-bold text-foreground mb-1">Rental Confirmed! 🎉</h3>
              <p className="text-muted-foreground text-xs font-medium mb-5">Share this OTP with the owner when you meet to collect the gear. Set a time and place on your Wallet page.</p>

              <div className="relative mb-5 w-full rounded-2xl border border-primary/25 bg-secondary px-5 py-6">
                <p className="text-[10px] text-secondary-foreground mb-3 uppercase tracking-widest font-bold">Handover OTP</p>
                <div className="flex items-center justify-center gap-2.5">
                  {otp.split("").map((digit, i) => (
                    <div key={i} className="w-12 h-14 rounded-lg border border-input bg-background shadow-xs flex items-center justify-center font-mono text-3xl font-black text-foreground">
                      {digit}
                    </div>
                  ))}
                </div>
                <button onClick={() => navigator.clipboard.writeText(otp).then(() => showToast({ message: "OTP copied!", type: "success" }))} className="icon-btn absolute top-2 right-2 h-9 w-9 text-secondary-foreground" aria-label="Copy OTP">
                  <Copy className="w-4 h-4" />
                </button>
              </div>

              <EscrowTimeline stage={0} compact className="mb-5 w-full" />

              <button
                onClick={() => { handleDismiss(); window.location.reload(); }}
                className="btn-outline w-full py-3"
              >
                Done & Go to Chat
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
