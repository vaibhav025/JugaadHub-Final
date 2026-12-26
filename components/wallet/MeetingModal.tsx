"use client";

import { useState, type FormEvent } from "react";
import Modal from "@/components/ui/Modal";
import { useApp } from "@/context/AppContext";
import { api, errorMessage } from "@/lib/api";
import { addDays, dayKey, formatMeeting, istMoment, istTime, longDay, today, type DateKey } from "@/lib/dates";
import { rentalTitle, type Rental } from "@/lib/rental";

/** Suggest when and where to hand the item over. The other person accepts it on their Wallet page. */
export default function MeetingModal({ rental: r, otherId, now, onClose, onDone }: { rental: Rental; otherId: string; now: number; onClose: () => void; onDone: () => void }) {
  const { showToast, sendMessage } = useApp();
  const first = r.start_date! > today(now) ? r.start_date! : today(now);
  const days: DateKey[] = [];
  for (let d = first; d <= r.end_date!; d = addDays(d, 1)) days.push(d);
  const previous = r.meet_at && Date.parse(r.meet_at) > now ? r.meet_at : null;

  const [day, setDay] = useState(previous ? dayKey(Date.parse(previous)) : first);
  const [time, setTime] = useState(previous ? istTime(previous) : "");
  const [place, setPlace] = useState(r.meet_place ?? "");
  const [busy, setBusy] = useState(false);
  const past = !!time && Date.parse(istMoment(day, time)) <= now;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const at = istMoment(day, time);
    try {
      await api(`/api/rentals/${r.id}/actions`, { body: { action: "meeting", step: "propose", at, place } });
      await sendMessage(`📍 HANDOVER MEETING\n\n${rentalTitle(r)}\nWhen: ${formatMeeting(at)}\nWhere: ${place.trim()}\n\nDoes this work? Accept it or suggest another time on your Wallet page.`, otherId).catch(() => {});
      showToast({ message: "Sent. You'll both see it once it's accepted.", type: "success" });
      onDone();
      onClose();
    } catch (err) {
      showToast({ message: errorMessage(err), type: "error" });
      setBusy(false);
    }
  };

  return (
    <Modal title="Set a meeting" size="sm" onClose={onClose} locked={busy}>
      <form onSubmit={submit} className="space-y-4">
        <p className="text-sm leading-relaxed text-muted-foreground">Suggest when and where to hand over {rentalTitle(r)}. Pick a busy place on campus.</p>
        <div className="grid grid-cols-2 gap-3">
          <label className="block text-sm font-medium text-foreground">
            Day
            <select value={day} onChange={(e) => setDay(e.target.value)} className="input-field mt-1">
              {days.map((d) => <option key={d} value={d}>{longDay(d)}</option>)}
            </select>
          </label>
          <label className="block text-sm font-medium text-foreground">
            Time
            <input type="time" required value={time} onChange={(e) => setTime(e.target.value)} className="input-field mt-1" />
          </label>
        </div>
        {past && <p role="alert" className="text-xs font-medium text-destructive-text">That time has already passed.</p>}
        <label className="block text-sm font-medium text-foreground">
          Place
          <input required minLength={3} maxLength={120} value={place} onChange={(e) => setPlace(e.target.value)} placeholder="Example: library entrance" className="input-field mt-1" />
        </label>
        <button type="submit" disabled={busy || past || place.trim().length < 3} className="btn-primary w-full">{busy ? "Sending…" : "Send suggestion"}</button>
      </form>
    </Modal>
  );
}
