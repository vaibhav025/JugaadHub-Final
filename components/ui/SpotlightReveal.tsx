"use client";

import { useRef, useState, type PointerEvent, type ReactNode } from "react";
import { Sparkles } from "lucide-react";

/**
 * Two-layer cursor spotlight.
 * - Visible layer: `children`, rendered in the normal (light) Nature palette.
 * - Hidden layer: scoped with `theme-invert`, so it resolves the opposite Nature palette
 *   (dark forest/cream over the light site, light cream/green over the dark site).
 * The hidden layer is revealed through a circular mask that follows the pointer.
 * It never captures pointer events, so everything underneath stays clickable.
 * Keyboard/touch alternative: the "Peek" toggle reveals a large spotlight in the centre,
 * and the tagline is available to screen readers as plain text.
 */
const RADIUS = 170;

export default function SpotlightReveal({ children, className = "" }: { children: ReactNode; className?: string }) {
  const rootRef = useRef<HTMLDivElement>(null);
  const frame = useRef<number | null>(null);
  const [peeking, setPeeking] = useState(false);

  const togglePeek = () => {
    const el = rootRef.current;
    if (!el) return;
    const next = !peeking;
    setPeeking(next);
    setVars(el.clientWidth / 2, el.clientHeight / 2, next ? Math.max(RADIUS * 1.6, el.clientWidth * 0.3) : 0);
  };

  const setVars = (x: number, y: number, r: number) => {
    const el = rootRef.current;
    if (!el) return;
    if (frame.current) cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      el.style.setProperty("--spot-x", `${x}px`);
      el.style.setProperty("--spot-y", `${y}px`);
      el.style.setProperty("--spot-r", `${r}px`);
    });
  };

  const pointAt = (e: PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };

  const handleMove = (e: PointerEvent<HTMLDivElement>) => {
    // Touch drags scroll the page; the "Peek behind" button is the touch way in
    if (e.pointerType === "touch") return;
    const { x, y } = pointAt(e);
    setVars(x, y, peeking ? Math.max(RADIUS * 1.6, e.currentTarget.clientWidth * 0.3) : RADIUS);
  };

  const hide = (e: PointerEvent<HTMLDivElement>) => {
    if (peeking || e.pointerType === "touch") return;
    const { x, y } = pointAt(e);
    setVars(x, y, 0);
  };

  return (
    <div
      ref={rootRef}
      onPointerMove={handleMove}
      onPointerDown={handleMove}
      onPointerLeave={hide}
      onPointerCancel={hide}
      className={`group/spot relative isolate [--spot-r:0px] [--spot-x:50%] [--spot-y:50%] ${className}`}
    >
      {children}

      <p className="sr-only">JugaadHub tagline: Why buy it? Just jugaad it.</p>

      {/* Keyboard / touch alternative to the cursor reveal */}
      <button
        type="button"
        onClick={togglePeek}
        aria-pressed={peeking}
        className="chip absolute bottom-4 right-4 z-30 border-border bg-card/95 px-3 py-2 text-xs text-foreground shadow-sm transition-colors hover:border-primary/40 hover:bg-muted"
      >
        <Sparkles className="h-3.5 w-3.5 text-primary" aria-hidden />
        {peeking ? "Hide the secret" : "Peek behind"}
      </button>

      {/* Hidden layer */}
      <div
        aria-hidden
        className="theme-invert pointer-events-none absolute inset-0 z-20 overflow-hidden bg-background text-foreground [transition:-webkit-mask-size_.3s,mask-size_.3s]"
        style={{
          WebkitMaskImage: "radial-gradient(circle var(--spot-r) at var(--spot-x) var(--spot-y), #000 62%, transparent 100%)",
          maskImage: "radial-gradient(circle var(--spot-r) at var(--spot-x) var(--spot-y), #000 62%, transparent 100%)",
        }}
      >
        <HiddenLayer />
      </div>
    </div>
  );
}

const MICROTEXT: { text: string; className: string }[] = [
  { text: "₹40/day > ₹4,000 MRP", className: "left-[4%] top-[8%] -rotate-6" },
  { text: "sem-3 drafter 📐", className: "left-[38%] top-[5%] rotate-3" },
  { text: "lab coat? borrow it.", className: "right-[6%] top-[10%] rotate-6" },
  { text: "Block C · Room 214", className: "left-[8%] top-[46%] rotate-2" },
  { text: "return by friday!!", className: "right-[10%] top-[44%] -rotate-3" },
  { text: "DSLR for fest night 📸", className: "left-[30%] bottom-[22%] -rotate-2" },
  { text: "arduino kit — 2 days", className: "right-[4%] bottom-[30%] rotate-3" },
  { text: "scientific calc × 1", className: "left-[3%] bottom-[8%] rotate-6" },
  { text: "#USICT", className: "left-[55%] top-[30%] -rotate-12" },
  { text: "no more whatsapp chaos", className: "right-[30%] bottom-[6%] -rotate-3" },
  { text: "escrow > trust issues", className: "left-[62%] bottom-[16%] rotate-2" },
  { text: "canteen meetup @ 2pm", className: "left-[22%] top-[24%] rotate-[-4deg]" },
  { text: "practical file? jugaad.", className: "right-[22%] top-[22%] rotate-[5deg]" },
];

