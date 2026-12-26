"use client";

import Link from "next/link";
import { createPortal } from "react-dom";
import { ArrowUpRight, BadgeCheck, CalendarDays, Clock, MessageCircle, Repeat, ShieldCheck, Star } from "lucide-react";
import Modal from "@/components/ui/Modal";
import ReportListing from "@/components/ReportListing";
import StatusBadge, { type AvailabilityStatus } from "@/components/ui/StatusBadge";
import { useApp, type Item } from "@/context/AppContext";
import { DEFAULT_MAX_DAYS } from "@/lib/config";
import { daysLabel, shortDay, type DateKey } from "@/lib/dates";
import UserRating from "@/components/UserRating";
import type { PublicIdentity } from "@/lib/identity";

interface Props {
  item: Item;
  status: AvailabilityStatus;
  isOverdue: boolean;
  /** Why it can't be booked now, and when it is due back */
  rentedText: string;
  /** First day it can be booked again, when it can't be rented now */
  nextFree: DateKey | null;
  /** Paid days chosen above the listings, or 0 */
  days: number;
  owner?: PublicIdentity;
  chatHref: string;
  onClose: () => void;
}

const largeImage = (url: string) =>
  url && url.includes("cloudinary") ? url.replace("/upload/", "/upload/f_auto,q_auto,w_1000/") : url;

