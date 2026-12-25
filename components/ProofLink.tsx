"use client";

import { ExternalLink } from "lucide-react";
import { useApp } from "@/context/AppContext";
import { api, errorMessage } from "@/lib/api";

/** Opens a handover or return photo. Photos are private, so each click asks the server for a short-lived link. */
export default function ProofLink({ rentalId, type }: { rentalId: string; type: "before" | "after" }) {
  const { showToast } = useApp();
  const open = async () => {
    // Opened before the request, or browsers treat it as an unwanted pop-up
    const tab = window.open("", "_blank");
    if (tab) tab.opener = null;
    try {
      const { url } = await api<{ url: string }>(`/api/rentals/${rentalId}/proof?type=${type}`);
      if (tab) tab.location.href = url;
      else window.location.href = url;
    } catch (err) {
      tab?.close();
      showToast({ message: errorMessage(err, "Couldn't open the photo."), type: "error" });
    }
  };
  return (
    <button type="button" onClick={open} className="chip border-primary/30 bg-secondary text-secondary-foreground transition hover:bg-accent">
      {type === "before" ? "Handover photo" : "Return photo"} <ExternalLink className="h-2.5 w-2.5" aria-hidden />
    </button>
  );
}
