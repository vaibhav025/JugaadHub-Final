"use client";

import { useEffect, useState } from "react";
import { useApp } from "@/context/AppContext";
import { supabase } from "@/lib/supabaseClient";
import { RENTAL_COLUMNS } from "@/lib/columns";
import OwnerOfferModal, { type OfferRental } from "./OwnerOfferModal";
import FinalPaymentModal from "./FinalPaymentModal";
import { OFFER_VALID_HOURS } from "@/lib/config";

export default function OfferListener() {
  const { user, showToast } = useApp();
  const [pendingOffer, setPendingOffer] = useState<OfferRental | null>(null);

  useEffect(() => {
    if (!user) return;

    const fetchPendingOffers = async () => {
      // 🔥 1. Check if URL has a specific payment ID (?pay=123)
      const urlParams = new URLSearchParams(window.location.search);
      const forcedPayId = urlParams.get('pay');

      // If user clicked the link in Chat, forcefully fetch that rental and ignore dismiss flags
      if (forcedPayId) {
        const { data } = await supabase
          .from("rentals")
          .select(`${RENTAL_COLUMNS}, items(title, image)`)
          .eq("id", forcedPayId)
          .maybeSingle();
        // Clean the address bar either way, so a refresh doesn't ask again
        window.history.replaceState({}, document.title, window.location.pathname);
        
        if (data && data.status === 'pending_payment') {
          setPendingOffer(data as unknown as OfferRental); // items(...) is a many-to-one join: an object at runtime, not an array
          return; // Stop here, show the forced modal
        }
        showToast({ message: "This offer isn't waiting for payment any more.", type: "info" });
      }

      // 🔥 2. Normal Flow (Background polling)
      const { data } = await supabase
        .from("rentals")
        .select(`${RENTAL_COLUMNS}, items(title, image)`)
        // Only live negotiations: legacy rows can carry an old offer_status on a rental that already finished
        .or(`and(owner_id.eq.${user.id},offer_status.eq.pending,status.eq.pending),and(renter_id.eq.${user.id},offer_status.eq.countered,status.eq.pending),and(renter_id.eq.${user.id},offer_status.eq.accepted,status.eq.pending_payment)`)
        .order("created_at", { ascending: false });

      if (data && data.length > 0) {
        // Find the first offer that hasn't been dismissed by the user in this session
        const offerToShow = data.find((offer) => {
          if (offer.offer_status === 'accepted') {
            if (Date.parse(offer.updated_at) < Date.now() - OFFER_VALID_HOURS * 3_600_000) return false; // expired
            try {
              return !localStorage.getItem(`dismissed_pay_${offer.id}`);
            } catch {
              return true;
            }
          }
          return true; // Pending and Countered offers always show
        });

        setPendingOffer((offerToShow as unknown as OfferRental | undefined) || null);
      } else {
        setPendingOffer(null);
      }
    };

    fetchPendingOffers();

    const channel = supabase
      .channel("custom-offer-channel")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "rentals" },
        (payload) => {
          const newData = payload.new as Partial<OfferRental>;
          if (newData && (newData.owner_id === user.id || newData.renter_id === user.id)) {
            fetchPendingOffers();
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [user, showToast]);

  if (!user || !pendingOffer) return null;

  if (pendingOffer.offer_status === "accepted" && pendingOffer.renter_id === user?.id) {
    return (
      <FinalPaymentModal 
        rental={pendingOffer} 
        onClose={() => setPendingOffer(null)} 
      />
    );
  }

  return (
    <OwnerOfferModal 
      rental={pendingOffer} 
      onClose={() => setPendingOffer(null)} 
      onSuccess={() => setPendingOffer(null)} 
    />
  );
}