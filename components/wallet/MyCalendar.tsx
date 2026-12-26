"use client";

import { useState } from "react";
import { ChevronLeft, ChevronRight, MapPin } from "lucide-react";
import { dayKey, formatMeeting, fullDay, longDay, monthGrid, monthName, nextMonth, rangeLabel, today, type DateKey } from "@/lib/dates";
import { moneyView, rentalTitle, type Rental } from "@/lib/rental";

interface Props {
  rentals: Rental[];
  userId: string;
  now: number;
  party: (r: Rental) => string;
}

interface Entry {
  rental: Rental;
  start: DateKey;
  end: DateKey;
  lending: boolean;
  /** Day of an upcoming or past agreed/suggested meeting */
  meeting: DateKey | null;
}

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** Everything this person rented or lent, by day. Only the wallet's own rentals are ever loaded here. */
export default function MyCalendar({ rentals, userId, now, party }: Props) {
  const current = today(now);
  const [month, setMonth] = useState(current.slice(0, 7));
  const [day, setDay] = useState<DateKey | null>(null);

  const entries: Entry[] = rentals
    .filter((r) => r.start_date && r.end_date && ["active", "completed"].includes(r.status))
    .map((r) => {
      const returned = r.returned_at ? dayKey(Date.parse(r.returned_at)) : null;
      // Still out and late: it runs until today
      const end = returned ?? (r.status === "active" && r.before_image && r.end_date! < current ? current : r.end_date!);
      return {
        rental: r,
        start: r.start_date!,
        end: end < r.start_date! ? r.start_date! : end,
        lending: r.owner_id === userId,
        meeting: r.meet_at && r.meet_status ? dayKey(Date.parse(r.meet_at)) : null,
      };
    })
    .sort((a, b) => a.start.localeCompare(b.start));
  const on = (d: DateKey) => entries.filter((e) => e.start <= d && e.end >= d);

  const shown = day ? on(day) : entries.filter((e) => e.start.slice(0, 7) <= month && e.end.slice(0, 7) >= month);
  const move = (n: number) => {
    setMonth(nextMonth(month, n));
    setDay(null);
  };

  return (
    <div className="space-y-4">
      <div className="surface p-4 sm:p-5">
        <div className="mb-3 flex items-center justify-between">
          <button onClick={() => move(-1)} className="icon-btn border border-border" aria-label="Previous month"><ChevronLeft className="h-4 w-4" /></button>
          <h2 className="font-display text-base font-bold text-foreground" aria-live="polite">{monthName(month)}</h2>
          <button onClick={() => move(1)} className="icon-btn border border-border" aria-label="Next month"><ChevronRight className="h-4 w-4" /></button>
        </div>
        <div className="grid grid-cols-7 text-center text-[11px] font-semibold text-muted-foreground" aria-hidden>
          {WEEKDAYS.map((w) => <span key={w} className="py-1">{w}</span>)}
        </div>
        <div className="grid grid-cols-7 gap-1">
          {monthGrid(month).flat().map((d, i) => {
            if (!d) return <span key={i} />;
            const list = on(d);
            const borrowed = list.some((e) => !e.lending);
            const lent = list.some((e) => e.lending);
            const meeting = list.some((e) => e.meeting === d);
            const label = [fullDay(d), d === current && "today", borrowed && "renting", lent && "lending", meeting && "meeting"].filter(Boolean).join(", ");
            return (
              <button
                key={i}
                type="button"
                onClick={() => setDay(day === d ? null : d)}
                aria-label={label}
                aria-pressed={day === d}
                className={`flex h-12 flex-col items-center justify-center gap-1 rounded-lg border text-sm tabular-nums transition-colors hover:border-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                  day === d ? "border-primary ring-2 ring-primary/20" : d === current ? "border-primary/40" : "border-transparent"
                } ${list.length ? "bg-secondary font-semibold text-secondary-foreground" : "text-foreground"}`}
              >
                {Number(d.slice(8))}
                <span className="flex h-1.5 gap-1" aria-hidden>
                  {borrowed && <span className="h-1.5 w-1.5 rounded-full bg-primary" />}
                  {lent && <span className="h-1.5 w-1.5 rounded-full bg-warning" />}
                  {meeting && <span className="h-1.5 w-1.5 rounded-full border border-foreground" />}
                </span>
              </button>
            );
          })}
        </div>
        <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
          <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-primary" aria-hidden /> Renting</span>
          <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-warning" aria-hidden /> Lending</span>
          <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full border border-foreground" aria-hidden /> Meeting</span>
          <span>Only you can see this calendar.</span>
        </p>
      </div>

      <div>
        <h3 className="mb-2 text-sm font-bold text-foreground">{day ? longDay(day) : `In ${monthName(month)}`}</h3>
        {shown.length === 0 ? (
          <p className="surface p-6 text-center text-sm text-muted-foreground">Nothing rented or lent {day ? "on this day" : "this month"}.</p>
        ) : (
          <ul className="surface divide-y divide-border">
            {shown.map(({ rental: r, start, end, lending }) => (
              <li key={r.id} className="flex items-start gap-3 px-4 py-3 text-sm">
                <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${lending ? "bg-warning" : "bg-primary"}`} aria-hidden />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-foreground">{rentalTitle(r)}</p>
                  <p className="text-xs text-muted-foreground">
                    {lending ? `Lent to ${party(r)}` : `Rented from ${party(r)}`} · {start === end ? longDay(start) : rangeLabel(start, end)}
                  </p>
                  {r.meet_at && r.meet_status && r.status === "active" && !r.before_image && (
                    <p className="mt-1 flex items-start gap-1 text-xs text-foreground">
                      <MapPin className="mt-0.5 h-3 w-3 shrink-0 text-primary" aria-hidden />
                      <span>{r.meet_status === "agreed" ? "Meet" : "Suggested"}: {formatMeeting(r.meet_at)}, {r.meet_place}</span>
                    </p>
                  )}
                </div>
                <span className="shrink-0 text-xs font-medium text-muted-foreground">{moneyView(r, lending, now).label}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
