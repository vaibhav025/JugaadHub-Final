"use client";

import Link from "next/link";
import { useState } from "react";
import { Star, ShieldCheck, MessageCircle, Trash2, Clock, ArrowUpRight, BadgeCheck } from "lucide-react";
import { useApp, type Item } from "@/context/AppContext";
import { api, errorMessage } from "@/lib/api";
import { formatDay } from "@/lib/rental";
import { DEFAULT_MAX_DAYS } from "@/lib/config";
import { addDays, daysBetween, daysLabel, firstFree, isFree, shortDay, today, type RentalDates } from "@/lib/dates";
import { useNow } from "@/lib/useNow";
import ItemValueModal from "@/components/ItemValueModal";
import { Stars } from "@/components/UserRating";
import { useIdentity } from "@/lib/useIdentities";
import ProductPreviewModal from "@/components/ProductPreviewModal";
import StatusBadge, { type AvailabilityStatus } from "@/components/ui/StatusBadge";


const getOptimizedUrl = (url: string) => {
  if (!url || !url.includes("cloudinary")) return url;
  return url.replace("/upload/", "/upload/f_auto,q_auto,w_500/");
};

function getStatus(item: Item, dates: RentalDates | null): { status: AvailabilityStatus; isOverdue: boolean } {
  // With dates chosen, only those days matter
  if (dates) return { status: isFree(item.booked, dates.start, dates.end) && fits(item, dates) ? "available" : "escrow", isOverdue: false };
  if (item.is_available !== false) return { status: "available", isOverdue: false };

  const state = item.rental_state;
  if (!state) return { status: "rented", isOverdue: false };

  // Overdue: return time passed and no return proof yet (computed in the database)
  if (state.overdue) return { status: "overdue", isOverdue: true };
  // Paid but not yet handed over → money sits in escrow
  return { status: state.handed_over ? "rented" : "escrow", isOverdue: false };
}

const fits = (item: Item, dates: RentalDates) => daysBetween(dates.start, dates.end) <= (item.max_days || DEFAULT_MAX_DAYS);

/** Why it can't be rented right now, or on the chosen dates. */
function rentedText(item: Item, isOverdue: boolean, dates: RentalDates | null) {
  if (dates) return fits(item, dates) ? "Booked on your dates" : `Rented for up to ${daysLabel(item.max_days || DEFAULT_MAX_DAYS)}`;
  const state = item.rental_state;
  if (!state) return "Currently rented";
  if (isOverdue) return state.due_at ? `Overdue since ${formatDay(state.due_at)}` : "Overdue";
  if (!state.handed_over) return "Booked, not picked up yet";
  return state.due_at ? `Rented, back by ${formatDay(state.due_at)}` : "Returned, owner is checking it";
}

