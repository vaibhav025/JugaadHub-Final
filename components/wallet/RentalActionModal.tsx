"use client";

import { useState } from "react";
import Modal from "@/components/ui/Modal";
import { api, errorMessage } from "@/lib/api";
import { useApp } from "@/context/AppContext";
import { lateFee, perDay, rentalTitle, type Rental } from "@/lib/rental";
import type { RentalAction } from "./RentalCard";

export type ModalAction = Extract<RentalAction, "cancel" | "report" | "extend" | "confirm" | "condition_bad" | "pay_ext">;

interface Props {
  action: ModalAction;
  rental: Rental;
  isOwner: boolean;
  now: number;
  onClose: () => void;
  onDone: () => void;
}

/** Explains what will happen to the money, collects any details, then does it. */
export default function RentalActionModal({ action, rental: r, isOwner, now, onClose, onDone }: Props) {
  const { showToast, sendMessage } = useApp();
  const [text, setText] = useState("");
  const [days, setDays] = useState(1);
  const [busy, setBusy] = useState(false);
  const name = rentalTitle(r);
  const other = isOwner ? r.renter_id : r.owner_id;
  const deposit = r.deposit || 0;
  const fee = lateFee(r, now);
  const url = `/api/rentals/${r.id}/actions`;

  const views: Record<ModalAction, { title: string; body: string; submit: string; danger?: boolean; placeholder?: string; done: string; message: string; run: () => Promise<unknown> }> = {
    cancel: {
      title: "Cancel this booking?",
      body: `The renter gets the full ₹${r.total_amount.toLocaleString()} back in their wallet, including the platform fee. This can't be undone.`,
      submit: "Cancel booking",
      danger: true,
      done: "Booking cancelled and refunded.",
      message: `❌ BOOKING CANCELLED\n\nI've cancelled the booking for ${name}. The full amount has been refunded to the renter's wallet.`,
      run: () => api(url, { body: { action: "cancel" } }),
    },
    report: {
      title: "Report a problem",
      body: "An admin will look at the photos and what you write, then decide how the money is split. The deposit stays on hold until then.",
      submit: "Send to admin",
      placeholder: isOwner ? "What's damaged, missing or not returned?" : "What happened?",
      done: "Reported. An admin will review it.",
      message: `⚠️ PROBLEM REPORTED\n\nI've reported a problem with ${name}. An admin will review it and decide.`,
      run: () => api(url, { body: { action: "dispute", reason: text } }),
    },
    extend: {
      title: "Ask for extra days",
      body: "The owner has to agree, then you pay from your wallet before the return time.",
      submit: "Ask the owner",
      done: "Request sent to the owner.",
      message: `📅 EXTRA DAYS\n\nCan I keep ${name} for ${days} more day(s)? You can approve it on your Wallet page.`,
      run: () => api(url, { body: { action: "extend", step: "request", days } }),
    },
    pay_ext: {
      title: "Pay for extra days",
      body: `₹${(perDay(r) * (r.ext_days || 0)).toLocaleString()} will be taken from your wallet for ${r.ext_days} more day(s).`,
      submit: "Pay from wallet",
      done: "Extra days added.",
      message: `✅ I've paid for ${r.ext_days} more day(s) with ${name}.`,
      run: () => api(url, { body: { action: "extend", step: "pay" } }),
    },
    confirm: {
      title: "Got the item back?",
      body: `Only confirm once you have ${name} and have checked it. ₹${Math.max(0, deposit - fee).toLocaleString()} of the deposit goes back to the renter${fee ? `, and you get ₹${fee.toLocaleString()} as a late fee` : ""}. You can't report damage after this.`,
      submit: "Yes, confirm return",
      done: "Return confirmed. Deposit released.",
      message: `💰 RETURN CONFIRMED\n\n${name} is back with me. ₹${Math.max(0, deposit - fee).toLocaleString()} of your deposit is now in your JugaadHub wallet.${fee ? ` A late fee of ₹${fee.toLocaleString()} was charged.` : ""}`,
      run: () => api(`/api/rentals/${r.id}/settle`, { body: {} }),
    },
    condition_bad: {
      title: "Note a problem",
      body: "Describe any damage or missing parts you see now. The owner and the admin can read this later.",
      submit: "Save note",
      placeholder: "Example: scratch on the lens, charger missing",
      done: "Saved. This protects you if there's a dispute.",
      message: `📝 I noted a problem with ${name} at handover. You can see it on your Wallet page.`,
      run: () => api(url, { body: { action: "condition", ok: false, note: text } }),
    },
  };
  const v = views[action];
  const needsText = !!v.placeholder;
  const minText = action === "report" ? 10 : 5;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await v.run();
      await sendMessage(v.message, other).catch(() => {});
      showToast({ message: v.done, type: "success" });
      onDone();
      onClose();
    } catch (err) {
      showToast({ message: errorMessage(err), type: "error" });
      setBusy(false);
    }
  };

  return (
    <Modal title={v.title} size="sm" onClose={onClose} locked={busy}>
      <form onSubmit={submit} className="space-y-4">
        <p className="text-sm leading-relaxed text-muted-foreground">{v.body}</p>
        {needsText && (
          <textarea required minLength={minText} maxLength={1000} rows={4} value={text} onChange={(e) => setText(e.target.value)} aria-label={v.placeholder} placeholder={v.placeholder} className="input-field resize-y" />
        )}
        {action === "extend" && (
          <label className="block text-sm font-medium text-foreground">
            Extra days (₹{(perDay(r) * days).toLocaleString()})
            <input type="number" required min={1} max={30} value={days || ""} onChange={(e) => setDays(Math.floor(Number(e.target.value)))} className="input-field mt-1" />
          </label>
        )}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} disabled={busy} className="btn-ghost">Go back</button>
          <button type="submit" disabled={busy || (needsText && text.trim().length < minText)} className={v.danger ? "btn-danger" : "btn-primary"}>
            {busy ? "Please wait…" : v.submit}
          </button>
        </div>
      </form>
    </Modal>
  );
}
