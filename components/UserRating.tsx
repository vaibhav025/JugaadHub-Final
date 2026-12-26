"use client";

import { useState } from "react";
import { Star } from "lucide-react";
import { api } from "@/lib/api";
import type { Rating } from "@/lib/identity";

interface Review {
  id: string;
  role: "renter" | "owner";
  stars: number;
  comment: string | null;
}

/** "★ 4.5 (3)" for one role, or "No reviews yet". */
export function Stars({ rating, role }: { rating?: Rating; role: "renter" | "owner" }) {
  const stars = role === "renter" ? rating?.renterStars : rating?.ownerStars;
  const count = role === "renter" ? rating?.renterReviews : rating?.ownerReviews;
  if (stars == null || !count) return <span className="text-xs text-muted-foreground">No reviews yet</span>;
  return (
    <span className="inline-flex items-center gap-1 text-xs font-semibold tabular-nums text-foreground">
      <Star className="h-3.5 w-3.5 fill-warning text-warning" aria-hidden />
      <span className="sr-only">Rated</span> {stars.toFixed(1)}
      <span className="font-normal text-muted-foreground">({count}<span className="sr-only"> {count === 1 ? "review" : "reviews"}</span>)</span>
    </span>
  );
}

const facts = (r: Rating) =>
  [
    r.lateReturns && `${r.lateReturns} late ${r.lateReturns === 1 ? "return" : "returns"}`,
    r.lostDisputes && `${r.lostDisputes} lost ${r.lostDisputes === 1 ? "dispute" : "disputes"}`,
    r.unpaidFees && "Unpaid late fee",
  ].filter(Boolean) as string[];

/** Stars, what is on record, and the written reviews on request. */
export default function UserRating({ userId, rating, role }: { userId: string; rating?: Rating; role: "renter" | "owner" }) {
  const [reviews, setReviews] = useState<Review[] | "loading" | "failed" | null>(null);
  if (!rating) return null;
  const total = rating.renterReviews + rating.ownerReviews;
  // Late returns and disputes happen while renting, so they matter to an owner
  const record = role === "renter" ? facts(rating) : [];

  const load = () => {
    setReviews("loading");
    api<{ reviews: Review[] }>(`/api/reviews?user=${userId}`).then((r) => setReviews(r.reviews), () => setReviews("failed"));
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <Stars rating={rating} role={role} />
        {record.map((f) => (
          <span key={f} className="chip border-warning/40 bg-warning/15 text-warning-foreground">{f}</span>
        ))}
        {total > 0 && !Array.isArray(reviews) && (
          <button type="button" onClick={load} disabled={reviews === "loading"} className="text-xs font-semibold text-primary underline-offset-4 hover:underline">
            {reviews === "loading" ? "Loading…" : reviews === "failed" ? "Couldn't load. Try again" : "Read reviews"}
          </button>
        )}
      </div>
      {Array.isArray(reviews) && (
        <ul className="max-h-48 space-y-2 overflow-y-auto">
          {reviews.map((r) => (
            <li key={r.id} className="surface-muted rounded-lg p-2.5 text-xs text-foreground">
              <span className="font-semibold">{r.stars} of 5</span>
              <span className="text-muted-foreground"> · as {r.role === "owner" ? "an owner" : "a renter"}</span>
              {r.comment && <p className="mt-1 whitespace-pre-line break-words leading-relaxed">{r.comment}</p>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
