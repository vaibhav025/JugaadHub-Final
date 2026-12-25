"use client";

import { useState } from "react";
import { Flag } from "lucide-react";
import { useApp } from "@/context/AppContext";
import { api, errorMessage } from "@/lib/api";

const REASONS = [
  { id: "fake", label: "Fake or a scam" },
  { id: "prohibited", label: "Not allowed on campus" },
  { id: "wrong_info", label: "Wrong details or photo" },
  { id: "other", label: "Something else" },
] as const;

/** "Report this listing" link that opens a short form. Reports go to the admin queue. */
export default function ReportListing({ itemId }: { itemId: string }) {
  const { showToast } = useApp();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<(typeof REASONS)[number]["id"]>("fake");
  const [details, setDetails] = useState("");
  const [sending, setSending] = useState(false);

  if (!open)
    return (
      <button type="button" onClick={() => setOpen(true)} className="inline-flex items-center gap-1.5 self-start text-xs font-medium text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">
        <Flag className="h-3.5 w-3.5" aria-hidden /> Report this listing
      </button>
    );

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSending(true);
    try {
      await api(`/api/items/${itemId}/report`, { body: { reason, details: details.trim() || undefined } });
      showToast({ message: "Thanks. An admin will review this listing.", type: "success" });
      setOpen(false);
    } catch (err) {
      showToast({ message: errorMessage(err), type: "error" });
    } finally {
      setSending(false);
    }
  };

  return (
    <form onSubmit={submit} className="surface-muted space-y-3 rounded-xl p-3">
      <label className="block text-xs font-semibold text-foreground">
        What&apos;s wrong with it?
        <select value={reason} onChange={(e) => setReason(e.target.value as typeof reason)} className="input-field mt-1 py-2 text-sm">
          {REASONS.map((r) => (
            <option key={r.id} value={r.id} className="bg-popover text-popover-foreground">
              {r.label}
            </option>
          ))}
        </select>
      </label>
      <textarea value={details} onChange={(e) => setDetails(e.target.value)} maxLength={1000} rows={2} aria-label="Details (optional)" placeholder="Details (optional)" className="input-field resize-y py-2 text-sm" />
      <div className="flex justify-end gap-2">
        <button type="button" onClick={() => setOpen(false)} className="btn-ghost px-3 py-1.5 text-xs">Cancel</button>
        <button type="submit" disabled={sending} className="btn-danger px-3 py-1.5 text-xs">{sending ? "Sending…" : "Send report"}</button>
      </div>
    </form>
  );
}
