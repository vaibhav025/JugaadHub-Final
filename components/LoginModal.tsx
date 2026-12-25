"use client";

import { useState } from "react";
import { X, GraduationCap, ShieldCheck, Eye, EyeOff, KeyRound, MailCheck, ArrowLeft, Loader2 } from "lucide-react";
import { useApp } from "@/context/AppContext";
import { supabase } from "@/lib/supabaseClient";
import { api } from "@/lib/api";
import type { User as SupabaseUser } from "@supabase/supabase-js";
import Link from "next/link";
import { ALLOWED_EMAIL_DOMAIN, isAllowedEmail } from "@/lib/config";

export default function LoginModal() {
  const { setShowLoginModal, setUser, showToast, showCampusBlock } = useApp();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  
  // 1: email + password · 2: sign-up OTP · forgot: request reset link · sent: reset link sent
  const [step, setStep] = useState<1 | 2 | "forgot" | "sent">(1);
  const [resendIn, setResendIn] = useState(0);
  const [loading, setLoading] = useState(false);
  // Signing in can also create an account, so agreement to the Terms & Privacy Policy is required up front
  const [agreed, setAgreed] = useState(false);
  const [consentError, setConsentError] = useState(false);

  const requireConsent = () => {
    if (agreed) return true;
    setConsentError(true);
    document.getElementById("login-consent")?.focus();
    return false;
  };

  const close = () => setShowLoginModal(false);

  // Helper function to set user context and close
  const handleLoginSuccess = async (user: SupabaseUser, generatedName: string) => {
    // Notify API
    try {
      await api("/api/notify", { body: {} });
    } catch (notifyError) {
      console.log("Notify API failed", notifyError);
    }

    setUser({
      id: user.id,
      email: user.email ?? "",
      name: user.user_metadata?.name || generatedName,
    });

    showToast({
      message: `Welcome to JugaadHub, ${user.user_metadata?.name || generatedName}! 🎉`,
      type: "success",
    });

    close();
  };

  // 🔥 GOOGLE LOGIN LOGIC ADDED HERE
  const handleGoogleLogin = async () => {
    if (!requireConsent()) return;
    try {
      setLoading(true);
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          // Login hone ke baad user ko wapas home page par bhej dega
          redirectTo: `${window.location.origin}/`,
          queryParams: { hd: ALLOWED_EMAIL_DOMAIN, prompt: "select_account" },
        },
      });

      if (error) throw error;
      // Note: We don't close modal here manually because OAuth redirects the whole page.
      
    } catch (err: unknown) {
      console.error("Google Auth Error:", err instanceof Error ? err.message : err);
      showToast({ message: "Google Login Failed!", type: "error" });
      setLoading(false);
    }
  };

  // 1️⃣ STEP 1: Handle Email & Password Submit
  const handleInitialSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!requireConsent()) return;
    const trimmedEmail = email.trim();

    if (!isAllowedEmail(trimmedEmail)) {
      showCampusBlock(trimmedEmail);
      return;
    }

    if (password.length < 6) {
      showToast({ message: "Password must be at least 6 characters.", type: "error" });
      return;
    }

    try {
      setLoading(true);

      const generatedName = trimmedEmail
        .split("@")[0]
        .split(".")
        .slice(0, 2)
        .map((s) => s.charAt(0).toUpperCase() + s.slice(1))
        .join(" ") || "Student";

      // Case A: Try to Login normally (For existing users)
      const { data: signInData, error: signInError } = await supabase.auth.signInWithPassword({
        email: trimmedEmail,
        password,
      });

      if (signInError) {
        // Case B: Agar Email verify nahi hui hai pichli baar
        if (signInError.message.includes("Email not confirmed")) {
          await supabase.auth.resend({ type: 'signup', email: trimmedEmail });
          showToast({ message: "Account not verified. New OTP sent!", type: "info" });
          setStep(2);
          return;
        }

        // Case C: Naya user hai ya galat password hai
        if (signInError.message.includes("Invalid login credentials")) {
          // New accounts need a stronger password; older ones may still have a 6-character one
          if (password.length < 8) {
            showToast({ message: "Incorrect password. New here? Choose a password with at least 8 characters.", type: "error" });
            return;
          }
          // Hum try karte hain naya account banane ka
          const { data: signUpData, error: signUpError } = await supabase.auth.signUp({
            email: trimmedEmail,
            password,
            options: { data: { name: generatedName } },
          });

          if (signUpError) {
            // Agar account pehle se hai, matlab user ne sach mein galat password daala hai
            if (signUpError.message.includes("already registered")) {
              showToast({ message: "Incorrect password. Please try again.", type: "error" });
            } else {
              showToast({ message: signUpError.message, type: "error" });
            }
            return;
          }

          // For an email that already has an account, Supabase returns a user with no identities and sends no OTP
          if (signUpData.user && signUpData.user.identities?.length === 0) {
            showToast({ message: "Incorrect password. If you joined with Google, use that, or reset your password.", type: "error" });
            return;
          }

          // Naya account successfully ban gaya aur OTP chala gaya!
          showToast({ message: "8-digit OTP sent to your email!", type: "success" });
          setStep(2);
          return;
        }

        throw signInError;
      }

      // Success! Existing user logged in with password.
      if (signInData.user) {
        await handleLoginSuccess(signInData.user, generatedName);
      }

    } catch (err: unknown) {
      console.error(err);
      showToast({ message: "Something went wrong. Try again.", type: "error" });
    } finally {
      setLoading(false);
    }
  };

  // 2️⃣ STEP 2: Verify OTP (For New Users)
  const [otp, setOtp] = useState("");
  const verifyFinalOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedEmail = email.trim();

    if (otp.length !== 8) {
      showToast({ message: "Please enter a valid 8-digit OTP.", type: "error" });
      return;
    }

    try {
      setLoading(true);

      // VERY IMPORTANT: type is "signup" because we are confirming a password signup
      const { data, error } = await supabase.auth.verifyOtp({
        email: trimmedEmail,
        token: otp,
        type: "signup", 
      });

      if (error) throw error;

      if (data.user) {
        const generatedName = trimmedEmail.split("@")[0].split(".")[0];
        await handleLoginSuccess(data.user, generatedName);
      }

    } catch (err: unknown) {
      console.error(err);
      showToast({ message: "Invalid or expired OTP.", type: "error" });
    } finally {
      setLoading(false);
    }
  }


  // ── Forgot password: email a reset link that opens /reset-password ──
  const startCooldown = () => {
    setResendIn(60);
    const t = setInterval(() => {
      setResendIn((s) => {
        if (s <= 1) clearInterval(t);
        return s - 1;
      });
    }, 1000);
  };

  const sendResetLink = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      showToast({ message: "Enter your college email.", type: "error" });
      return;
    }
    if (!isAllowedEmail(trimmedEmail)) {
      showCampusBlock(trimmedEmail);
      return;
    }
    setLoading(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(trimmedEmail, {
        redirectTo: `${window.location.origin}/reset-password`,
      });
      if (error) {
        // Rate limits are worth surfacing; anything else stays generic so we don't reveal who has an account
        if (error.status === 429 || /security purposes|rate limit/i.test(error.message)) {
          showToast({ message: "Too many requests. Please wait a minute and try again.", type: "error" });
          return;
        }
        console.error("Reset email error:", error.message);
      }
      setStep("sent");
      startCooldown();
    } finally {
      setLoading(false);
    }
  };

  const titles = {
    1: <>Welcome to <span className="text-primary">JugaadHub</span></>,
    2: "Verify your Email",
    forgot: "Reset your password",
    sent: "Check your inbox",
  } as const;

  const subtitles = {
    1: "Sign in or create an account with your USICT ID",
    2: <>We&apos;ve sent an 8-digit code to <span className="font-semibold text-foreground">{email}</span></>,
    forgot: "Enter your college email and we'll send you a link to set a new password.",
    sent: <>If an account exists for <span className="font-semibold text-foreground">{email.trim()}</span>, a password reset link is on its way.</>,
  } as const;

  return (
    <div
      className="overlay z-50 flex items-end justify-center animate-fade-in sm:items-center sm:p-4"
      onClick={(e) => e.target === e.currentTarget && close()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="login-modal-title"
        className="surface-raised relative w-full max-h-[92dvh] overflow-y-auto no-scrollbar rounded-t-2xl animate-slide-up sm:max-w-md sm:rounded-2xl"
      >
        {/* Header */}
        <div className="relative border-b divider bg-secondary px-6 pt-8 pb-10">

          <button onClick={close} className="icon-btn absolute top-3 right-3" aria-label="Close dialog">
            <X className="w-5 h-5" />
          </button>

          <div className="relative w-12 h-12 bg-primary text-primary-foreground rounded-xl flex items-center justify-center mb-4 shadow-sm">
            <GraduationCap className="w-7 h-7" />
          </div>

          <h2 id="login-modal-title" className="relative font-display text-2xl font-bold tracking-tight text-foreground mb-1">
            {titles[step]}
          </h2>
          <p className="relative text-muted-foreground text-sm break-words">
            {subtitles[step]}
          </p>
        </div>

        {/* Badge */}
        {(step === 1 || step === "forgot") && (
          <div className="flex items-center justify-center -mt-4 z-10 relative px-4">
            <div className="chip border-primary/30 bg-card text-primary shadow-sm px-4 py-2 text-xs">
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
              Only @std.ggsipu.ac.in emails allowed
            </div>
          </div>
        )}

        {/* Dynamic Form */}
        <div className={`px-6 pb-8 space-y-4 ${step === 1 || step === "forgot" ? "pt-5" : "pt-6"}`}>
          
          {step === 1 ? (
            <>
              <form onSubmit={handleInitialSubmit} className="space-y-4">
                <div>
                  <label htmlFor="login-email" className="label">Student Email</label>
                  <input
                    id="login-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name.enroll@std.ggsipu.ac.in"
                    className="input-field py-3"
                    autoFocus
                  />
                </div>

                <div>
                  <div className="mb-1.5 flex items-center justify-between">
                    <label htmlFor="login-password" className="label mb-0">Password</label>
                    <button
                      type="button"
                      onClick={() => setStep("forgot")}
                      className="rounded text-xs font-semibold text-primary underline-offset-2 hover:underline"
                    >
                      Forgot password?
                    </button>
                  </div>
                  <div className="relative">
                    <input
                      id="login-password"
                      type={showPw ? "text" : "password"}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Create or enter password"
                      className="input-field py-3 pr-12"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPw((v) => !v)}
                      aria-label={showPw ? "Hide password" : "Show password"}
                      className="absolute right-1 top-1/2 -translate-y-1/2 icon-btn h-9 w-9"
                    >
                      {showPw ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label htmlFor="login-consent" className="flex cursor-pointer items-start gap-2.5 text-xs leading-relaxed text-muted-foreground">
                    <input
                      id="login-consent"
                      type="checkbox"
                      checked={agreed}
                      onChange={(e) => {
                        setAgreed(e.target.checked);
                        if (e.target.checked) setConsentError(false);
                      }}
                      aria-invalid={consentError}
                      aria-describedby={consentError ? "login-consent-error" : undefined}
                      className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer rounded border-input accent-primary"
                    />
                    <span>
                      I agree to the{" "}
                      <Link href="/terms-and-conditions" target="_blank" className="font-semibold text-primary underline-offset-2 hover:underline">
                        Terms &amp; Conditions
                      </Link>{" "}
                      and have read the{" "}
                      <Link href="/privacy-policy" target="_blank" className="font-semibold text-primary underline-offset-2 hover:underline">
                        Privacy Policy
                      </Link>
                      , including how my account, rental and payment data is used.
                    </span>
                  </label>
                  {consentError && (
                    <p id="login-consent-error" role="alert" className="mt-1.5 text-xs font-medium text-destructive-text">
                      Please agree to the Terms and Privacy Policy to continue.
                    </p>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="btn-primary w-full py-3.5 mt-2 text-base rounded-xl"
                >
                  {loading ? "Processing..." : "Continue"}
                </button>
              </form>

              {/* 🔥 OR Divider */}
              <div className="flex items-center my-6">
                <div className="flex-1 border-t divider"></div>
                <span className="px-3 text-[10px] font-bold text-muted-foreground uppercase tracking-widest">OR</span>
                <div className="flex-1 border-t divider"></div>
              </div>

              {/* 🔥 Google Auth Button */}
              <button
                type="button"
                onClick={handleGoogleLogin}
                disabled={loading}
                className="btn-outline w-full gap-3 py-3.5 px-6 rounded-xl"
              >
                <svg viewBox="0 0 48 48" className="h-5 w-5" aria-hidden="true">
                  <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
                  <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
                  <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
                  <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
                </svg>
                Continue with Google
              </button>
            </>
          ) : step === "forgot" ? (
            <form onSubmit={sendResetLink} className="space-y-4" noValidate>
              <div>
                <label htmlFor="reset-email" className="label">Student Email</label>
                <input
                  id="reset-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name.enroll@std.ggsipu.ac.in"
                  className="input-field py-3"
                  autoFocus
                />
              </div>
              <button type="submit" disabled={loading} className="btn-primary w-full py-3.5 text-base rounded-xl">
                {loading ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> : <KeyRound className="h-5 w-5" aria-hidden />}
                {loading ? "Sending..." : "Send reset link"}
              </button>
              <button type="button" onClick={() => setStep(1)} className="btn-ghost w-full">
                <ArrowLeft className="h-4 w-4" aria-hidden /> Back to sign in
              </button>
            </form>
          ) : step === "sent" ? (
            <div className="space-y-4 text-center" role="status">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border border-primary/30 bg-secondary text-primary">
                <MailCheck className="h-7 w-7" aria-hidden />
              </div>
              <ul className="space-y-1.5 text-left text-sm text-muted-foreground">
                <li>• Open the email from JugaadHub and tap <strong className="text-foreground">Reset password</strong>.</li>
                <li>• The link works once and expires soon — use it on this device if you can.</li>
                <li>• Not there? Check Spam/Promotions in your college mailbox.</li>
              </ul>
              <button
                type="button"
                onClick={() => sendResetLink()}
                disabled={loading || resendIn > 0}
                className="btn-outline w-full"
              >
                {resendIn > 0 ? `Resend link in ${resendIn}s` : "Resend link"}
              </button>
              <button type="button" onClick={() => setStep(1)} className="btn-ghost w-full">
                <ArrowLeft className="h-4 w-4" aria-hidden /> Back to sign in
              </button>
            </div>
          ) : (
            <form onSubmit={verifyFinalOtp} className="space-y-4">
              <div>
                <label htmlFor="login-otp" className="label text-center">8-Digit OTP</label>
                <input
                  id="login-otp"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/[^0-9]/g, ''))}
                  maxLength={8}
                  placeholder="• • • • • • • •"
                  className="input-field py-4 text-center font-mono text-xl sm:text-2xl tracking-[0.35em] sm:tracking-[0.5em] font-bold text-foreground caret-primary"
                  autoFocus
                />
              </div>

              <button
                type="submit"
                disabled={loading || otp.length < 8}
                className="btn-primary w-full py-3.5 mt-2 text-base rounded-xl"
              >
                {loading ? "Verifying..." : "Verify & Sign In"}
              </button>

              <button
                type="button"
                onClick={() => { setStep(1); setOtp(""); }}
                className="btn-ghost w-full"
              >
                Change Email
              </button>
            </form>
          )}

        </div>
      </div>
    </div>
  );
}