export default function ProductCard({ item, onDeleteSuccess }: { item: Item; onDeleteSuccess?: (id: string) => void }) {
  const { user, setShowLoginModal, setCheckoutItem, showToast, rentalDates } = useApp();
  const now = useNow();

  const isOwner = user?.id === item.owner_id;
  // Name + enrollment come from the owner's verified email (server-side), not the name stored on the listing
  const owner = useIdentity(item.owner_id, !!user);
  const ownerAlias = owner?.name || "Verified student";
  const { status, isOverdue } = getStatus(item, rentalDates);
  const isRented = status !== "available";
  // New listings are stored with a placeholder 5.0 — only show a rating once someone has reviewed
  const hasReviews = item.reviews > 0;
  const days = rentalDates ? daysBetween(rentalDates.start, rentalDates.end) : 0;
  // An item that's out now, or taken on the chosen dates, can still be booked for later
  const nextFree = isRented ? firstFree(item.booked, 1, addDays(today(now), item.is_available === false && !item.booked ? 1 : 0)) : null;
  const chatHref = `/chat?newUserId=${item.owner_id}&newUserName=${encodeURIComponent(ownerAlias)}`;

  // Two-tap delete: the first tap arms the button, the second removes. Moving away disarms it.
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [editingValue, setEditingValue] = useState(false);

  const handleDelete = async (e: React.MouseEvent) => {
    e.preventDefault();
    if (!confirmingDelete) return setConfirmingDelete(true);

    setDeleting(true);
    try {
      await api(`/api/items/${item.id}`, { method: "DELETE" });
      onDeleteSuccess?.(item.id);
      showToast({ message: `“${item.title}” was removed.`, type: "success" });
    } catch (err) {
      showToast({ message: errorMessage(err, "Couldn't remove this listing. Try again."), type: "error" });
      setConfirmingDelete(false);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <article className="group surface surface-hover relative flex w-[17rem] shrink-0 flex-col overflow-hidden rounded-2xl">
      {/* ── Image ── */}
      <div className="relative h-44 overflow-hidden bg-muted">
        <button
          type="button"
          onClick={() => setPreviewOpen(true)}
          aria-label={`View details for ${item.title}`}
          className="block h-full w-full cursor-zoom-in focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
        >
          <img
            src={getOptimizedUrl(item.image)}
            alt={item.title}
            loading="lazy"
            className={`h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.06] ${isRented ? "saturate-[0.5]" : ""}`}
          />
        </button>
        <div className="pointer-events-none absolute left-2.5 top-2.5 flex flex-col items-start gap-1.5">
          {/* Opaque base: the tinted badge must stay readable over any photo */}
          <span className="rounded-full bg-background shadow-sm">
            <StatusBadge status={status} live={status === "overdue"} />
          </span>
        </div>

        {isOwner && (
          <button
            onClick={handleDelete}
            onBlur={() => setConfirmingDelete(false)}
            onMouseLeave={() => setConfirmingDelete(false)}
            disabled={deleting}
            aria-label={confirmingDelete ? `Confirm removing ${item.title}` : `Remove ${item.title}`}
            className={`absolute right-2.5 top-2.5 flex h-8 items-center justify-center gap-1.5 rounded-full border text-xs font-semibold shadow-sm transition-all duration-200 ${
              confirmingDelete
                ? "border-destructive bg-destructive px-3 text-destructive-foreground"
                : "w-8 border-border bg-background/90 text-destructive-text hover:bg-destructive hover:text-destructive-foreground"
            }`}
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden />
            {confirmingDelete && (deleting ? "Removing…" : "Remove?")}
          </button>
        )}

        {/* Rate badge */}
        <div className="pointer-events-none absolute bottom-2.5 left-2.5 flex items-baseline gap-0.5 rounded-lg border border-border bg-background/95 px-2.5 py-1.5 shadow-sm">
          <span className="text-lg font-bold leading-none text-foreground">₹{item.dailyRent.toLocaleString()}</span>
          <span className="text-[11px] font-medium text-muted-foreground">/day</span>
        </div>
      </div>

      {/* ── Body ── */}
      <div className="relative flex flex-1 flex-col gap-2.5 p-4">
        <div className="flex items-center justify-between gap-2 text-[11px] font-semibold uppercase tracking-wider">
          <span className="text-primary">{item.category}</span>
          {owner?.rating?.ownerReviews ? (
            <span className="normal-case tracking-normal" title="The owner's rating">
              <Stars rating={owner.rating} role="owner" />
            </span>
          ) : hasReviews ? (
            <span className="flex items-center gap-1 normal-case tracking-normal tabular-nums text-muted-foreground">
              <Star className="h-3.5 w-3.5 fill-warning text-warning" aria-hidden />
              <span className="sr-only">Rated</span>
              {item.rating.toFixed(1)}
              <span className="text-muted-foreground/80">
                ({item.reviews}
                <span className="sr-only"> {item.reviews === 1 ? "review" : "reviews"}</span>)
              </span>
            </span>
          ) : (
            <span className="normal-case tracking-normal text-muted-foreground">New listing</span>
          )}
        </div>

        <h3 className="line-clamp-2 text-[15px] font-semibold leading-snug text-foreground">
          <button type="button" onClick={() => setPreviewOpen(true)} className="rounded-sm text-left underline-offset-4 hover:underline">
            {item.title}
          </button>
        </h3>

        <p className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
          {isOwner ? (
            <span>Listed by you</span>
          ) : !user ? (
            <>
              <BadgeCheck className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden />
              <span className="truncate">Verified USICT student</span>
            </>
          ) : (
            <>
              <span className="shrink-0">by</span>
              <span className="truncate font-medium text-foreground">{owner ? owner.name : <span className="skeleton inline-block h-3 w-20 align-middle" />}</span>
              {owner?.enrollment && (
                <span
                  className="inline-flex shrink-0 items-center gap-1 rounded-md bg-secondary px-1.5 py-0.5 font-mono text-[11px] tabular-nums text-secondary-foreground"
                  title="Enrollment number from their verified @std.ggsipu.ac.in email"
                >
                  <BadgeCheck className="h-3 w-3 text-primary" aria-hidden />
                  {owner.enrollment}
                </span>
              )}
            </>
          )}
        </p>

        {/* Deposit protection */}
        <div className="flex items-center gap-2 rounded-lg border border-primary/15 bg-secondary px-2.5 py-2">
          <ShieldCheck className="h-4 w-4 shrink-0 text-primary" aria-hidden />
          <p className="text-[11px] leading-tight text-secondary-foreground">
            <span className="font-semibold">Deposit held until return</span>
            {item.deposit > 0 && <span> · ₹{item.deposit.toLocaleString()} refundable deposit</span>}
          </p>
        </div>

        {/* ── Actions ── */}
        <div className="mt-auto pt-1">
          {!user ? (
            <button onClick={() => setShowLoginModal(true)} className="btn-outline w-full">
              Login to Rent
            </button>
          ) : isOwner ? (
            <button onClick={() => setEditingValue(true)} className="btn-outline w-full px-3 text-xs">
              {item.item_value ? `Worth ₹${item.item_value.toLocaleString()} · Edit` : "Add item value"}
            </button>
          ) : isRented ? (
            <div className="flex items-end gap-2">
              <div className="min-w-0 flex-1 space-y-1.5">
                <p className={`flex items-center gap-1.5 text-xs font-semibold ${isOverdue ? "text-destructive-text" : "text-muted-foreground"}`}>
                  <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden />
                  {rentedText(item, isOverdue, rentalDates)}
                </p>
                <button onClick={() => setCheckoutItem(item)} disabled={!nextFree} className="btn-outline w-full px-3 text-xs">
                  {nextFree ? `Free from ${shortDay(nextFree)}` : "Fully booked"}
                </button>
              </div>
              <Link href={chatHref} aria-label={`Message ${ownerAlias}`} className="icon-btn border border-border">
                <MessageCircle className="h-[18px] w-[18px]" />
              </Link>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <button onClick={() => setCheckoutItem(item)} className="btn-primary flex-1 group/btn">
                {days ? `Rent · ₹${(item.dailyRent * days).toLocaleString()} for ${daysLabel(days)}` : "Rent Now"}
                <ArrowUpRight className="h-4 w-4 transition-transform duration-200 group-hover/btn:-translate-y-0.5 group-hover/btn:translate-x-0.5" />
              </button>
              <Link href={chatHref} aria-label={`Message ${ownerAlias}`} className="icon-btn border border-border">
                <MessageCircle className="h-[18px] w-[18px]" />
              </Link>
            </div>
          )}
        </div>
      </div>
      {editingValue && <ItemValueModal item={item} onClose={() => setEditingValue(false)} />}
      {previewOpen && (
        <ProductPreviewModal
          item={item}
          status={status}
          isOverdue={isOverdue}
          rentedText={rentedText(item, isOverdue, rentalDates)}
          nextFree={nextFree}
          days={days}
          owner={owner}
          chatHref={chatHref}
          onClose={() => setPreviewOpen(false)}
        />
      )}
    </article>
  );
}
