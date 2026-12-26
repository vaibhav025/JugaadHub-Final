"use client";

import { useRef, useState, type KeyboardEvent } from "react";
import {
  addDays, daysBetween, fullDay, isFree, lastBookableStart, monthGrid, monthName, nextMonth,
  type BookedRange, type DateKey,
} from "@/lib/dates";

export interface DateSelection {
  start: DateKey | null;
  end: DateKey | null;
}

interface Props {
  value: DateSelection;
  onChange: (value: DateSelection) => void;
  today: DateKey;
  /** Days that are taken, for one item */
  booked?: BookedRange[];
  /** Longest rental, in paid days */
  maxDays: number;
  /** Two months side by side from the sm breakpoint */
  wide?: boolean;
}

const WEEKDAYS = ["S", "M", "T", "W", "T", "F", "S"];
const MONTHS = 4;

/** Pick a first and a last day. The next tap after a full selection starts over. Arrow keys move between days. */
export default function RentalCalendar({ value, onChange, today, booked, maxDays, wide = false }: Props) {
  const { start, end } = value;
  const root = useRef<HTMLDivElement>(null);
  // The one day that Tab reaches; arrow keys move it
  const [cursor, setCursor] = useState<DateKey>(start ?? today);
  const thisMonth = today.slice(0, 7);
  const lastStart = lastBookableStart(today);
  const lastDay = addDays(nextMonth(thisMonth, MONTHS) + "-01", -1);

  const isBooked = (d: DateKey) => !!booked && !isFree(booked, d, d);
  const canStart = (d: DateKey) => d >= today && d <= lastStart && isFree(booked, d, addDays(d, 1));
  const canEnd = (d: DateKey) => !!start && !end && d > start && daysBetween(start, d) <= maxDays && isFree(booked, start, d);

  const pick = (d: DateKey) => {
    setCursor(d);
    if (canEnd(d)) onChange({ start, end: d });
    else if (canStart(d)) onChange({ start: d, end: null });
  };

  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>, d: DateKey) => {
    const step = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 7, ArrowUp: -7 }[e.key];
    if (!step) return;
    e.preventDefault();
    const next = addDays(d, step);
    if (next < today || next > lastDay) return;
    setCursor(next);
    root.current?.querySelector<HTMLButtonElement>(`[data-day="${next}"]`)?.focus();
  };

  return (
    <div ref={root} className={`grid gap-x-8 gap-y-6 ${wide ? "sm:grid-cols-2" : ""}`}>
      {Array.from({ length: MONTHS }, (_, i) => nextMonth(thisMonth, i)).map((month) => (
        <div key={month} role="group" aria-label={monthName(month)}>
          <p className="mb-2 text-center text-sm font-bold text-foreground" aria-hidden>{monthName(month)}</p>
          <div className="grid grid-cols-7 text-center text-[11px] font-semibold text-muted-foreground" aria-hidden>
            {WEEKDAYS.map((w, i) => <span key={i} className="py-1">{w}</span>)}
          </div>
          <div className="grid grid-cols-7 gap-y-1">
            {monthGrid(month).flat().map((d, i) => {
              if (!d) return <span key={i} />;
              const taken = isBooked(d);
              const enabled = canEnd(d) || canStart(d);
              const edge = d === start || d === end;
              const between = !!start && !!end && d > start && d < end;
              const label = [fullDay(d), d === today && "today", taken && "booked", d === start && "first day", d === end && "last day", !enabled && !edge && !taken && "not available"].filter(Boolean).join(", ");
              return (
                <span
                  key={i}
                  className={`flex justify-center ${between ? "bg-secondary" : ""} ${start && end && d === start ? "rounded-l-full bg-secondary" : ""} ${start && end && d === end ? "rounded-r-full bg-secondary" : ""}`}
                >
                  <button
                    type="button"
                    data-day={d}
                    tabIndex={d === cursor ? 0 : -1}
                    aria-label={label}
                    aria-pressed={edge || between}
                    aria-disabled={!enabled && !edge}
                    onClick={() => pick(d)}
                    onKeyDown={(e) => onKeyDown(e, d)}
                    className={`relative flex h-10 w-10 items-center justify-center rounded-full text-sm tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                      edge
                        ? "bg-primary font-bold text-primary-foreground"
                        : taken
                          ? "cursor-not-allowed bg-muted text-muted-foreground line-through"
                          : enabled
                            ? "font-medium text-foreground hover:bg-accent hover:text-accent-foreground"
                            : `cursor-not-allowed ${between ? "text-secondary-foreground" : "text-muted-foreground opacity-50"}`
                    }`}
                  >
                    {Number(d.slice(8))}
                    {d === today && <span className={`absolute bottom-1 h-1 w-1 rounded-full ${edge ? "bg-primary-foreground" : "bg-primary"}`} aria-hidden />}
                  </button>
                </span>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}

/** First day / last day boxes, and what the selection means in paid days. */
export function DateBoxes({ value, format }: { value: DateSelection; format: (d: DateKey) => string }) {
  return (
    <div className="grid grid-cols-2 gap-2" aria-live="polite">
      {(["start", "end"] as const).map((k) => {
        const next = k === "start" ? !value.start : !!value.start && !value.end;
        return (
          <div key={k} className={`rounded-xl border px-3 py-2 ${next ? "border-primary ring-2 ring-primary/20" : "border-border"} bg-card`}>
            <p className="text-[11px] font-semibold text-muted-foreground">{k === "start" ? "First day" : "Last day"}</p>
            <p className={`text-sm font-bold ${value[k] ? "text-foreground" : "text-muted-foreground"}`}>{value[k] ? format(value[k]) : "Pick a day"}</p>
          </div>
        );
      })}
    </div>
  );
}

export function CalendarLegend() {
  return (
    <p className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
      <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-full bg-primary" aria-hidden /> Your dates</span>
      <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-full border border-border bg-muted" aria-hidden /> Booked</span>
    </p>
  );
}
