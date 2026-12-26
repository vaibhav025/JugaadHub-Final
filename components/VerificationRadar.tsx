"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AlertTriangle, Clock, X } from "lucide-react";
import { useApp } from "@/context/AppContext";
import { supabase } from "@/lib/supabaseClient";
import { RENTAL_COLUMNS } from "@/lib/columns";
import { useNow } from "@/lib/useNow";
import { formatMeeting, longDay, today } from "@/lib/dates";
import { DAY, autoRefundAt, canConfirmCondition, formatDue, isOverdue, lateFee, rentalTitle, type Rental } from "@/lib/rental";

interface Reminder {
  /** Changes when the situation changes, so a dismissed reminder can come back for something new */
  key: string;
  urgent: boolean;
  title: string;
  body: string;
}

/** The most important thing this person should do about one rental, if anything. */
export function reminderFor(r: Rental, userId: string, now: number): Reminder | null {
  if (r.status !== "active" || r.dispute_status === "open") return null;
  const name = rentalTitle(r);
  const isOwner = r.owner_id === userId;
  const due = r.expected_return_at;

  // Before the handover: meetings and pickup days
  if (!r.before_image && !r.after_image && r.start_date && r.end_date) {
    const at = r.meet_at ? Date.parse(r.meet_at) : NaN;
    if (r.meet_status === "proposed" && r.meet_by !== userId && at > now)
      return { key: `${r.id}:meet:${r.meet_at}`, urgent: false, title: "Meeting suggested", body: `${name}: ${formatMeeting(r.meet_at!)}, ${r.meet_place}. Accept it or suggest another time.` };
    if (r.meet_status === "agreed" && at > now && at - now < DAY)
      return { key: `${r.id}:meet-soon:${r.meet_at}`, urgent: false, title: `Handover: ${name}`, body: `${formatMeeting(r.meet_at!)}, ${r.meet_place}.${isOwner ? "" : " Bring your 4-digit code."}` };
    if (r.meet_status !== "agreed" && r.start_date <= today(now + DAY))
      return { key: `${r.id}:pickup`, urgent: false, title: `Set a meeting for ${name}`, body: `The booking runs until ${longDay(r.end_date)}. If it isn't handed over by then, it's cancelled and refunded.` };
    return null;
  }

  if (isOwner) {
    if (r.returned_at && r.after_image)
      return { key: `${r.id}:returned`, urgent: false, title: `${name} was returned`, body: `Check it and confirm. If something is wrong, report it before ${formatDue(autoRefundAt(r)!)}, when the deposit is refunded.` };
    if (r.ext_status === "requested")
      return { key: `${r.id}:ext`, urgent: false, title: "Extra days requested", body: `The renter wants ${name} for ${r.ext_days} more day${r.ext_days === 1 ? "" : "s"}.` };
    if (isOverdue(r, now) && r.handed_over_at) return { key: `${r.id}:late`, urgent: true, title: `${name} is overdue`, body: `It was due back ${formatDue(due!)}. Message the renter. After 3 days you can report it as not returned.` };
    return null;
  }

  if (isOverdue(r, now) && r.handed_over_at) {
    const fee = lateFee(r, now);
    return { key: `${r.id}:overdue:${fee}`, urgent: true, title: `Return ${name} now`, body: `It was due ${formatDue(due!)}. ${fee ? `Late fee so far: ₹${fee}.` : "A late fee starts 3 hours after that."} Take the return photo when you hand it back.` };
  }
  if (r.ext_status === "approved") return { key: `${r.id}:pay-ext`, urgent: false, title: "Extra days approved", body: `Pay for them on the Wallet page before ${formatDue(due!)}.` };
  if (canConfirmCondition(r, now)) return { key: `${r.id}:condition`, urgent: false, title: `Check ${name}`, body: "Is it in the condition you expected? Record any damage now, so you aren't blamed for it later." };
  if (due && r.handed_over_at && !r.after_image && Date.parse(due) - now < DAY) return { key: `${r.id}:due`, urgent: false, title: `${name} is due back soon`, body: `Return it by ${formatDue(due)}, or ask for extra days on the Wallet page.` };
  return null;
}

const dismissedKey = "jh_dismissed_reminders";
const readDismissed = (): string[] => {
  try {
    return JSON.parse(sessionStorage.getItem(dismissedKey) || "[]");
  } catch {
    return [];
  }
};

/** Shows one reminder at a time about the user's active rentals, on every page except the wallet itself. */
export default function VerificationRadar() {
  const { user } = useApp();
  const pathname = usePathname();
  const now = useNow();
  const [data, setData] = useState<{ userId: string; rentals: Rental[] } | null>(null);
  const [dismissed, setDismissed] = useState<string[]>([]);

  useEffect(() => {
    if (!user) return;
    let alive = true;
    const load = async () => {
      const { data: rows } = await supabase
        .from("rentals")
        .select(`${RENTAL_COLUMNS}, items(title)`)
        .eq("status", "active")
        .or(`owner_id.eq.${user.id},renter_id.eq.${user.id}`)
        .limit(50);
      if (!alive) return;
      setDismissed(readDismissed());
      if (rows) setData({ userId: user.id, rentals: rows as unknown as Rental[] });
    };
    load();
    const t = setInterval(load, 5 * 60_000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [user, pathname]);

  if (!user || data?.userId !== user.id || pathname === "/wallet" || pathname === "/chat") return null;
  const reminder = data.rentals
    .map((r) => reminderFor(r, user.id, now))
    .filter((r): r is Reminder => !!r && !dismissed.includes(r.key))
    .sort((a, b) => Number(b.urgent) - Number(a.urgent))[0];
  if (!reminder) return null;

  const dismiss = () => {
    const next = [...dismissed, reminder.key];
    setDismissed(next);
    try {
      sessionStorage.setItem(dismissedKey, JSON.stringify(next));
    } catch {}
  };
  const Icon = reminder.urgent ? AlertTriangle : Clock;

  return (
    <div
      role="status"
      className={`surface-raised fixed bottom-24 left-1/2 z-40 w-[calc(100%-1.5rem)] max-w-md -translate-x-1/2 rounded-2xl p-4 md:bottom-4 ${reminder.urgent ? "border-destructive/40" : "border-warning/40"}`}
    >
      <div className="flex items-start gap-3">
        <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border ${reminder.urgent ? "border-destructive/30 bg-destructive/10 text-destructive-text" : "border-warning/40 bg-warning/15 text-warning-foreground"}`}>
          <Icon className="h-5 w-5" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold text-foreground">{reminder.title}</p>
          <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{reminder.body}</p>
          <Link href="/wallet" className="mt-2 inline-block text-xs font-semibold text-primary underline-offset-4 hover:underline">
            Open wallet
          </Link>
        </div>
        <button onClick={dismiss} className="icon-btn -mr-1 -mt-1 h-8 w-8" aria-label="Dismiss reminder">
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
