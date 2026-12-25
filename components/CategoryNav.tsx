"use client";

import { Camera, FlaskConical, Cpu, BookOpen, Wrench, Music2, ChevronRight } from "lucide-react";
import type { Category } from "@/context/AppContext";

// One muted earth accent per category (tokens in app/globals.css → "Category tiles").
const CATEGORIES: { label: Category; blurb: string; icon: React.ElementType; accent: string }[] = [
  { label: "Videography", blurb: "Cameras, gimbals, tripods", icon: Camera, accent: "--cat-videography" },
  { label: "Lab Gear", blurb: "Lab kits, calculators, coats", icon: FlaskConical, accent: "--cat-lab" },
  { label: "Electronics", blurb: "Laptops, chargers, speakers", icon: Cpu, accent: "--cat-electronics" },
  { label: "Books", blurb: "Textbooks for one semester", icon: BookOpen, accent: "--cat-books" },
  { label: "Tools", blurb: "Drills, toolkits, hostel fixes", icon: Wrench, accent: "--cat-tools" },
  { label: "Music", blurb: "Guitars, keyboards, mics", icon: Music2, accent: "--cat-music" },
];

interface Props {
  /** Controlled by the page so the feed's "Show all" can reset it */
  active: Category | null;
  onCategorySelect: (cat: Category | null) => void;
}

export default function CategoryNav({ active, onCategorySelect: select }: Props) {
  return (
    <section aria-labelledby="categories-heading" className="mx-auto max-w-7xl px-4 pb-2 pt-4 sm:pt-6">
      <div className="mb-3">
        <h2 id="categories-heading" className="font-display text-lg font-bold text-foreground sm:text-xl">
          What do you need?
        </h2>
      </div>

      {/* Phones: one swipeable row so the feed stays in the first screen. sm+: a grid. */}
      <div className="no-scrollbar -mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-3 pt-1 sm:mx-0 sm:grid sm:grid-cols-3 sm:overflow-visible sm:px-0 lg:grid-cols-6">
        {CATEGORIES.map(({ label, blurb, icon: Icon, accent }) => (
          <button
            key={label}
            type="button"
            onClick={() => select(active === label ? null : label)}
            aria-pressed={active === label}
            style={{ "--cat": `var(${accent})` } as React.CSSProperties}
            className="cat-tile h-[7.25rem] w-[9.5rem] shrink-0 snap-start p-3.5 sm:h-32 sm:w-auto lg:h-36"
          >
            <span className="flex items-center justify-between gap-1">
              <span className="text-[15px] font-semibold leading-tight">{label}</span>
              <ChevronRight className="cat-tile-arrow h-4 w-4 shrink-0" aria-hidden />
            </span>
            <span className="cat-tile-sub mt-1 max-w-[85%] text-xs leading-snug">{blurb}</span>
            <Icon
              className="cat-tile-art pointer-events-none absolute -bottom-1 right-2 h-12 w-12 sm:h-14 sm:w-14"
              strokeWidth={1.4}
              aria-hidden
            />
          </button>
        ))}
      </div>
    </section>
  );
}
