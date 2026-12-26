"use client";

import { useId, useRef, useState, type KeyboardEvent } from "react";
import { CalendarCheck, KeyRound, Camera, BadgeIndianRupee, PackagePlus, PackageCheck, ShieldCheck, ArrowRight } from "lucide-react";
import { useApp } from "@/context/AppContext";
import { DISPUTE_WINDOW_HOURS, PLATFORM_FEE } from "@/lib/config";

// Every step maps to a real mechanism (see the rental lifecycle in AGENTS.md) — trust is shown, not claimed.
const FLOWS = {
  renter: {
    tab: "I'm renting",
    steps: [
      { icon: CalendarCheck, title: "Pick your dates and pay", body: `Pay the rent, a refundable deposit and a flat ₹${PLATFORM_FEE} fee. JugaadHub holds it all, and you can cancel for a full refund until the handover.` },
      { icon: KeyRound, title: "Meet and share your OTP", body: "Agree on a time and place in the app, then give the owner your 4-digit code. They check it in the app and photograph the handover." },
      { icon: Camera, title: "Return with a photo", body: "Hand the gear back and take the return photo, so its condition is on record." },
      { icon: BadgeIndianRupee, title: "Deposit comes back", body: `It lands in your wallet when the owner confirms, or ${DISPUTE_WINDOW_HOURS} hours after your return photo. Returning late costs a day's rent per late day.` },
    ],
  },
  owner: {
    tab: "I'm lending",
    steps: [
      { icon: PackagePlus, title: "List your gear", body: "Set the daily rent, the deposit, and the longest rental you'll allow." },
      { icon: KeyRound, title: "Check the OTP", body: "At handover, enter the renter's 4-digit code — it locks after 5 wrong tries — and take a photo. The rent then reaches your wallet." },
      { icon: PackageCheck, title: "Get it back", body: "The renter photographs the return, so you both see the condition it came back in." },
      { icon: ShieldCheck, title: "Confirm the return", body: `Check it, then confirm. Something wrong? Report it within ${DISPUTE_WINDOW_HOURS} hours and an admin decides on the deposit.` },
    ],
  },
} as const;

type Role = keyof typeof FLOWS;
const ROLES: Role[] = ["renter", "owner"];

export default function HowItWorks() {
  const { user, setShowLoginModal, setShowAddItemModal } = useApp();
  const [role, setRole] = useState<Role>("renter");
  const baseId = useId();
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const flow = FLOWS[role];

  const onTabKey = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    e.preventDefault();
    const next = ROLES[(ROLES.indexOf(role) + 1) % ROLES.length];
    setRole(next);
    tabRefs.current[ROLES.indexOf(next)]?.focus();
  };

  const cta =
    role === "renter"
      ? { label: "Browse gear", run: () => document.getElementById("marketplace")?.scrollIntoView({ behavior: "smooth" }) }
      : { label: "List your gear", run: () => (user ? setShowAddItemModal(true) : setShowLoginModal(true)) };

  return (
    <section id="how-it-works" aria-labelledby={`${baseId}-title`} className="mx-auto max-w-7xl scroll-mt-28 px-4 pb-14 pt-4 sm:pb-20 sm:pt-6">
      <div className="flex flex-col gap-5 border-t border-border pt-10 sm:flex-row sm:items-end sm:justify-between sm:pt-14">
        <div className="max-w-xl">
          <h2 id={`${baseId}-title`} className="text-balance font-display text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
            How a rental works
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground sm:text-base">
            Every handover is checked with a code and a photo, and the deposit stays with JugaadHub until the gear is back.
          </p>
        </div>

        <div role="tablist" aria-label="Show the steps for" className="inline-flex shrink-0 self-start rounded-xl border border-border bg-muted p-1 sm:self-auto">
          {ROLES.map((r, i) => {
            const selected = role === r;
            return (
              <button
                key={r}
                ref={(el) => {
                  tabRefs.current[i] = el;
                }}
                role="tab"
                id={`${baseId}-tab-${r}`}
                aria-selected={selected}
                aria-controls={`${baseId}-panel`}
                tabIndex={selected ? 0 : -1}
                onClick={() => setRole(r)}
                onKeyDown={onTabKey}
                className={`rounded-lg px-4 py-2 text-sm font-semibold transition-all duration-200 ${
                  selected ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {FLOWS[r].tab}
              </button>
            );
          })}
        </div>
      </div>

      <div id={`${baseId}-panel`} role="tabpanel" aria-labelledby={`${baseId}-tab-${role}`} className="mt-10">
        {/* key restarts the entrance so switching roles reads as a new sequence */}
        <ol key={role} className="relative grid gap-8 md:grid-cols-4 md:gap-6">
          {/* Track: vertical on phones, horizontal from md — the same rail the escrow timeline uses */}
          <div aria-hidden className="absolute bottom-5 left-5 top-5 w-px bg-border md:bottom-auto md:left-[12.5%] md:right-[12.5%] md:top-5 md:h-px md:w-auto" />
          {flow.steps.map((s, i) => {
            const Icon = s.icon;
            return (
              <li
                key={s.title}
                className="relative flex gap-4 animate-slide-up md:flex-col md:items-center md:gap-0 md:text-center"
                style={{ animationDelay: `${i * 60}ms`, animationFillMode: "backwards" }}
              >
                <span className="relative z-10 flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-primary/30 bg-secondary text-primary ring-4 ring-background">
                  <Icon className="h-[18px] w-[18px]" strokeWidth={2.25} aria-hidden />
                </span>
                <div className="min-w-0 pt-1.5 md:pt-0">
                  <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground md:mt-4">
                    <span className="sr-only">Step </span>
                    {i + 1}
                  </p>
                  <h3 className="mt-0.5 text-base font-semibold text-foreground">{s.title}</h3>
                  <p className="mt-1 max-w-[34ch] text-sm leading-relaxed text-muted-foreground md:mx-auto">{s.body}</p>
                </div>
              </li>
            );
          })}
        </ol>

        <div className="mt-10 flex justify-start md:justify-center">
          <button onClick={cta.run} className="btn-outline group rounded-xl px-5 py-3">
            {cta.label}
            <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" aria-hidden />
          </button>
        </div>
      </div>
    </section>
  );
}