/** Full listing details: big photo, description, terms and the owner's verified identity. */
export default function ProductPreviewModal({ item, status, isOverdue, rentedText, nextFree, days, owner, chatHref, onClose }: Props) {
  const { user, setCheckoutItem, setShowLoginModal } = useApp();
  const isOwner = user?.id === item.owner_id;
  const isRented = status !== "available";
  const maxDays = item.max_days || DEFAULT_MAX_DAYS;
  const hasReviews = item.reviews > 0;

  const rent = () => {
    onClose();
    if (user) setCheckoutItem(item);
    else setShowLoginModal(true);
  };

  const footer = isOwner ? (
    <p className="text-center text-sm font-medium text-muted-foreground">This is your listing</p>
  ) : isRented ? (
    <div className="flex flex-wrap items-center gap-2">
      <p className={`flex w-full items-center gap-1.5 text-sm font-semibold ${isOverdue ? "text-destructive-text" : "text-muted-foreground"}`}>
        <Clock className="h-4 w-4 shrink-0" aria-hidden />
        {rentedText}
      </p>
      <button onClick={rent} disabled={!nextFree} className="btn-primary flex-1 rounded-lg px-4 py-2.5">
        {nextFree ? `Book from ${shortDay(nextFree)}` : "Fully booked"}
      </button>
      {user && (
        <Link href={chatHref} onClick={onClose} className="btn-outline rounded-lg px-4 py-2.5">
          <MessageCircle className="h-4 w-4" aria-hidden /> Message
        </Link>
      )}
    </div>
  ) : (
    <div className="flex flex-col-reverse gap-2 sm:flex-row">
      {user ? (
        <Link href={chatHref} onClick={onClose} className="btn-outline rounded-lg px-4 py-2.5 sm:flex-1">
          <MessageCircle className="h-4 w-4" aria-hidden /> Message owner
        </Link>
      ) : null}
      <button onClick={rent} className="btn-primary group/btn rounded-lg px-4 py-2.5 sm:flex-1">
        {days ? `Rent · ₹${(item.dailyRent * days).toLocaleString()} for ${daysLabel(days)}` : `Rent Now · ₹${item.dailyRent.toLocaleString()}/day`}
        <ArrowUpRight className="h-4 w-4 transition-transform duration-200 group-hover/btn:-translate-y-0.5 group-hover/btn:translate-x-0.5" aria-hidden />
      </button>
    </div>
  );

  return createPortal(
    <Modal title={item.title} size="lg" onClose={onClose} footer={footer}>
      <div className="grid gap-5 sm:grid-cols-[1.1fr_1fr]">
        {/* Photo */}
        <div className="relative overflow-hidden rounded-xl bg-muted">
          <img
            src={largeImage(item.image)}
            alt={item.title}
            className={`aspect-square h-full w-full object-cover ${isRented ? "saturate-[0.6]" : ""}`}
          />
          <span className="absolute left-3 top-3 rounded-full bg-background shadow-sm">
            <StatusBadge status={status} live={status === "overdue"} />
          </span>
        </div>

        {/* Details */}
        <div className="flex min-w-0 flex-col gap-4">
          <div>
            <div className="flex items-center justify-between gap-2 text-[11px] font-semibold uppercase tracking-wider">
              <span className="text-primary">{item.category}</span>
              {hasReviews ? (
                <span className="flex items-center gap-1 normal-case tracking-normal tabular-nums text-muted-foreground">
                  <Star className="h-3.5 w-3.5 fill-warning text-warning" aria-hidden />
                  {item.rating.toFixed(1)} ({item.reviews} {item.reviews === 1 ? "review" : "reviews"})
                </span>
              ) : (
                <span className="normal-case tracking-normal text-muted-foreground">New listing</span>
              )}
            </div>
            <p className="mt-2 flex items-baseline gap-1">
              <span className="font-display text-3xl font-bold tabular-nums text-foreground">₹{item.dailyRent.toLocaleString()}</span>
              <span className="text-sm font-medium text-muted-foreground">/day</span>
            </p>
          </div>

          {item.description?.trim() ? (
            <p className="whitespace-pre-line break-words text-sm leading-relaxed text-muted-foreground">{item.description.trim()}</p>
          ) : (
            <p className="text-sm italic text-muted-foreground">The owner hasn&rsquo;t added a description. Message them to ask about condition and accessories.</p>
          )}

          <dl className="grid grid-cols-2 gap-2 text-sm">
            <div className="surface-muted rounded-lg p-3">
              <dt className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <ShieldCheck className="h-3.5 w-3.5 text-primary" aria-hidden /> Refundable deposit
              </dt>
              <dd className="mt-0.5 font-semibold tabular-nums text-foreground">{item.deposit > 0 ? `₹${item.deposit.toLocaleString()}` : "None"}</dd>
            </div>
            <div className="surface-muted rounded-lg p-3">
              <dt className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <CalendarDays className="h-3.5 w-3.5 text-primary" aria-hidden /> Rent for up to
              </dt>
              <dd className="mt-0.5 font-semibold tabular-nums text-foreground">
                {maxDays} {maxDays === 1 ? "day" : "days"}
              </dd>
            </div>
            {!!item.rentals_count && (
              <div className="surface-muted col-span-2 rounded-lg p-3">
                <dt className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <Repeat className="h-3.5 w-3.5 text-primary" aria-hidden /> Rented before
                </dt>
                <dd className="mt-0.5 font-semibold tabular-nums text-foreground">
                  {item.rentals_count} {item.rentals_count === 1 ? "time" : "times"}
                </dd>
              </div>
            )}
          </dl>

          {/* Owner */}
          <div className="rounded-xl border border-border p-3">
            <p className="text-xs font-medium text-muted-foreground">Listed by</p>
            {isOwner ? (
              <p className="mt-1 text-sm font-semibold text-foreground">You</p>
            ) : !user ? (
              <div className="mt-1 flex items-center justify-between gap-2">
                <p className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
                  <BadgeCheck className="h-4 w-4 text-primary" aria-hidden /> Verified USICT student
                </p>
                <button onClick={() => { onClose(); setShowLoginModal(true); }} className="text-xs font-semibold text-primary underline-offset-4 hover:underline">
                  Log in to see who
                </button>
              </div>
            ) : (
              <div className="mt-1.5 flex items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-secondary font-bold text-secondary-foreground ring-1 ring-border">
                  {owner?.name.charAt(0) ?? "?"}
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-foreground">
                    {owner ? owner.name : <span className="skeleton inline-block h-3.5 w-24 align-middle" />}
                  </p>
                  {owner?.enrollment ? (
                    <p className="flex items-center gap-1 font-mono text-xs tabular-nums text-muted-foreground">
                      <BadgeCheck className="h-3.5 w-3.5 text-primary" aria-hidden />
                      {owner.enrollment}
                      <span className="font-sans">· verified campus email</span>
                    </p>
                  ) : owner && !owner.campus ? (
                    <p className="text-xs text-muted-foreground">Not a campus-verified account</p>
                  ) : null}
                </div>
              </div>
            )}
            {!isOwner && user && item.owner_id && owner?.rating && (
              <div className="mt-3">
                <UserRating userId={item.owner_id} rating={owner.rating} role="owner" />
              </div>
            )}
          </div>
          {user && !isOwner && <ReportListing itemId={item.id} />}
        </div>
      </div>
    </Modal>,
    document.body
  );
}
