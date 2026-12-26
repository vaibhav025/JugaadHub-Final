"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AlertTriangle, ArrowDownToLine, ArrowLeft, CalendarDays, History, PlusCircle, ShieldCheck, TrendingUp, Wallet } from "lucide-react";
import { useApp } from "@/context/AppContext";
import { supabase } from "@/lib/supabaseClient";
import { RENTAL_COLUMNS } from "@/lib/columns";
import { api, errorMessage, useServerConfig } from "@/lib/api";
import { LEDGER_LABELS, formatDue, moneyView, rentalTitle, type Rental } from "@/lib/rental";
import { identityLabel } from "@/lib/identity";
import { useIdentities } from "@/lib/useIdentities";
import { COSTLY_ITEM_VALUE, type TrustLevel } from "@/lib/config";
import { formatMeeting } from "@/lib/dates";
import { useNow } from "@/lib/useNow";
import AddMoneyModal from "@/components/AddMoneyModal";
import HandoverOtpModal from "@/components/HandoverOtpModal";
import LiveCameraProof from "@/components/LiveCameraProof";
import RentalActionModal, { type ModalAction } from "@/components/wallet/RentalActionModal";
import RentalCard, { type RentalAction } from "@/components/wallet/RentalCard";
import MeetingModal from "@/components/wallet/MeetingModal";
import MyCalendar from "@/components/wallet/MyCalendar";
import ReviewModal from "@/components/wallet/ReviewModal";
import WithdrawModal from "@/components/wallet/WithdrawModal";

interface LedgerRow {
  id: string;
  amount: number;
  balance_after: number;
  kind: string;
  created_at: string;
}
interface Withdrawal {
  id: string;
  amount: number;
  status: "pending" | "paid" | "rejected";
  reference: string | null;
  created_at: string;
}
interface WalletData {
  balance: number;
  rentals: Rental[];
  ledger: LedgerRow[];
  withdrawals: Withdrawal[];
  owed: number;
  /** Rentals this person already reviewed */
  reviewed: string[];
}

const MODAL_ACTIONS: RentalAction[] = ["cancel", "report", "extend", "confirm", "condition_bad", "pay_ext"];

