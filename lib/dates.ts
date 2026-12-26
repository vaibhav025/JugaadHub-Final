// Calendar days as "YYYY-MM-DD" strings in India time, the same days the database uses.
// Strings compare correctly with < and >, and have no time zone to get wrong.
import { BOOK_AHEAD_DAYS } from "./config";

export type DateKey = string;

/** Days on which an item is taken, first and last day included. */
export interface BookedRange {
  start: DateKey;
  end: DateKey;
}

export interface RentalDates {
  start: DateKey;
  end: DateKey;
}

const DAY_MS = 86_400_000;
const IST_MS = 5.5 * 3_600_000;
const utc = (d: DateKey) => Date.parse(`${d}T00:00:00Z`);

/** The India-time day of a moment. */
export const dayKey = (ms: number): DateKey => new Date(ms + IST_MS).toISOString().slice(0, 10);
export const today = (now = Date.now()) => dayKey(now);
export const addDays = (d: DateKey, n: number): DateKey => new Date(utc(d) + n * DAY_MS).toISOString().slice(0, 10);
/** Paid days between the first and the last day: 28 to 29 is 1. */
export const daysBetween = (start: DateKey, end: DateKey) => Math.round((utc(end) - utc(start)) / DAY_MS);
export const lastBookableStart = (from: DateKey) => addDays(from, BOOK_AHEAD_DAYS);

export const overlaps = (a: BookedRange, b: BookedRange) => a.start <= b.end && a.end >= b.start;
export const isFree = (booked: BookedRange[] | undefined, start: DateKey, end: DateKey) => !booked?.some((b) => overlaps(b, { start, end }));

/** The first day from which this many paid days are free, or null if there is none in the next 90 days. */
export function firstFree(booked: BookedRange[] | undefined, days: number, from: DateKey): DateKey | null {
  const last = lastBookableStart(from);
  for (let d = from; d <= last; d = addDays(d, 1)) if (isFree(booked, d, addDays(d, days))) return d;
  return null;
}

const format = (d: DateKey, options: Intl.DateTimeFormatOptions) => new Date(utc(d)).toLocaleDateString("en-IN", { ...options, timeZone: "UTC" });
/** "28 Dec" */
export const shortDay = (d: DateKey) => format(d, { day: "numeric", month: "short" });
/** "Mon, 28 Dec" */
export const longDay = (d: DateKey) => format(d, { weekday: "short", day: "numeric", month: "short" });
/** "Monday 28 December 2026", for screen readers */
export const fullDay = (d: DateKey) => format(d, { weekday: "long", day: "numeric", month: "long", year: "numeric" });
export const rangeLabel = (start: DateKey, end: DateKey) => `${shortDay(start)} – ${shortDay(end)}`;
export const daysLabel = (n: number) => `${n} ${n === 1 ? "day" : "days"}`;

/** Weeks of a month (Sunday first). Days outside the month are null. */
export function monthGrid(month: string): (DateKey | null)[][] {
  const first = `${month}-01`;
  const lead = new Date(utc(first)).getUTCDay();
  const [y, m] = month.split("-").map(Number);
  const count = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const cells: (DateKey | null)[] = [...Array<null>(lead).fill(null), ...Array.from({ length: count }, (_, i) => addDays(first, i))];
  while (cells.length % 7) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7));
}
export const monthName = (month: string) => format(`${month}-01`, { month: "long", year: "numeric" });
export const nextMonth = (month: string, n = 1) => {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7);
};

/** "2026-12-28" + "16:30" in India time → ISO moment */
export const istMoment = (day: DateKey, time: string) => new Date(`${day}T${time}:00+05:30`).toISOString();
export const istTime = (iso: string) => new Date(Date.parse(iso) + IST_MS).toISOString().slice(11, 16);
/** "Mon, 28 Dec, 4:30 pm" */
export const formatMeeting = (iso: string) =>
  new Date(iso).toLocaleString("en-IN", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });
