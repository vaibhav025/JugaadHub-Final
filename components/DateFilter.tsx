"use client";

import { useState } from "react";
import { CalendarDays, X } from "lucide-react";
import Modal from "@/components/ui/Modal";
import RentalCalendar, { DateBoxes, type DateSelection } from "@/components/ui/RentalCalendar";
import { useApp } from "@/context/AppContext";
import { daysBetween, daysLabel, longDay, rangeLabel, today } from "@/lib/dates";
import { useNow } from "@/lib/useNow";

const MAX_DAYS = 60;

function DatesModal({ onClose }: { onClose: () => void }) {
  const { rentalDates, setRentalDates } = useApp();
  const now = useNow();
  const [value, setValue] = useState<DateSelection>(rentalDates ?? { start: null, end: null });
  const days = value.start && value.end ? daysBetween(value.start, value.end) : 0;

  const apply = () => {
    if (!value.start || !value.end) return;
    setRentalDates({ start: value.start, end: value.end });
    onClose();
  };

  return (
    <Modal
      title="Select rental dates"
      icon={<CalendarDays className="h-4 w-4" />}
      size="lg"
      onClose={onClose}
      footer={
        <button onClick={apply} disabled={!days} className="btn-primary w-full rounded-xl py-3">
          {days ? `Show gear for ${daysLabel(days)}` : value.start ? "Now pick the last day" : "Pick the first day"}
        </button>
      }
    >
      <div className="space-y-4">
        <DateBoxes value={value} format={longDay} />
        <p className="rounded-lg bg-secondary px-3 py-2 text-xs font-medium text-secondary-foreground">
          {days ? `You pay for ${daysLabel(days)}. Return the item by the end of ${longDay(value.end!)}.` : "Collect the item on the first day and return it by the end of the last day."}
        </p>
        <RentalCalendar value={value} onChange={setValue} today={today(now)} maxDays={MAX_DAYS} wide />
      </div>
    </Modal>
  );
}

/** "Rent for: …" above the listings. The chosen dates set the price and availability on every card. */
export default function DateFilter() {
  const { rentalDates, setRentalDates } = useApp();
  const [open, setOpen] = useState(false);

  return (
    <div className="mb-6 flex items-center gap-2 px-4">
      <button onClick={() => setOpen(true)} className="btn-outline max-w-full rounded-xl px-4 py-2.5 text-sm">
        <CalendarDays className="h-4 w-4 shrink-0 text-primary" aria-hidden />
        <span className="text-muted-foreground">Rent for:</span>
        <span className="truncate font-semibold text-foreground">
          {rentalDates ? `${rangeLabel(rentalDates.start, rentalDates.end)} · ${daysLabel(daysBetween(rentalDates.start, rentalDates.end))}` : "Select dates"}
        </span>
      </button>
      {rentalDates && (
        <button onClick={() => setRentalDates(null)} className="icon-btn border border-border" aria-label="Clear dates">
          <X className="h-4 w-4" />
        </button>
      )}
      {open && <DatesModal onClose={() => setOpen(false)} />}
    </div>
  );
}
