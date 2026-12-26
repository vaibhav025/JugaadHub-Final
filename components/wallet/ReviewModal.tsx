"use client";

import { useState, type FormEvent } from "react";
import { Star } from "lucide-react";
import Modal from "@/components/ui/Modal";
import { useApp } from "@/context/AppContext";
import { api, errorMessage } from "@/lib/api";
import { REVIEW_WINDOW_DAYS } from "@/lib/config";
import { rentalTitle, type Rental } from "@/lib/rental";

const WORDS = ["", "Very bad", "Bad", "Okay", "Good", "Great"];

export default function ReviewModal({ rental: r, isOwner, otherParty, onClose, onDone }: { rental: Rental; isOwner: boolean; otherParty: string; onClose: () => void; onDone: () => void }) {
  const { showToast } = useApp();
  const [stars, setStars] = useState(0);
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api(`/api/rentals/${r.id}/actions`, { body: { action: "review", stars, comment } });
      showToast({ message: "Review saved.", type: "success" });
      onDone();
      onClose();
    } catch (err) {
      showToast({ message: errorMessage(err), type: "error" });
      setBusy(false);
    }
  };

  return (
    <Modal title={`Rate ${isOwner ? "the renter" : "the owner"}`} size="sm" onClose={onClose} locked={busy}>
      <form onSubmit={submit} className="space-y-4">
        <p className="text-sm leading-relaxed text-muted-foreground">
          How was {otherParty} with {rentalTitle(r)}? {isOwner ? "Think of care, behaviour and returning on time." : "Think of behaviour, and whether the item was as described."}
        </p>
        <fieldset>
          <legend className="sr-only">Stars</legend>
          <div className="flex items-center justify-center gap-1">
            {[1, 2, 3, 4, 5].map((n) => (
              <label key={n} className="cursor-pointer rounded-lg p-1 focus-within:ring-2 focus-within:ring-ring">
                <input type="radio" name="stars" value={n} required checked={stars === n} onChange={() => setStars(n)} className="sr-only" />
                <Star className={`h-9 w-9 transition-colors ${n <= stars ? "fill-warning text-warning" : "text-muted-foreground"}`} aria-hidden />
                <span className="sr-only">{n} {n === 1 ? "star" : "stars"}, {WORDS[n]}</span>
              </label>
            ))}
          </div>
          <p className="mt-1 text-center text-sm font-semibold text-foreground" aria-hidden>{WORDS[stars] || "Tap a star"}</p>
        </fieldset>
        <textarea maxLength={500} rows={3} value={comment} onChange={(e) => setComment(e.target.value)} aria-label="Comment (optional)" placeholder="Comment (optional)" className="input-field resize-y" />
        <p className="text-xs leading-relaxed text-muted-foreground">
          Neither of you sees the other&apos;s review until both are written, or {REVIEW_WINDOW_DAYS} days after the rental ended. It can&apos;t be changed later. Your name isn&apos;t shown with it.
        </p>
        <button type="submit" disabled={busy || !stars} className="btn-primary w-full">{busy ? "Saving…" : "Save review"}</button>
      </form>
    </Modal>
  );
}
