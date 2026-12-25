"use client";

import Link from "next/link";
import { ArrowRight, ArrowDown, ShieldCheck, GraduationCap, KeyRound, Plus, Wallet } from "lucide-react";
import { useApp } from "@/context/AppContext";
import { useActiveRentals } from "@/lib/useActiveRentals";
import FloatingGear from "@/components/home/FloatingGear";

const scrollToFeed = () => document.getElementById("marketplace")?.scrollIntoView({ behavior: "smooth" });

/** "vaibhav.s25" → "Vaibhav" */
const firstName = (name: string) => {
  const first = name.split(/[\s._-]/)[0] || name;
  return first.charAt(0).toUpperCase() + first.slice(1).toLowerCase();
};

// Everyone gets the hero (the logo always brings you back here); signed-in students also get their status strip.
export default function HeroSection() {
  const { user } = useApp();
  return (
    <>
      <Hero />
      {user && <StatusStrip userId={user.id} name={user.name} />}
    </>
  );
}

function Hero() {
  const { items, setShowLoginModal, setShowAddItemModal, user } = useApp();
  const listGear = () => (user ? setShowAddItemModal(true) : setShowLoginModal(true));

  return (
    <section aria-labelledby="hero-heading" className="relative isolate">
      <FloatingGear />
      <div className="mx-auto flex max-w-4xl flex-col items-center px-4 pb-6 pt-8 text-center sm:pb-14 sm:pt-16 lg:pb-20 lg:pt-20">
        <h1
          id="hero-heading"
          className="text-balance font-display text-[2.75rem] font-bold leading-[1.02] tracking-[-0.035em] text-foreground sm:text-6xl lg:text-[5.25rem]"
        >
          <span className="block">
            Why{" "}
            <span className="relative inline-block">
              buy
              <Underline />
            </span>{" "}
            it?
          </span>
          <span className="block">
            Just{" "}
            <span className="relative inline-block px-[0.06em] text-primary">
              jugaad
              <Oval />
            </span>{" "}
            it.
          </span>
        </h1>

        <p className="mt-4 max-w-xl text-pretty text-[15px] leading-relaxed text-muted-foreground sm:mt-6 sm:text-lg">
          Borrow cameras, lab kits, books and tools by the day from verified USICT students. Your deposit stays held
          until the gear comes back.
        </p>

        <div className="mt-5 flex w-full flex-row justify-center gap-2.5 sm:mt-8 sm:w-auto sm:gap-3">
          <button onClick={scrollToFeed} className="btn-primary group flex-1 rounded-xl px-5 py-3 text-[15px] sm:flex-none sm:px-7 sm:py-3.5 sm:text-base">
            Browse gear
            <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" aria-hidden />
          </button>
          <button onClick={listGear} className="btn-outline flex-1 rounded-xl bg-background/80 px-5 py-3 text-[15px] sm:flex-none sm:px-7 sm:py-3.5 sm:text-base">
            List your gear
          </button>
        </div>

        <ul className="mt-5 flex flex-wrap items-center justify-center gap-x-5 gap-y-1.5 text-xs text-muted-foreground sm:mt-8 sm:text-sm">
          <li className="flex items-center gap-1.5">
            <GraduationCap className="h-4 w-4 text-primary" aria-hidden />
            <span><strong className="font-semibold text-foreground">@std.ggsipu.ac.in</strong> only</span>
          </li>
          <li className="flex items-center gap-1.5">
            <ShieldCheck className="h-4 w-4 text-primary" aria-hidden />
            <span><strong className="font-semibold text-foreground">Deposit</strong> held until return</span>
          </li>
          <li className="hidden items-center gap-1.5 sm:flex">
            <KeyRound className="h-4 w-4 text-primary" aria-hidden />
            <span>OTP + photo at every handover</span>
          </li>
          {/* Live count only: no number until the catalogue has one */}
          {items.length > 0 && (
            <li className="hidden items-center gap-1.5 sm:flex">
              <span className="h-1.5 w-1.5 rounded-full bg-primary" aria-hidden />
              <span>
                <strong className="font-semibold tabular-nums text-foreground">{items.length}</strong> {items.length === 1 ? "item" : "items"} listed
              </span>
            </li>
          )}
        </ul>

        <a
          href="#how-it-works"
          className="group mt-6 hidden items-center gap-1.5 rounded-md text-sm font-semibold text-primary underline-offset-4 hover:underline sm:inline-flex"
        >
          How a rental works
          <ArrowDown className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-y-0.5" aria-hidden />
        </a>
      </div>
    </section>
  );
}

// Hand-drawn strokes: pathLength=1 lets the CSS draw them with a dash offset (`.hero-stroke`).
function Oval() {
  return (
    <svg
      aria-hidden
      viewBox="0 0 240 90"
      preserveAspectRatio="none"
      className="hero-stroke pointer-events-none absolute -left-[0.26em] -top-[0.06em] h-[calc(100%+0.14em)] w-[calc(100%+0.52em)] overflow-visible"
      style={{ "--draw-dur": "650ms", "--draw-delay": "250ms" } as React.CSSProperties}
    >
      <path
        d="M152 8 C 92 2, 22 12, 10 40 C -2 70, 70 86, 128 84 C 190 82, 236 66, 232 40 C 228 14, 170 4, 96 9"
        pathLength={1}
        fill="none"
        stroke="currentColor"
        strokeWidth={3.2}
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

function Underline() {
  return (
    <svg
      aria-hidden
      viewBox="0 0 120 16"
      preserveAspectRatio="none"
      className="hero-stroke pointer-events-none absolute -bottom-[0.2em] left-[-0.04em] h-[0.18em] w-[calc(100%+0.08em)] overflow-visible text-primary"
      style={{ "--draw-dur": "350ms", "--draw-delay": "800ms" } as React.CSSProperties}
    >
      <path
        d="M3 11 C 30 5, 72 3, 117 7"
        pathLength={1}
        fill="none"
        stroke="currentColor"
        strokeWidth={3.2}
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

// Returning students keep their status one glance away, below the hero.
function StatusStrip({ userId, name }: { userId: string; name: string }) {
  const { setShowAddItemModal } = useApp();
  const activeRentals = useActiveRentals(userId);

  return (
    <section aria-label="Your account" className="mx-auto max-w-7xl px-4 pb-1">
      <div className="surface flex flex-col gap-3 rounded-2xl px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5">
        <p className="min-w-0 text-sm text-muted-foreground">
          <span className="font-semibold text-foreground">Welcome back, {firstName(name)}.</span>{" "}
          {activeRentals > 0 ? (
            <>
              You have <strong className="font-semibold text-foreground tabular-nums">{activeRentals} active {activeRentals === 1 ? "rental" : "rentals"}</strong>. Handover codes, photos and returns are in your wallet.
            </>
          ) : (
            "Find something for this week, or put idle gear to work."
          )}
        </p>
        <div className="flex shrink-0 gap-2">
          {activeRentals > 0 && (
            <Link href="/wallet" className="btn-secondary rounded-lg px-3.5 py-2">
              <Wallet className="h-4 w-4" aria-hidden />
              Open wallet
            </Link>
          )}
          <button onClick={() => setShowAddItemModal(true)} className={`${activeRentals > 0 ? "btn-outline" : "btn-primary"} rounded-lg px-3.5 py-2`}>
            <Plus className="h-4 w-4" aria-hidden />
            List gear
          </button>
        </div>
      </div>
    </section>
  );
}
