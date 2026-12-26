"use client";

import { useState } from "react";
import { X, CheckCircle2, XCircle, RefreshCcw, Loader2, Sparkles } from "lucide-react";
import { api } from "@/lib/api";
import { useApp } from "@/context/AppContext";
import { daysLabel, rangeLabel } from "@/lib/dates";
import { useIdentity } from "@/lib/useIdentities";
import UserRating from "@/components/UserRating";

export interface OfferRental {
  id: string;
  owner_id: string;
  renter_id: string;
  renter_name?: string | null;
  offered_price: number;
  rental_days: number;
  start_date?: string | null;
  end_date?: string | null;
  deposit?: number | null;
  status?: string | null;
  offer_status?: string | null;
  product_name?: string | null;
  items?: { title: string; image: string } | null;
}

interface Props {
  rental: OfferRental;
  onClose: () => void;
  onSuccess: () => void;
}

export default function OwnerOfferModal({ rental, onClose, onSuccess }: Props) {
  const { user, sendMessage, showToast } = useApp();
  const [loading, setLoading] = useState(false);
  const [isCountering, setIsCountering] = useState(false);
  const [counterPrice, setCounterPrice] = useState(rental.offered_price);

  const isOwner = user?.id === rental.owner_id;
  const oppositeUserId = isOwner ? rental.renter_id : rental.owner_id;
  const other = useIdentity(oppositeUserId, !!user);
  const itemData = rental.items || { title: "Gear", image: "" };

  // --- 1. ACCEPT LOGIC ---
  const handleAccept = async () => {
    setLoading(true);
    try {
      await api(`/api/offers/${rental.id}/respond`, { body: { action: "accept" } });

      // 🔥 URL GENERATION FIX
      const baseUrl = typeof window !== 'undefined' ? window.location.origin : '';
      const payLink = `${baseUrl}/chat?pay=${rental.id}`;

      const msg = isOwner 
        ? `🎉 OFFER ACCEPTED!\n\nI have accepted your offer of ₹${rental.offered_price}/day. Click the link below to complete your payment within 24 hours:\n\n🔗 ${payLink}`
        : `🎉 COUNTER ACCEPTED!\n\nI agree to your counter offer of ₹${rental.offered_price}/day. Here is the link to complete my payment:\n\n🔗 ${payLink}`;
      
      await sendMessage(msg, oppositeUserId);
      showToast({ message: "Offer Accepted!", type: "success" });
      onSuccess();
    } catch (err: unknown) {
      console.error("Accept Error:", err);
      showToast({ message: (err instanceof Error ? err.message : "") || "Something went wrong. Please try again.", type: "error" });
    } finally {
      setLoading(false);
    }
  };

  // --- 2. COUNTER LOGIC ---
  const handleCounter = async () => {
    setLoading(true);
    try {

      // 🔥 FIX: Added strict error checking here
      await api(`/api/offers/${rental.id}/respond`, { body: { action: "counter", counterPrice: Number(counterPrice) } });

      const msg = `🔄 COUNTER OFFER!\n\nHow about ₹${counterPrice}/day for ${itemData.title}? Does this work for you?`;
      await sendMessage(msg, oppositeUserId);

      showToast({ message: "Counter offer sent!", type: "success" });
      onSuccess();
    } catch (err: unknown) {
      console.error("Counter Error:", err);
      showToast({ message: (err instanceof Error ? err.message : "") || "Something went wrong. Please try again.", type: "error" });
    } finally {
      setLoading(false);
    }
  };

  // --- 3. REJECT LOGIC ---
  const handleReject = async () => {
    setLoading(true);
    try {
      // 🔥 FIX: Added strict error checking here
      await api(`/api/offers/${rental.id}/respond`, { body: { action: "reject" } });

      await sendMessage(`❌ OFFER REJECTED\n\nSorry, we couldn't agree on a price for ${itemData.title}.`, oppositeUserId);
      showToast({ message: "Offer Rejected.", type: "error" });
      onSuccess();
    } catch (err: unknown) {
      console.error("Reject Error:", err);
      showToast({ message: (err instanceof Error ? err.message : "") || "Something went wrong. Please try again.", type: "error" });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="overlay z-[100] flex items-end justify-center animate-fade-in sm:items-center sm:p-4">
      <div role="dialog" aria-modal="true" aria-label={isOwner ? "New Offer Received!" : "Counter Offer Received!"} className="surface-raised relative flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-2xl animate-slide-up sm:max-w-md sm:rounded-2xl">

        <div className="flex items-center justify-between gap-3 border-b divider px-5 py-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-warning/40 bg-warning/15 text-warning">
              <Sparkles className="w-4 h-4 animate-pulse" />
            </span>
            <h2 className="truncate font-display text-base font-bold tracking-tight text-foreground sm:text-lg">
              {isOwner ? "New Offer Received!" : "Counter Offer Received!"}
            </h2>
          </div>
          <button onClick={onClose} className="icon-btn -mr-2" aria-label="Close dialog"><X className="w-5 h-5"/></button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-5 space-y-5 sm:px-6">
          <div className="surface flex gap-4 p-3">
            {itemData.image && <img src={itemData.image} className="w-16 h-16 shrink-0 object-cover rounded-lg bg-muted" alt="gear" />}
            <div className="flex min-w-0 flex-col justify-center">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                {isOwner ? `Requested by ${other?.name ?? "a student"}` : `Owner's Price`}
              </span>
              <span className="font-bold text-foreground leading-snug line-clamp-2">{itemData.title}</span>
              <span className="text-xs font-medium text-muted-foreground mt-1">{rental.start_date && rental.end_date ? `${rangeLabel(rental.start_date, rental.end_date)} · ` : ""}{daysLabel(rental.rental_days)}</span>
            </div>
          </div>

          {isOwner && other?.rating && <UserRating userId={oppositeUserId} rating={other.rating} role="renter" />}

          <div className="surface-muted text-center py-6 rounded-xl">
            <p className="label mb-1 tracking-widest">
              {isOwner ? "Renter's Proposed Rent" : "Owner's Counter Rent"}
            </p>
            <div className="font-display text-4xl font-bold tracking-tight text-foreground">
              ₹{rental.offered_price} <span className="font-sans text-lg font-bold text-muted-foreground">/ day</span>
            </div>
          </div>

          {!isCountering ? (
            <div className="grid grid-cols-2 gap-3 mt-2">
              <button onClick={handleAccept} disabled={loading} className="btn-primary col-span-2 py-3.5 text-base">
                {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : <CheckCircle2 className="w-5 h-5" />} Accept & Finalize
              </button>
              <button onClick={() => setIsCountering(true)} disabled={loading} className="btn-outline py-3">
                <RefreshCcw className="w-4 h-4" /> Counter
              </button>
              <button onClick={handleReject} disabled={loading} className="btn-danger py-3">
                <XCircle className="w-4 h-4" /> Reject
              </button>
            </div>
          ) : (
            <div className="surface animate-slide-in-right space-y-4 p-4">
              <label htmlFor="counter-price" className="label">Your Counter Price (₹/day)</label>
              <input
                id="counter-price"
                type="number"
                value={counterPrice}
                onChange={(e) => setCounterPrice(Number(e.target.value))}
                className="input-field py-3 font-bold text-xl text-center text-foreground"
              />
              <div className="flex gap-2">
                <button onClick={() => setIsCountering(false)} className="btn-ghost flex-1 py-3">Cancel</button>
                <button onClick={handleCounter} disabled={loading} className="btn-primary flex-1 py-3">
                  {loading ? <Loader2 className="w-5 h-5 animate-spin mx-auto" /> : "Send Counter"}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