export default function WalletPage() {
  const { user, authReady, showToast, sendMessage, setShowLoginModal, refreshItems, items } = useApp();
  const now = useNow();
  const canWithdraw = useServerConfig()?.withdrawals ?? false;
  const [data, setData] = useState<WalletData | null>(null);
  const [failed, setFailed] = useState(false);
  const [tab, setTab] = useState<"rentals" | "calendar" | "history">("rentals");
  const [showAddMoney, setShowAddMoney] = useState(false);
  const [showWithdraw, setShowWithdraw] = useState(false);
  const [payingDues, setPayingDues] = useState(false);
  const [camera, setCamera] = useState<{ id: string; type: "before" | "after" } | null>(null);
  const [otpRental, setOtpRental] = useState<Rental | null>(null);
  const [otps, setOtps] = useState<Record<string, string>>({});
  const [modal, setModal] = useState<{ action: ModalAction; rental: Rental } | null>(null);
  const [meeting, setMeeting] = useState<Rental | null>(null);
  const [review, setReview] = useState<Rental | null>(null);
  const [level, setLevel] = useState<TrustLevel>("ok");
  const [askedReview, setAskedReview] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Name + enrollment of the other party, from their verified email
  const identities = useIdentities((data?.rentals ?? []).flatMap((t) => [t.owner_id, t.renter_id]), !!user);
  const party = (id: string, fallback: string) => (identities[id] ? identityLabel(identities[id]) : fallback);

  const fetchData = useCallback(async () => {
    if (!user) return;
    // Balances aren't readable from the browser directly; this function returns only the caller's own
    const [balance, rentals, ledger, withdrawals, dues, reviews] = await Promise.all([
      supabase.rpc("jh_my_wallet_balance"),
      supabase.from("rentals").select(`${RENTAL_COLUMNS}, items(title)`).or(`owner_id.eq.${user.id},renter_id.eq.${user.id}`).order("created_at", { ascending: false }),
      supabase.from("wallet_transactions").select("id, amount, balance_after, kind, created_at").eq("user_id", user.id).order("created_at", { ascending: false }).limit(100),
      supabase.from("withdrawals").select("id, amount, status, reference, created_at").eq("user_id", user.id).order("created_at", { ascending: false }).limit(10),
      supabase.from("dues").select("remaining").eq("user_id", user.id).gt("remaining", 0),
      supabase.from("reviews").select("rental_id").eq("reviewer_id", user.id),
    ]);
    const error = balance.error || rentals.error || ledger.error || withdrawals.error || dues.error || reviews.error;
    if (error) {
      console.error("Wallet fetch error:", error.message);
      setFailed(true); // never show ₹0 when we simply don't know
      return;
    }
    setFailed(false);
    setData({
      balance: Number(balance.data) || 0,
      rentals: rentals.data as unknown as Rental[], // items(title) is an object at runtime, though inferred as an array
      ledger: ledger.data as LedgerRow[],
      withdrawals: withdrawals.data as Withdrawal[],
      owed: (dues.data as { remaining: number }[]).reduce((sum, d) => sum + d.remaining, 0),
      reviewed: (reviews.data as { rental_id: string }[]).map((r) => r.rental_id),
    });
  }, [user]);

  useEffect(() => {
    if (!user) return;
    const load = async () => {
      await fetchData();
      api<{ level: TrustLevel }>("/api/account/limits").then((r) => setLevel(r.level), () => {});
      // Refund deposits whose 48 hours are over without waiting for the daily job, then show the result
      await api("/api/wallet", { body: { action: "sync" } }).then(fetchData, () => {});
    };
    load();
  }, [user, fetchData]);

  const changed = () => {
    void fetchData();
    void refreshItems();
  };

  const quickAction = async (rental: Rental, body: object, done: string, message?: string) => {
    setBusyId(rental.id);
    try {
      await api(`/api/rentals/${rental.id}/actions`, { body });
      if (message) await sendMessage(message, rental.owner_id === user!.id ? rental.renter_id : rental.owner_id).catch(() => {});
      showToast({ message: done, type: "success" });
      changed();
    } catch (err) {
      showToast({ message: errorMessage(err), type: "error" });
    } finally {
      setBusyId(null);
    }
  };

  const onAction = async (action: RentalAction, r: Rental) => {
    if (MODAL_ACTIONS.includes(action)) return setModal({ action: action as ModalAction, rental: r });
    const isOwner = r.owner_id === user!.id;
    if (action === "meet") setMeeting(r);
    else if (action === "review") setReview(r);
    else if (action === "accept_meeting") {
      await quickAction(
        r,
        { action: "meeting", step: "accept", at: r.meet_at, place: r.meet_place },
        "Meeting set. It's in both calendars.",
        `✅ MEETING SET\n\n${rentalTitle(r)}\nWhen: ${formatMeeting(r.meet_at!)}\nWhere: ${r.meet_place}`
      );
    } else if (action === "proof") {
      // Owner handover: the renter's OTP first, then the camera
      if (isOwner && !r.otp_verified_at) setOtpRental(r);
      else setCamera({ id: r.id, type: isOwner ? "before" : "after" });
    } else if (action === "otp") {
      const { data: code, error } = await supabase.rpc("jh_my_rental_otp", { p_rental: r.id });
      if (error || !code) showToast({ message: "OTP isn't available for this rental.", type: "error" });
      else setOtps((m) => ({ ...m, [r.id]: String(code) }));
    } else if (action === "approve_ext") {
      await quickAction(r, { action: "extend", step: "approve" }, "Approved. The renter can pay now.", `✅ You can keep ${rentalTitle(r)} for ${r.ext_days} more day(s). Please pay for them on your Wallet page.`);
    } else if (action === "decline_ext") {
      await quickAction(r, { action: "extend", step: "decline" }, "Declined.", `Sorry, I need ${rentalTitle(r)} back on the original date.`);
    } else if (action === "condition_ok") {
      await quickAction(r, { action: "condition", ok: true }, "Saved.");
    }
  };

  const askForReview = async () => {
    try {
      await api("/api/account/requests", { body: { kind: "other", details: "[Rental limit] Please review my limit on costly items." } });
      setAskedReview(true);
      showToast({ message: "Sent. An admin will review it.", type: "success" });
    } catch (err) {
      showToast({ message: errorMessage(err), type: "error" });
    }
  };

  const payDues = async () => {
    setPayingDues(true);
    try {
      const { remaining } = await api<{ remaining: number }>("/api/wallet", { body: { action: "pay_dues" } });
      showToast(remaining ? { message: `₹${remaining} is still owed. Add money and try again.`, type: "info" } : { message: "Late fees paid. You can rent again.", type: "success" });
      await fetchData();
    } catch (err) {
      showToast({ message: errorMessage(err), type: "error" });
    } finally {
      setPayingDues(false);
    }
  };

  const mine = data?.rentals ?? [];
  const earned = user ? mine.filter((r) => r.owner_id === user.id).reduce((sum, r) => sum + Math.max(0, moneyView(r, true, now).amount || 0), 0) : 0;
  const held = user ? mine.filter((r) => r.renter_id === user.id && r.status === "active").reduce((sum, r) => sum + (r.deposit || 0), 0) : 0;
  const pendingOut = data?.withdrawals.find((w) => w.status === "pending");

  return (
    <div className="min-h-screen pb-28 md:pb-16">
      <div className="sticky top-0 z-10 px-3 pt-3 sm:px-4">
        <header className="surface-raised mx-auto flex max-w-3xl items-center gap-3 rounded-2xl px-3 py-2.5">
          <Link href="/" className="icon-btn" aria-label="Back to marketplace">
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <h1 className="font-display text-lg font-bold tracking-tight text-foreground">My Wallet</h1>
        </header>
      </div>

      <main id="main-content" className="mx-auto max-w-3xl space-y-6 px-4 py-6">
        {authReady && !user ? (
          <div className="surface p-8 text-center">
            <p className="font-semibold text-muted-foreground">Please login to view wallet.</p>
            <button onClick={() => setShowLoginModal(true)} className="btn-primary mt-4">Login</button>
          </div>
        ) : failed && !data ? (
          <div role="alert" className="surface p-8 text-center">
            <p className="font-semibold text-foreground">Couldn&apos;t load your wallet.</p>
            <p className="mt-1 text-sm text-muted-foreground">Your money is safe. Check your connection and try again.</p>
            <button onClick={fetchData} className="btn-primary mt-4">Try again</button>
          </div>
        ) : !data || !user ? (
          <div className="space-y-3" role="status" aria-live="polite">
            <span className="sr-only">Loading...</span>
            <div className="skeleton h-40 w-full" />
            <div className="skeleton h-24 w-full" />
            <div className="skeleton h-24 w-full" />
          </div>
        ) : (
          <>
            {data.owed > 0 && (
              <div role="alert" className="flex flex-wrap items-center gap-3 rounded-2xl border border-destructive/30 bg-destructive/10 p-4">
                <AlertTriangle className="h-5 w-5 shrink-0 text-destructive-text" aria-hidden />
                <p className="min-w-0 flex-1 text-sm text-destructive-text">
                  You owe <strong>₹{data.owed.toLocaleString()}</strong> in late fees. You can&apos;t rent or withdraw until it&apos;s paid.
                </p>
                <button onClick={data.balance >= 1 ? payDues : () => setShowAddMoney(true)} disabled={payingDues} className="btn-danger px-4 py-2 text-sm">
                  {data.balance >= 1 ? "Pay from wallet" : "Add money"}
                </button>
              </div>
            )}

            {level !== "ok" && (
              <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-warning/40 bg-warning/15 p-4">
                <AlertTriangle className="h-5 w-5 shrink-0 text-warning-foreground" aria-hidden />
                <p className="min-w-[12rem] flex-1 text-sm text-warning-foreground">
                  {level === "blocked"
                    ? `Because of your rating or past disputes, you can't rent items worth ₹${COSTLY_ITEM_VALUE.toLocaleString()} or more.`
                    : `Because of your rating, the deposit is doubled on items worth ₹${COSTLY_ITEM_VALUE.toLocaleString()} or more. Good reviews lift this.`}
                </p>
                <button onClick={askForReview} disabled={askedReview} className="btn-outline px-4 py-2 text-sm">
                  {askedReview ? "Review requested" : "Ask an admin to review"}
                </button>
              </div>
            )}

            <section className="surface relative overflow-hidden rounded-2xl border-primary/20 bg-secondary/60 p-6 sm:p-8">
              <div className="flex flex-col justify-between gap-6 sm:flex-row sm:items-end">
                <div>
                  <p className="mb-2 flex items-center gap-2 text-sm font-semibold text-secondary-foreground">
                    <Wallet className="h-4 w-4" aria-hidden /> Main Wallet Balance
                  </p>
                  <p className="mb-1 font-display text-5xl font-bold tracking-tight text-foreground">₹{data.balance.toLocaleString()}</p>
                  <p className="text-xs text-muted-foreground">
                    {pendingOut ? `₹${pendingOut.amount.toLocaleString()} withdrawal is being processed` : canWithdraw ? "Available for withdrawals or renting items" : "Available for renting items. Withdrawals open when online payments go live."}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  {canWithdraw && (
                    <button onClick={() => setShowWithdraw(true)} disabled={!!pendingOut} className="btn-outline flex-1 rounded-xl px-5 py-3 sm:flex-none">
                      <ArrowDownToLine className="h-4 w-4" aria-hidden /> Withdraw
                    </button>
                  )}
                  <button onClick={() => setShowAddMoney(true)} className="btn-primary flex-1 rounded-xl px-5 py-3 sm:flex-none">
                    <PlusCircle className="h-4 w-4" aria-hidden /> Add Funds
                  </button>
                </div>
              </div>
            </section>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="surface p-6">
                <p className="mb-2 flex items-center gap-2 text-sm font-semibold text-secondary-foreground">
                  <TrendingUp className="h-4 w-4" aria-hidden /> Lifetime Earnings
                </p>
                <p className="font-display text-3xl font-bold text-foreground">₹{earned.toLocaleString()}</p>
                <p className="text-xs text-muted-foreground">From lending your items</p>
              </div>
              <div className="surface border-primary/25 bg-primary/5 p-6">
                <p className="mb-2 flex items-center gap-2 text-sm font-semibold text-secondary-foreground">
                  <ShieldCheck className="h-4 w-4" aria-hidden /> Deposits Held
                </p>
                <p className="font-display text-3xl font-bold text-primary">₹{held.toLocaleString()}</p>
                <p className="text-xs text-muted-foreground">Your deposits on active rentals</p>
              </div>
            </div>

            <section>
              <div className="mb-4 flex flex-wrap gap-2" role="group" aria-label="Show">
                {(["rentals", "calendar", "history"] as const).map((t) => (
                  <button key={t} onClick={() => setTab(t)} aria-pressed={tab === t} className={`${tab === t ? "btn-primary" : "btn-outline"} px-4 py-2 text-sm`}>
                    {t === "rentals" ? "Rentals & offers" : t === "calendar" ? <><CalendarDays className="h-4 w-4" aria-hidden /> Calendar</> : <><History className="h-4 w-4" aria-hidden /> Money history</>}
                  </button>
                ))}
              </div>

              {tab === "calendar" ? (
                <MyCalendar
                  rentals={mine}
                  userId={user.id}
                  now={now}
                  party={(r) => (r.owner_id === user.id ? party(r.renter_id, r.renter_name || "Student") : party(r.owner_id, "Owner"))}
                />
              ) : tab === "rentals" ? (
                mine.length === 0 ? (
                  <p className="surface p-8 text-center text-muted-foreground">No rentals yet.</p>
                ) : (
                  <div className="space-y-3">
                    {mine.map((r) => {
                      const isOwner = r.owner_id === user.id;
                      return (
                        <RentalCard
                          key={r.id}
                          rental={r}
                          isOwner={isOwner}
                          otherParty={isOwner ? party(r.renter_id, r.renter_name || "Student") : party(r.owner_id, "Owner")}
                          now={now}
                          otp={otps[r.id]}
                          rating={identities[isOwner ? r.renter_id : r.owner_id]?.rating}
                          itemLate={!!items.find((i) => i.id === r.product_id)?.rental_state?.overdue}
                          reviewed={data.reviewed.includes(r.id)}
                          busy={busyId === r.id}
                          onAction={onAction}
                        />
                      );
                    })}
                  </div>
                )
              ) : (
                <div className="space-y-4">
                  {data.withdrawals.length > 0 && (
                    <ul className="surface divide-y divide-border" aria-label="Withdrawals">
                      {data.withdrawals.map((w) => (
                        <li key={w.id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                          <span className="min-w-0">
                            <span className="font-medium text-foreground">Withdrawal {w.status === "pending" ? "being processed" : w.status === "paid" ? "sent" : "rejected"}</span>
                            {w.reference && <span className="block truncate text-xs text-muted-foreground">{w.status === "paid" ? "Reference: " : ""}{w.reference}</span>}
                          </span>
                          <span className="shrink-0 font-semibold tabular-nums text-foreground">₹{w.amount.toLocaleString()}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                  {data.ledger.length === 0 ? (
                    <p className="surface p-8 text-center text-muted-foreground">No wallet activity yet.</p>
                  ) : (
                    <ul className="surface divide-y divide-border" aria-label="Wallet activity">
                      {data.ledger.map((t) => (
                        <li key={t.id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                          <span>
                            <span className="font-medium text-foreground">{LEDGER_LABELS[t.kind] || t.kind}</span>
                            <span className="block text-xs text-muted-foreground">{formatDue(t.created_at)} · balance ₹{Number(t.balance_after).toLocaleString()}</span>
                          </span>
                          <span className={`shrink-0 font-semibold tabular-nums ${t.amount >= 0 ? "text-primary" : "text-destructive-text"}`}>
                            {t.amount >= 0 ? "+" : "−"}₹{Math.abs(Number(t.amount)).toLocaleString()}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </section>
          </>
        )}
      </main>

      {showAddMoney && <AddMoneyModal onClose={() => setShowAddMoney(false)} onSuccess={fetchData} />}
      {showWithdraw && data && <WithdrawModal balance={data.balance} onClose={() => setShowWithdraw(false)} onDone={fetchData} />}
      {modal && user && (
        <RentalActionModal action={modal.action} rental={modal.rental} isOwner={modal.rental.owner_id === user.id} now={now} onClose={() => setModal(null)} onDone={changed} />
      )}
      {meeting && user && (
        <MeetingModal rental={meeting} otherId={meeting.owner_id === user.id ? meeting.renter_id : meeting.owner_id} now={now} onClose={() => setMeeting(null)} onDone={changed} />
      )}
      {review && user && (
        <ReviewModal
          rental={review}
          isOwner={review.owner_id === user.id}
          otherParty={review.owner_id === user.id ? party(review.renter_id, "the renter") : party(review.owner_id, "the owner")}
          onClose={() => setReview(null)}
          onDone={changed}
        />
      )}
      {otpRental && (
        <HandoverOtpModal
          rentalId={otpRental.id}
          itemName={rentalTitle(otpRental)}
          renterName={party(otpRental.renter_id, otpRental.renter_name || "Student")}
          onClose={() => {
            setOtpRental(null);
            void fetchData();
          }}
          onVerified={() => {
            setCamera({ id: otpRental.id, type: "before" });
            setOtpRental(null);
            void fetchData();
          }}
        />
      )}
      {camera && (
        <LiveCameraProof
          rentalId={camera.id}
          type={camera.type}
          onClose={() => setCamera(null)}
          onSuccess={() => {
            showToast({
              message: camera.type === "before" ? "Handover photo saved. The rent is now in your wallet." : "Return photo saved. Your deposit comes back when the owner confirms, or in 48 hours.",
              type: "success",
            });
            changed();
          }}
        />
      )}
    </div>
  );
}
