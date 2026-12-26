"use client";

import { useState, useEffect } from "react";
import { ShieldCheck, CheckCircle2, Copy, Wallet, AlertCircle, Loader2, MessageSquareText, CreditCard, Lock } from "lucide-react";
import { useIdentity } from "@/lib/useIdentities";
import { useApp } from "@/context/AppContext";
import { supabase } from "@/lib/supabaseClient";
import { useRouter } from "next/navigation";
import Modal from "@/components/ui/Modal";
import EscrowTimeline from "@/components/ui/EscrowTimeline";
import { api, ApiRequestError, errorMessage, useServerConfig } from "@/lib/api";
import { payWithRazorpay } from "@/lib/razorpayCheckout";
import { DEFAULT_MAX_DAYS, DISPUTE_WINDOW_HOURS, LATE_GRACE_HOURS, PLATFORM_FEE, minOfferFor, quote, depositFor, COSTLY_ITEM_VALUE, type TrustLevel } from "@/lib/config";
import RentalCalendar, { CalendarLegend, DateBoxes, type DateSelection } from "@/components/ui/RentalCalendar";
import { addDays, daysBetween, daysLabel, firstFree, isFree, longDay, rangeLabel, today } from "@/lib/dates";
import { useNow } from "@/lib/useNow";

type FlowState = "confirm" | "processing" | "success" | "otp";

