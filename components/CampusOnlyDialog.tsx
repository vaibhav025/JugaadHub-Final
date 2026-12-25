"use client";

import { useEffect, useRef } from "react";
import { GraduationCap, X } from "lucide-react";
import { useApp } from "@/context/AppContext";
import { ALLOWED_EMAIL_DOMAIN } from "@/lib/config";

// Shown whenever someone tries to sign in, sign up or reset a password with a non-campus email
// (typed into the form, or a personal Google account). Sits above the login modal.
export default function CampusOnlyDialog() {
  const { campusBlock, dismissCampusBlock, setShowLoginModal } = useApp();
  const primaryRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!campusBlock) return;
    primaryRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && dismissCampusBlock();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [campusBlock, dismissCampusBlock]);

  if (!campusBlock) return null;

  const tryAgain = () => {
    dismissCampusBlock();
    setShowLoginModal(true);
  };

  return (
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center bg-black/45 p-4 animate-fade-in"
      onMouseDown={(e) => e.target === e.currentTarget && dismissCampusBlock()}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="campus-only-title"
        aria-describedby="campus-only-desc"
        className="surface-raised relative w-full max-w-sm rounded-2xl p-6 text-center animate-scale-in"
      >
        <button onClick={dismissCampusBlock} className="icon-btn absolute right-2 top-2" aria-label="Close">
          <X className="h-5 w-5" />
        </button>

        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full border border-destructive/30 bg-destructive/10 text-destructive-text">
          <GraduationCap className="h-7 w-7" aria-hidden />
        </div>

        <h2 id="campus-only-title" className="font-display text-xl font-bold text-foreground">
          College email required
        </h2>
        <div id="campus-only-desc" className="mt-2 space-y-2 text-sm leading-relaxed text-muted-foreground">
          {campusBlock.email ? (
            <p>
              <span className="break-all font-semibold text-foreground">{campusBlock.email}</span> can&apos;t be used on
              JugaadHub.
            </p>
          ) : (
            <p>That account can&apos;t be used on JugaadHub.</p>
          )}
          <p>
            JugaadHub is only for GGSIPU students. Please sign in with your{" "}
            <span className="font-semibold text-foreground">@{ALLOWED_EMAIL_DOMAIN}</span> email — for Google sign-in, pick
            your college Google account.
          </p>
        </div>

        <div className="mt-6 flex flex-col gap-2">
          <button ref={primaryRef} onClick={tryAgain} className="btn-primary w-full">
            Use my college email
          </button>
          <button onClick={dismissCampusBlock} className="btn-ghost w-full">
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
