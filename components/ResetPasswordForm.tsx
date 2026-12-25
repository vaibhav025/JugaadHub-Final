"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Eye, EyeOff, KeyRound, Loader2, CheckCircle2, AlertTriangle } from "lucide-react";
import { supabase } from "@/lib/supabaseClient";
import { useApp } from "@/context/AppContext";

type Status = "checking" | "ready" | "invalid" | "done";

const MIN_LENGTH = 8;

// Landing page for the "Reset password" email. Supabase puts a one-time recovery session in the
// URL; the client picks it up automatically (detectSessionInUrl), then we let the user set a new password.
export default function ResetPasswordForm() {
  const { setShowLoginModal } = useApp();
  const [status, setStatus] = useState<Status>("checking");
  const [linkError, setLinkError] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [show, setShow] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    // Expired / already-used links come back as #error=…&error_description=…
    const hash = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    const query = new URLSearchParams(window.location.search);
    const urlError = hash.get("error_description") || query.get("error_description");
    if (urlError) {
      const expired = /expired|invalid/i.test(urlError) || (hash.get("error_code") || query.get("error_code")) === "otp_expired";
      // Read after mount: the URL fragment isn't available during server rendering
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setLinkError(expired ? "This reset link has expired or was already used." : urlError);
      setStatus("invalid");
      window.history.replaceState(null, "", window.location.pathname);
      return;
    }

    let settled = false;
    const markReady = () => {
      settled = true;
      setStatus("ready");
    };

    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY" || (session && event === "SIGNED_IN")) markReady();
    });

    // The recovery session may already be in place by the time we subscribe
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) markReady();
    });

    const timeout = setTimeout(() => {
      if (!settled) {
        setLinkError("Open this page from the password reset email we sent you.");
        setStatus("invalid");
      }
    }, 5000);

    return () => {
      sub.subscription.unsubscribe();
      clearTimeout(timeout);
    };
  }, []);

  const tooShort = password.length > 0 && password.length < MIN_LENGTH;
  const mismatch = confirm.length > 0 && confirm !== password;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (password.length < MIN_LENGTH) return setError(`Use at least ${MIN_LENGTH} characters.`);
    if (password !== confirm) return setError("The two passwords don't match.");

    setSaving(true);
    const { error: updateError } = await supabase.auth.updateUser({ password });
    if (updateError) {
      setSaving(false);
      setError(
        /different from the old/i.test(updateError.message)
          ? "Your new password must be different from your old one."
          : /session|expired|jwt/i.test(updateError.message)
            ? "This reset link has expired. Request a new one."
            : updateError.message
      );
      return;
    }
    // Sign out any other devices that might know the old password
    await supabase.auth.signOut({ scope: "others" }).catch(() => {});
    setSaving(false);
    setStatus("done");
  };

  const requestNewLink = () => setShowLoginModal(true);

  return (
    <main id="main-content" className="mx-auto flex w-full max-w-md flex-1 items-start px-4 pb-16 pt-10 sm:pt-16">
      <div className="surface w-full p-6 sm:p-8">
        {status === "checking" && (
          <div role="status" className="flex flex-col items-center py-8 text-center">
            <Loader2 className="mb-3 h-8 w-8 animate-spin text-primary" aria-hidden />
            <p className="text-sm text-muted-foreground">Checking your reset link…</p>
          </div>
        )}

        {status === "invalid" && (
          <div className="text-center">
            <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full border border-destructive/30 bg-destructive/10 text-destructive-text">
              <AlertTriangle className="h-7 w-7" aria-hidden />
            </div>
            <h1 className="font-display text-2xl font-bold text-foreground">Link not valid</h1>
            <p role="alert" className="mt-2 text-sm text-muted-foreground">{linkError}</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Use <strong className="text-foreground">Login → Forgot password?</strong> to get a new link.
            </p>
            <div className="mt-6 flex flex-col gap-2">
              <button onClick={requestNewLink} className="btn-primary w-full">Request a new link</button>
              <Link href="/" className="btn-ghost w-full">Back to JugaadHub</Link>
            </div>
          </div>
        )}

        {status === "ready" && (
          <>
            <div className="mb-6 text-center">
              <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full border border-primary/30 bg-secondary text-primary">
                <KeyRound className="h-7 w-7" aria-hidden />
              </div>
              <h1 className="font-display text-2xl font-bold text-foreground">Set a new password</h1>
              <p className="mt-1 text-sm text-muted-foreground">Choose a password you don&apos;t use on other sites.</p>
            </div>

            <form onSubmit={submit} className="space-y-4" noValidate>
              <div>
                <label htmlFor="new-password" className="label">New password</label>
                <div className="relative">
                  <input
                    id="new-password"
                    type={show ? "text" : "password"}
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    aria-invalid={tooShort}
                    aria-describedby="new-password-hint"
                    className="input-field py-3 pr-12"
                    autoFocus
                  />
                  <button
                    type="button"
                    onClick={() => setShow((v) => !v)}
                    aria-label={show ? "Hide passwords" : "Show passwords"}
                    className="icon-btn absolute right-1 top-1/2 h-9 w-9 -translate-y-1/2"
                  >
                    {show ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                  </button>
                </div>
                <p id="new-password-hint" className={`mt-1.5 text-xs ${tooShort ? "text-destructive-text" : "text-muted-foreground"}`}>
                  At least {MIN_LENGTH} characters.
                </p>
              </div>

              <div>
                <label htmlFor="confirm-password" className="label">Confirm new password</label>
                <input
                  id="confirm-password"
                  type={show ? "text" : "password"}
                  autoComplete="new-password"
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  aria-invalid={mismatch}
                  aria-describedby={mismatch ? "confirm-password-error" : undefined}
                  className="input-field py-3"
                />
                {mismatch && (
                  <p id="confirm-password-error" className="mt-1.5 text-xs text-destructive-text">Passwords don&apos;t match.</p>
                )}
              </div>

              {error && (
                <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive-text">
                  {error}
                </p>
              )}

              <button type="submit" disabled={saving} className="btn-primary w-full py-3.5 text-base rounded-xl">
                {saving && <Loader2 className="h-5 w-5 animate-spin" aria-hidden />}
                {saving ? "Saving…" : "Update password"}
              </button>
            </form>
          </>
        )}

        {status === "done" && (
          <div role="status" className="text-center">
            <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full border border-primary/30 bg-secondary text-primary">
              <CheckCircle2 className="h-7 w-7" aria-hidden />
            </div>
            <h1 className="font-display text-2xl font-bold text-foreground">Password updated</h1>
            <p className="mt-2 text-sm text-muted-foreground">
              You&apos;re signed in with your new password. Other devices have been signed out.
            </p>
            <Link href="/" className="btn-primary mt-6 w-full">Continue to JugaadHub</Link>
          </div>
        )}
      </div>
    </main>
  );
}