function HiddenLayer() {
  return (
    <div className="relative h-full w-full">
      {/* Faint ruled-notebook texture */}
      <div className="absolute inset-0 bg-[repeating-linear-gradient(0deg,transparent_0_31px,oklch(var(--border)/0.55)_31px_32px)]" />
      <div className="absolute inset-y-0 left-[6%] w-px bg-destructive/40" />

      {/* Headline */}
      <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 px-4 text-center">
        <p className="font-display text-[clamp(2.75rem,9vw,7.5rem)] font-bold leading-[0.95] tracking-tight text-foreground">
          WHY BUY IT?
        </p>
        <p className="relative font-display text-[clamp(2.25rem,7.5vw,6.25rem)] font-bold italic leading-[0.95] tracking-tight text-primary">
          JUST JUGAAD IT.
          <Doodle.Underline className="absolute -bottom-4 left-[8%] w-[84%] text-warning" />
        </p>
      </div>

      {/* Scattered campus microtext */}
      {MICROTEXT.map((m) => (
        <span
          key={m.text}
          className={`absolute whitespace-nowrap rounded-md border border-border/70 bg-card/70 px-2 py-1 font-mono text-[11px] text-muted-foreground sm:text-xs ${m.className}`}
        >
          {m.text}
        </span>
      ))}

      {/* Doodles */}
      <Doodle.Star className="absolute left-[18%] top-[14%] h-8 w-8 text-warning" />
      <Doodle.Star className="absolute bottom-[14%] right-[18%] h-6 w-6 text-primary" />
      <Doodle.Arrow className="absolute left-[12%] top-[30%] h-14 w-24 text-primary" />
      <Doodle.Circle className="absolute right-[14%] top-[28%] h-20 w-28 text-chart-2" />
      <Doodle.Bulb className="absolute bottom-[34%] left-[18%] h-12 w-10 text-warning" />
      <Doodle.Camera className="absolute right-[34%] top-[8%] h-10 w-12 text-muted-foreground" />
      <Doodle.Squiggle className="absolute bottom-[10%] left-[42%] h-6 w-28 text-primary/80" />
      <Doodle.Arrow className="absolute bottom-[40%] right-[6%] h-12 w-20 -scale-x-100 text-muted-foreground" />
    </div>
  );
}

// Hand-drawn SVG doodles — stroke follows currentColor so they take theme tokens
const stroke = { fill: "none", stroke: "currentColor", strokeWidth: 2.5, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };

const Doodle = {
  Star: ({ className }: { className?: string }) => (
    <svg viewBox="0 0 40 40" className={className} {...stroke}>
      <path d="M20 4l4 11 12 1-9 8 3 12-10-7-10 7 3-12-9-8 12-1z" />
    </svg>
  ),
  Arrow: ({ className }: { className?: string }) => (
    <svg viewBox="0 0 100 60" className={className} {...stroke}>
      <path d="M5 50c15-30 45-38 80-30" />
      <path d="M72 10l14 10-14 10" />
    </svg>
  ),
  Circle: ({ className }: { className?: string }) => (
    <svg viewBox="0 0 120 80" className={className} {...stroke}>
      <path d="M60 8C25 6 6 22 10 42s40 32 70 28 34-22 28-38S78 4 48 12" />
    </svg>
  ),
  Bulb: ({ className }: { className?: string }) => (
    <svg viewBox="0 0 40 50" className={className} {...stroke}>
      <path d="M20 4a13 13 0 0 0-8 23c2 2 3 4 3 7h10c0-3 1-5 3-7A13 13 0 0 0 20 4z" />
      <path d="M15 40h10M16 45h8" />
      <path d="M2 14l4 2M38 14l-4 2M20 0v-2" />
    </svg>
  ),
  Camera: ({ className }: { className?: string }) => (
    <svg viewBox="0 0 50 40" className={className} {...stroke}>
      <path d="M5 12h9l4-6h14l4 6h9v22H5z" />
      <circle cx="25" cy="22" r="7" />
    </svg>
  ),
  Squiggle: ({ className }: { className?: string }) => (
    <svg viewBox="0 0 120 20" className={className} {...stroke}>
      <path d="M2 10c10-10 15 10 25 0s15 10 25 0 15 10 25 0 15 10 25 0 10 6 16 0" />
    </svg>
  ),
  Underline: ({ className }: { className?: string }) => (
    <svg viewBox="0 0 300 20" preserveAspectRatio="none" className={className} {...stroke} strokeWidth={4}>
      <path d="M4 12c60-8 130-10 200-6 30 2 60 4 92 0" />
    </svg>
  ),
};
