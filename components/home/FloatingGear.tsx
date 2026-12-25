"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";

// Served from /public by URL (not imported as modules: importing from /public put the dev server in a reload loop).
// Intrinsic sizes of the files in public/hero (shadow baked in, ~12% transparent padding per side).
const IMG = {
  camera: { src: "/hero/camera.webp", w: 792, h: 666 },
  drill: { src: "/hero/drill.webp", w: 792, h: 579 },
  calculator: { src: "/hero/calculator.webp", w: 467, h: 792 },
  arduino: { src: "/hero/arduino.webp", w: 792, h: 700 },
  speaker: { src: "/hero/speaker.webp", w: 792, h: 488 },
  guitar: { src: "/hero/guitar.webp", w: 406, h: 792 },
};

// Cut-out gear drifting behind the hero (credits: public/hero/CREDITS.md, /credits).
// Motion is pure CSS (`.gear` / `gear-float` in globals.css): an uneven 4-point loop with a slight
// scale "breath", 11–16s per item. Transform + opacity only, never per-frame JS.
interface Gear {
  img: (typeof IMG)[keyof typeof IMG];
  /** Visibility, position and width at every breakpoint. Phones show two quiet items at the edges,
      sm–lg only the top corners (the sides are too narrow), lg+ all six. */
  className: string;
  width: number;
  drift: { dx: number; dy: number; r0: number; r1: number; dur: number; delay: number };
}

const GEAR: Gear[] = [
  {
    img: IMG.camera, width: 260,
    className: "-right-9 top-0 w-[104px] opacity-40 sm:right-auto sm:left-[3%] sm:top-[6%] sm:w-[149px] sm:opacity-100 md:w-[186px] lg:w-[260px]",
    drift: { dx: 22, dy: 18, r0: -8, r1: -2, dur: 13, delay: -3 },
  },
  {
    img: IMG.drill, width: 211,
    className: "hidden lg:block lg:left-[1%] lg:top-[38%] lg:w-[198px]",
    drift: { dx: 26, dy: 16, r0: 4, r1: 11, dur: 15, delay: -9 },
  },
  {
    img: IMG.calculator, width: 114,
    className: "-left-4 bottom-[20%] w-[52px] opacity-40 sm:hidden lg:block lg:left-[13%] lg:bottom-[9%] lg:w-[109px] lg:opacity-100",
    drift: { dx: -18, dy: 22, r0: -15, r1: -7, dur: 11, delay: -6 },
  },
  {
    img: IMG.arduino, width: 223,
    className: "hidden sm:block sm:right-[4%] sm:top-[5%] sm:w-[136px] md:w-[161px] lg:w-[223px]",
    drift: { dx: -24, dy: 20, r0: 11, r1: 4, dur: 14, delay: -2 },
  },
  {
    img: IMG.speaker, width: 236,
    className: "hidden lg:block lg:right-[1%] lg:top-[38%] lg:w-[236px]",
    drift: { dx: -20, dy: -18, r0: -6, r1: 1, dur: 16, delay: -11 },
  },
  {
    img: IMG.guitar, width: 104,
    className: "hidden lg:block lg:right-[17%] lg:bottom-[4%] lg:w-[94px]",
    drift: { dx: 16, dy: -22, r0: 17, r1: 9, dur: 12, delay: -7 },
  },
];

export default function FloatingGear() {
  // Pause the loop while the hero is scrolled away (one observer callback, not per-frame work)
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting));
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      aria-hidden
      data-paused={visible ? undefined : ""}
      className="gear-layer pointer-events-none absolute inset-0 -z-10 overflow-hidden"
    >
      {GEAR.map((g, i) => (
        <span
          key={i}
          className={`gear absolute ${g.className}`}
          style={
            {
              "--dx": `${g.drift.dx}px`,
              "--dy": `${g.drift.dy}px`,
              "--r0": `${g.drift.r0}deg`,
              "--r1": `${g.drift.r1}deg`,
              "--dur": `${g.drift.dur}s`,
              "--delay": `${g.drift.delay}s`,
            } as React.CSSProperties
          }
        >
          <Image
            src={g.img.src}
            alt=""
            width={g.img.w}
            height={g.img.h}
            sizes={`${g.width}px`}
            priority={i < 2}
            style={{ width: "100%", height: "auto" }}
          />
        </span>
      ))}
    </div>
  );
}