export default function CheckoutModal() {
  const { user, checkoutItem, setCheckoutItem, showToast, sendMessage, refreshItems, items, rentalDates } = useApp();
  const now = useNow();
  const owner = useIdentity(checkoutItem?.owner_id, !!user);
  const item = checkoutItem;
  const router = useRouter();
  const config = useServerConfig();

  const [flow, setFlow] = useState<FlowState>("confirm");
  // null until the renter picks a method themselves; until then we use the one that can actually pay
  const [pickedMethod, setMethod] = useState<"wallet" | "razorpay" | null>(null);
  const [dates, setDates] = useState<DateSelection>({ start: null, end: null });
  const [showCalendar, setShowCalendar] = useState(false);
  const [level, setLevel] = useState<TrustLevel>("ok");
  const [otp, setOtp] = useState("");
  const [renterBalance, setRenterBalance] = useState<number>(0);
  const [balanceLoaded, setBalanceLoaded] = useState(false);

  // 🔥 NEGOTIATION STATES
  const [isNegotiating, setIsNegotiating] = useState(false);
  const [offeredRent, setOfferedRent] = useState<number>(0);

  // Reset the flow whenever a different item is opened (adjusting state during render)
  const booked = items.find((i) => i.id === item?.id)?.booked ?? item?.booked;
  const maxAllowedDays = item?.max_days || DEFAULT_MAX_DAYS;
  const [prevItem, setPrevItem] = useState<typeof item>(null);
  if (item !== prevItem) {
    setPrevItem(item);
    if (item) {
      setFlow("confirm");
      setMethod(null);
      // The dates chosen above the listings if they work for this item, otherwise its first free day
      const wanted = rentalDates && daysBetween(rentalDates.start, rentalDates.end) <= maxAllowedDays && isFree(booked, rentalDates.start, rentalDates.end) ? rentalDates : null;
      const free = wanted ? null : firstFree(booked, 1, today(now));
      setDates(wanted ?? { start: free, end: free && addDays(free, 1) });
      setShowCalendar(false);
      setOtp("");
      setIsNegotiating(false);
      setOfferedRent(item.dailyRent);
    }
  }

  // Booked days may have changed since the page loaded, and low-rated renters pay more for costly items
  const itemId = item?.id;
  useEffect(() => {
    if (!user || !itemId) return;
    void refreshItems();
    api<{ level: TrustLevel }>("/api/account/limits").then((r) => setLevel(r.level), () => setLevel("ok"));
  }, [user, itemId, refreshItems]);

  // Wallet balance is private: read through a function that only returns the caller's own balance
  useEffect(() => {
    const fetchBalance = async () => {
      if (user && item) {
        setBalanceLoaded(false);
        const { data } = await supabase.rpc("jh_my_wallet_balance");
        setRenterBalance(Number(data) || 0);
        setBalanceLoaded(true);
      }
    };
    fetchBalance();
  }, [user, item]);

  const days = dates.start && dates.end ? daysBetween(dates.start, dates.end) : 0;
  // Someone else may have booked these days while this was open
  const clash = !!dates.start && !!dates.end && !isFree(booked, dates.start, dates.end);
  const costly = (item?.item_value ?? 0) >= COSTLY_ITEM_VALUE;
  const blocked = costly && level === "blocked";
  const deposit = item ? depositFor(item, level) : 0;
  const ready = days > 0 && !clash && !blocked;
  const activeRent = isNegotiating ? offeredRent : item?.dailyRent ?? 0;
  const { rent: totalRent, total: totalBlocked } = quote(activeRent, days, deposit);

  // Display-only check; the server re-checks the balance atomically when debiting
  const hasInsufficientBalance = renterBalance < totalBlocked;
  const razorpayAvailable = !!config?.razorpay;
  // A first-time renter has ₹0 in the wallet — don't open checkout on a blocked button
  const method = pickedMethod ?? (balanceLoaded && hasInsufficientBalance && razorpayAvailable ? "razorpay" : "wallet");
  const isWalletLow = method === "wallet" && hasInsufficientBalance && !isNegotiating;

  if (!item) return null;

  const period = dates.start && dates.end ? `${rangeLabel(dates.start, dates.end)} (${daysLabel(days)})` : "";

  const notifyOwnerOfBooking = (paidVia: string) =>
    sendMessage(
      `🚀 NEW BOOKING: ${item.title}\nDates: ${period}\nPaid via: ${paidVia}\n\nThe renter will share a 4-digit handover OTP when you meet. Verify it from your Wallet page before handing over the item. Set a time and place to meet there too.`,
      item.owner_id!
    ).catch(() => {});

  // The listing changed under us: reload the catalogue so the renter sees the current price
  const handleBookingError = (err: unknown) => {
    showToast({ message: errorMessage(err, "Payment failed."), type: "error" });
    const code = err instanceof ApiRequestError ? err.code || "" : "";
    if (["ITEM_UNAVAILABLE", "DATES_PASSED", "INVALID_DATES"].includes(code)) {
      void refreshItems(); // the calendar then shows the newly booked days
      setShowCalendar(true);
      setFlow("confirm");
    } else if (["PRICE_CHANGED", "ITEM_NOT_FOUND"].includes(code)) {
      void refreshItems();
      setCheckoutItem(null);
    } else setFlow("confirm");
  };

  const handleProceed = async () => {
    if (!user || !item.owner_id) {
      showToast({ message: "User info missing. Please log in again.", type: "error" });
      return;
    }

    if (!ready || !dates.start) return;
    const startDate = dates.start;

    // 🔥 IF NEGOTIATING -> SEND OFFER TO OWNER (validated & priced on the server)
    if (isNegotiating) {
      setFlow("processing");
      try {
        const res = await api<{ totalAmount: number }>("/api/offers", {
          body: { itemId: item.id, days, startDate, offeredPrice: offeredRent },
        });
        const offerMsg = `🤝 NEW OFFER: ${item.title}\nDates: ${period}\n\nMy Offer: ₹${offeredRent}/day (Original: ₹${item.dailyRent})\nTotal: ₹${res.totalAmount}\n\nCan we finalize this? Please review my offer!`;
        await sendMessage(offerMsg, item.owner_id);

        showToast({ message: "Offer Sent Successfully!", type: "success" });
        setCheckoutItem(null);
        router.push(`/chat?newUserId=${item.owner_id}&newUserName=${encodeURIComponent(owner?.name || "Owner")}`);
      } catch (err) {
        handleBookingError(err);
      }
      return;
    }

    if (method === "wallet") {
      if (isWalletLow) {
        showToast({ message: "Insufficient Wallet Balance!", type: "error" });
        return;
      }
      setFlow("processing");
      try {
        const res = await api<{ otp: string }>("/api/rentals/checkout", { body: { itemId: item.id, days, startDate, expectedTotal: totalBlocked } });
        await notifyOwnerOfBooking("WALLET");
        showSuccess(res.otp);
      } catch (err) {
        handleBookingError(err);
      }
      return;
    }

    // Razorpay: server creates the order and verifies the signature before booking
    setFlow("processing");
    try {
      const result = await payWithRazorpay(
        { kind: "checkout", itemId: item.id, days, startDate, expectedTotal: totalBlocked },
        { name: user.name, email: user.email }
      );
      if (result.status === "finalize_failed") {
        showToast({
          message: result.creditedToWallet
            ? `Payment received, but ${result.errorCode === "PRICE_CHANGED" ? "the price had just changed" : "this item could no longer be booked"}. ₹${result.creditedToWallet} has been added to your wallet.`
            : "Payment received, but the booking couldn't be completed. Please contact support.",
          type: "info",
        });
        setCheckoutItem(null);
        return;
      }
      let code = result.otp;
      if (!code && result.rentalId) {
        const { data } = await supabase.rpc("jh_my_rental_otp", { p_rental: result.rentalId });
        code = data ? String(data) : undefined;
      }
      await notifyOwnerOfBooking("RAZORPAY");
      showSuccess(code || "");
    } catch (err) {
      const cancelled = err instanceof Error && err.message === "cancelled";
      if (cancelled) {
        showToast({ message: "Payment cancelled. No money was taken.", type: "info" });
        setFlow("confirm");
      } else handleBookingError(err);
    }
  };

  const showSuccess = (code: string) => {
    setOtp(code);
    setFlow("success");
    setTimeout(() => setFlow("otp"), 1500);
  };

  const close = () => {
    setCheckoutItem(null);
    // The item is now booked: refresh its badge without throwing away the page
    if (flow === "otp" || flow === "success") void refreshItems();
  };

  const minOfferLimit = minOfferFor(item.dailyRent);

  const handleGoToMessages = () => {
    setCheckoutItem(null);
    const ownerName = owner?.name || "Owner";
    router.push(`/chat?newUserId=${item.owner_id}&newUserName=${encodeURIComponent(ownerName)}`);
  };

  const copyOtp = () => {
    navigator.clipboard.writeText(otp).then(() => showToast({ message: "OTP copied to clipboard!", type: "success" }));
  };

  const modalTitle = flow === "otp" ? "Rental Confirmed" : isNegotiating ? "Make an Offer" : "Confirm Rental";

  return (
    <Modal title={modalTitle} icon={<ShieldCheck className="h-4 w-4" />} onClose={close} locked={flow === "processing"}>
      {flow === "confirm" && (
        <div className="space-y-4">
          {/* Item summary */}
          <div className="surface-muted flex gap-4 rounded-xl p-3">
            <img src={item.image} alt={item.title} className="h-16 w-20 shrink-0 rounded-lg object-cover" />
            <div className="min-w-0">
              <p className="line-clamp-2 text-sm font-semibold text-foreground">{item.title}</p>
              <p className={`mt-1 text-base font-bold ${isNegotiating ? "text-muted-foreground line-through" : "text-foreground"}`}>
                ₹{item.dailyRent}
                <span className="text-xs font-medium text-muted-foreground">/day</span>
              </p>
            </div>
          </div>

          {/* Dates */}
          <div className="space-y-3">
            <DateBoxes value={dates} format={longDay} />
            {clash && <p role="alert" className="text-xs font-medium text-destructive-text">Someone just booked these days. Pick other dates.</p>}
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs text-muted-foreground">
                {days ? `You pay for ${daysLabel(days)}. Return it by the end of ${longDay(dates.end!)}.` : `Up to ${daysLabel(maxAllowedDays)}.`}
              </p>
              <button type="button" onClick={() => setShowCalendar(!showCalendar)} aria-expanded={showCalendar} className="btn-outline shrink-0 px-3 py-2 text-xs">
                {showCalendar ? "Hide calendar" : "Change dates"}
              </button>
            </div>
            {showCalendar && (
              <div className="surface space-y-3 p-3">
                <CalendarLegend />
                <div className="max-h-80 overflow-y-auto overscroll-contain px-0.5 py-1">
                  <RentalCalendar value={dates} onChange={setDates} today={today(now)} booked={booked} maxDays={maxAllowedDays} />
                </div>
              </div>
            )}
          </div>

          {/* 🔥 NEGOTIATION SLIDER */}
          {minOfferLimit < item.dailyRent && (
          <div className={`overflow-hidden rounded-xl border transition-colors ${isNegotiating ? "border-primary/40 bg-secondary" : "border-border bg-card"}`}>
            <button
              onClick={() => { setIsNegotiating(!isNegotiating); setOfferedRent(item.dailyRent); }}
              aria-expanded={isNegotiating}
              className="flex w-full items-center justify-between px-4 py-3 text-sm font-semibold text-foreground transition-colors hover:bg-muted"
            >
              <span className="flex items-center gap-2"><MessageSquareText className="h-4 w-4 text-primary" /> Negotiate Price</span>
              <span className="text-xs text-muted-foreground">{isNegotiating ? "Cancel" : "Offer your price"}</span>
            </button>

            {isNegotiating && (
              <div className="border-t border-border p-4">
                <div className="mb-3 flex items-end justify-between">
                  <label htmlFor="offer-range" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Your Offer</label>
                  <span className="font-display text-2xl font-bold text-foreground">₹{offeredRent}<span className="font-sans text-sm text-muted-foreground">/day</span></span>
                </div>
                <input
                  id="offer-range"
                  type="range"
                  min={minOfferLimit}
                  max={item.dailyRent}
                  step="1"
                  value={offeredRent}
                  onChange={(e) => setOfferedRent(Number(e.target.value))}
                  className="h-2 w-full cursor-pointer appearance-none rounded-lg bg-muted accent-primary"
                />
                <div className="mt-1 flex justify-between text-[11px] font-medium tabular-nums text-muted-foreground">
                  <span>₹{minOfferLimit}</span>
                  <span>₹{item.dailyRent}</span>
                </div>
              </div>
            )}
          </div>
          )}

          {/* 🔥 DETAILED BILL BREAKDOWN */}
          <dl className="surface-muted space-y-2 rounded-xl p-4 text-sm">
            <div className="flex justify-between text-muted-foreground">
              <dt>Rent (₹{activeRent} × {daysLabel(days)})</dt>
              <dd className="font-medium text-foreground">₹{totalRent.toLocaleString()}</dd>
            </div>
            <div className="flex items-center justify-between text-muted-foreground">
              <dt className="flex items-center gap-1.5">
                Security Deposit
                <span className="chip border-primary/30 bg-secondary px-1.5 py-0.5 text-secondary-foreground">
                  <Lock className="h-2.5 w-2.5" /> Held · Refundable
                </span>
              </dt>
              <dd className="font-medium text-foreground">₹{deposit.toLocaleString()}</dd>
            </div>
            <div className="flex justify-between text-muted-foreground">
              <dt>Platform Fee</dt>
              <dd className="font-medium text-foreground">₹{PLATFORM_FEE.toLocaleString()}</dd>
            </div>
            <div className="mt-2 flex items-center justify-between border-t border-border pt-3">
              <dt className="font-semibold text-foreground">{isNegotiating ? "Total Proposed" : "Total Payable"}</dt>
              <dd className="font-display text-xl font-bold text-foreground">₹{totalBlocked.toLocaleString()}</dd>
            </div>
          </dl>

          {/* 🔥 PAYMENT METHODS (not needed when sending an offer — payment happens after acceptance) */}
          {!isNegotiating && (
          <div role="radiogroup" aria-label="Payment method" className="grid grid-cols-2 gap-3">
            {([
              { id: "wallet", label: "Wallet", icon: Wallet, sub: `Bal: ₹${renterBalance.toLocaleString()}` },
              { id: "razorpay", label: "Razorpay", icon: CreditCard, sub: razorpayAvailable ? "UPI · Cards · Netbanking" : "Unavailable right now" },
            ] as const).map((m) => {
              const selected = method === m.id;
              const Icon = m.icon;
              const disabled = m.id === "razorpay" && !razorpayAvailable;
              return (
                <button
                  key={m.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  disabled={disabled}
                  onClick={() => {
                    setMethod(m.id);
                  }}
                  className={`flex flex-col items-center justify-center gap-1 rounded-xl border p-3 transition-all duration-200 disabled:cursor-not-allowed disabled:opacity-50 ${
                    selected ? "border-primary bg-secondary text-secondary-foreground ring-2 ring-primary/20" : "border-border bg-card hover:border-primary/40 hover:bg-muted"
                  }`}
                >
                  <Icon className={`h-5 w-5 ${selected ? "text-primary" : "text-muted-foreground"}`} />
                  <span className="text-[11px] font-bold uppercase tracking-wider text-foreground">{m.label}</span>
                  <span className={`text-[11px] font-medium tabular-nums ${m.id === "wallet" && hasInsufficientBalance ? "text-destructive-text" : "text-muted-foreground"}`}>{m.sub}</span>
                </button>
              );
            })}
          </div>
          )}

          {costly && level !== "ok" && (
            <p role="alert" className="flex items-start gap-2 rounded-lg border border-warning/40 bg-warning/15 px-3 py-2 text-xs font-medium text-warning-foreground">
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden />
              {blocked
                ? `Your rating or past disputes stop you from renting items worth ₹${COSTLY_ITEM_VALUE.toLocaleString()} or more. You can ask an admin to review this from your Wallet page.`
                : "The deposit is doubled for this item because of your rating. It is still refundable."}
            </p>
          )}

          {isWalletLow && ready && (
            <p role="alert" className="flex items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs font-medium text-destructive-text">
              <AlertCircle className="h-4 w-4 shrink-0" />
              Wallet balance is ₹{(totalBlocked - renterBalance).toLocaleString()} short.{razorpayAvailable ? " Top up or pay via Razorpay." : " Top up your wallet to continue."}
            </p>
          )}

          {/* 🔥 DYNAMIC MAIN BUTTON */}
          <button
            onClick={handleProceed}
            disabled={isWalletLow || !ready}
            className="btn-primary w-full rounded-xl py-3.5 text-base"
          >
            {ready && !isNegotiating && !isWalletLow && <Lock className="h-4 w-4" />}
            {blocked ? "You can't rent this item" : clash ? "Pick other dates" : !days ? "Pick your dates" : isWalletLow ? "Low Wallet Balance" : isNegotiating ? "Send Offer to Owner" : method === "wallet" ? `Pay ₹${totalBlocked.toLocaleString()} from Wallet` : "Pay via Razorpay"}
          </button>
          {/* What happens next — the handover mechanism, before money moves */}
          <p className="flex items-start gap-2 text-pretty text-xs leading-relaxed text-muted-foreground">
            <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" aria-hidden />
            {isNegotiating ? (
              <span>The owner gets your offer in chat. If they accept, you have 24 hours to pay.</span>
            ) : (
              <span>
                Next, you get a 4-digit code. Give it to the owner only when you have the item in front of you. Cancel any time before that for a full
                refund. If you never collect it, you get the full amount back after the last day. Your deposit comes back when the owner confirms the return, or {DISPUTE_WINDOW_HOURS} hours after your return photo. Returning
                over {LATE_GRACE_HOURS} hours late costs one day&apos;s rent per late day.
              </span>
            )}
          </p>
        </div>
      )}

      {flow === "processing" && (
        <div className="flex flex-col items-center py-14 text-center" role="status">
          <div className="relative mb-5 flex h-16 w-16 items-center justify-center">
            <span className="absolute inset-0 animate-ping rounded-full bg-primary/20" />
            <Loader2 className="h-12 w-12 animate-spin text-primary" />
          </div>
          <h3 className="mb-1 font-display text-xl font-bold text-foreground">Processing…</h3>
          <p className="text-sm text-muted-foreground">Confirming your payment.</p>
        </div>
      )}

      {flow === "success" && (
        <div className="flex flex-col items-center py-14 text-center animate-scale-in" role="status">
          <div className="mb-4 flex h-20 w-20 items-center justify-center rounded-full border border-primary/30 bg-secondary">
            <CheckCircle2 className="h-10 w-10 text-primary" />
          </div>
          <h3 className="font-display text-2xl font-bold text-foreground">Success!</h3>
          <p className="mt-2 text-sm text-muted-foreground">Payment confirmed. Your deposit is held until the return.</p>
        </div>
      )}

      {flow === "otp" && (
        <div className="flex flex-col items-center space-y-5 text-center animate-slide-up">
          <EscrowTimeline stage={0} compact className="w-full" />

          <div>
            <h3 className="mb-1 font-display text-xl font-bold text-foreground">You&apos;re all set 🎉</h3>
            <p className="text-sm text-muted-foreground">Booked for {period}. Share this OTP with the owner when you meet to collect your gear.</p>
          </div>

          <div className="relative w-full rounded-2xl border border-primary/20 bg-secondary px-6 py-6">
            <p className="mb-3 text-xs font-semibold uppercase tracking-widest text-secondary-foreground">Handover OTP</p>
            <div className="flex items-center justify-center gap-3" aria-label={`OTP ${otp.split("").join(" ")}`}>
              {otp.split("").map((digit, i) => (
                <div key={i} className="surface-muted flex h-16 w-14 items-center justify-center rounded-xl font-mono text-4xl font-bold text-foreground">
                  {digit}
                </div>
              ))}
            </div>
            <button onClick={copyOtp} aria-label="Copy OTP" className="icon-btn absolute right-3 top-3 h-9 w-9 text-secondary-foreground">
              <Copy className="h-4 w-4" />
            </button>
          </div>

          <p className="text-xs text-muted-foreground">You can find this code again any time in your wallet.</p>

          <div className="grid w-full grid-cols-2 gap-3">
            <button
              onClick={() => {
                close();
                router.push("/wallet");
              }}
              className="btn-outline rounded-xl py-3.5"
            >
              Set a meeting
            </button>
            <button onClick={handleGoToMessages} className="btn-primary rounded-xl py-3.5">
              Message owner
            </button>
          </div>
        </div>
      )}
    </Modal>
  );
}
