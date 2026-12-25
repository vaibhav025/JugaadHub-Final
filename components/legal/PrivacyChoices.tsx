"use client";

import { useState } from "react";
import Link from "next/link";
import { Download, Loader2, Send, LogOut, ShieldCheck } from "lucide-react";
import { useApp } from "@/context/AppContext";
import { supabase } from "@/lib/supabaseClient";
import { api, errorMessage } from "@/lib/api";
import ThemeToggle from "@/components/ui/ThemeToggle";
import { LEGAL } from "@/lib/legal";

type RequestKind = "deletion" | "correction" | "other";

export default function PrivacyChoices() {
  const { user, setUser, setShowLoginModal, showToast } = useApp();
  const [exporting, setExporting] = useState(false);
  const [kind, setKind] = useState<RequestKind>("deletion");
  const [details, setDetails] = useState("");
  const [sending, setSending] = useState(false);
  const [sentId, setSentId] = useState<string | null>(null);

  const downloadData = async () => {
    setExporting(true);
    try {
      const { data } = await supabase.auth.getSession();
      const res = await fetch("/api/account/export", {
        headers: { Authorization: `Bearer ${data.session?.access_token ?? ""}` },
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || "Couldn't prepare your data.");
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `jugaadhub-data-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      showToast({ message: "Your data download has started.", type: "success" });
    } catch (err) {
      showToast({ message: errorMessage(err), type: "error" });
    } finally {
      setExporting(false);
    }
  };

  const submitRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setSending(true);
    try {
      const res = await api<{ request: { id: string } }>("/api/account/requests", { body: { kind, details: details.trim() || undefined } });
      setSentId(res.request.id);
      setDetails("");
    } catch (err) {
      showToast({ message: errorMessage(err), type: "error" });
    } finally {
      setSending(false);
    }
  };

  const signOut = async () => {
    await supabase.auth.signOut();
    setUser(null);
    showToast({ message: "You've been signed out.", type: "info" });
  };

  return (
    <main id="main-content" className="mx-auto w-full max-w-3xl flex-1 px-4 pb-12 pt-6 sm:pt-10">
      <header className="mb-8 border-b border-border pb-6">
        <h1 className="font-display text-3xl font-bold tracking-tight text-foreground sm:text-4xl">Your Data &amp; Rights</h1>
        <p className="mt-3 text-base leading-relaxed text-foreground/85">
          See what JugaadHub stores about you, download a copy, or ask us to correct or delete it. For details on what we
          collect and why, read the <Link href="/privacy-policy" className="font-semibold text-primary underline-offset-2 hover:underline">Privacy Policy</Link>.
        </p>
      </header>

      {!user ? (
        <section className="surface p-6 text-center">
          <ShieldCheck className="mx-auto mb-3 h-8 w-8 text-primary" aria-hidden />
          <h2 className="font-display text-lg font-bold text-foreground">Sign in to manage your data</h2>
          <p className="mx-auto mt-1 max-w-sm text-sm text-muted-foreground">
            We need to confirm it&apos;s you before sharing or changing personal data. You can also contact the grievance officer
            at {LEGAL.grievanceOfficer.email}.
          </p>
          <button onClick={() => setShowLoginModal(true)} className="btn-primary mt-5">Log in</button>
        </section>
      ) : (
        <div className="space-y-6">
          <section aria-labelledby="export-title" className="surface p-6">
            <h2 id="export-title" className="font-display text-lg font-bold text-foreground">Download a copy of your data</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Includes your profile, listings, rentals and offers, messages, sign-in history, payments and privacy requests,
              as a JSON file. Signed in as <span className="font-medium text-foreground">{user.email}</span>.
            </p>
            <button onClick={downloadData} disabled={exporting} className="btn-primary mt-4">
              {exporting ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Download className="h-4 w-4" aria-hidden />}
              {exporting ? "Preparing…" : "Download my data"}
            </button>
          </section>

          <section aria-labelledby="request-title" className="surface p-6">
            <h2 id="request-title" className="font-display text-lg font-bold text-foreground">Correct or delete your data</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Requests are reviewed by our grievance officer ({LEGAL.grievanceOfficer.responseTime}). Some records — like
              completed rentals and payments — may have to be kept for legal or dispute reasons; we&apos;ll explain anything we
              can&apos;t delete.
            </p>

            {sentId ? (
              <div role="status" className="mt-4 rounded-lg border border-primary/30 bg-secondary px-4 py-3 text-sm text-secondary-foreground">
                Request received. Reference: <span className="font-mono">{sentId.slice(0, 8)}</span>. We&apos;ll contact you at {user.email}.
                <button onClick={() => setSentId(null)} className="ml-2 font-semibold underline underline-offset-2">Make another request</button>
              </div>
            ) : (
              <form onSubmit={submitRequest} className="mt-4 space-y-4">
                <fieldset>
                  <legend className="label">What would you like to do?</legend>
                  <div className="flex flex-wrap gap-2">
                    {([
                      ["deletion", "Delete my account & data"],
                      ["correction", "Correct my data"],
                      ["other", "Something else"],
                    ] as const).map(([value, label]) => (
                      <label
                        key={value}
                        className={`cursor-pointer rounded-lg border px-3 py-2 text-sm font-medium transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring ${
                          kind === value ? "border-primary bg-secondary text-secondary-foreground" : "border-border bg-card text-foreground hover:bg-muted"
                        }`}
                      >
                        <input type="radio" name="request-kind" value={value} checked={kind === value} onChange={() => setKind(value)} className="sr-only" />
                        {label}
                      </label>
                    ))}
                  </div>
                </fieldset>
                <div>
                  <label htmlFor="request-details" className="label">Details (optional)</label>
                  <textarea
                    id="request-details"
                    rows={3}
                    maxLength={1000}
                    value={details}
                    onChange={(e) => setDetails(e.target.value)}
                    placeholder={kind === "correction" ? "What should be corrected?" : "Anything we should know?"}
                    className="input-field resize-y"
                  />
                </div>
                <button type="submit" disabled={sending} className="btn-primary">
                  {sending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Send className="h-4 w-4" aria-hidden />}
                  Submit request
                </button>
              </form>
            )}
          </section>

          <section aria-labelledby="prefs-title" className="surface p-6">
            <h2 id="prefs-title" className="font-display text-lg font-bold text-foreground">Preferences on this device</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              JugaadHub uses no tracking or advertising cookies. This device only stores your sign-in session and theme
              choice — see the <Link href="/cookie-policy" className="font-semibold text-primary underline-offset-2 hover:underline">Cookie Policy</Link>.
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <span className="flex items-center gap-2 text-sm text-foreground">
                Theme <ThemeToggle className="border border-border" />
              </span>
              <button onClick={signOut} className="btn-outline">
                <LogOut className="h-4 w-4" aria-hidden /> Sign out on this device
              </button>
            </div>
          </section>

          <section aria-labelledby="grievance-title" className="surface-muted rounded-xl p-6">
            <h2 id="grievance-title" className="font-display text-lg font-bold text-foreground">Grievance officer</h2>
            <p className="mt-1 text-sm text-foreground/85">
              {LEGAL.grievanceOfficer.name}, {LEGAL.grievanceOfficer.designation} —{" "}
              <span className="font-medium">{LEGAL.grievanceOfficer.email}</span>. If you&apos;re not satisfied with our
              response, you may be able to complain to the Data Protection Board of India.
            </p>
          </section>
        </div>
      )}
    </main>
  );
}
