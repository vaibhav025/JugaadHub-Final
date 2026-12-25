"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabaseClient";

// Count of the user's active rentals, as owner or renter. RLS limits the rows to ones they're a party to.
// Module-level cache so the navbar and the home strip share one request per user.
const cache = new Map<string, Promise<number>>();

function fetchCount(userId: string) {
  let p = cache.get(userId);
  if (!p) {
    p = Promise.resolve(
      supabase
        .from("rentals")
        .select("id", { count: "exact", head: true })
        .eq("status", "active")
        .or(`owner_id.eq.${userId},renter_id.eq.${userId}`)
    ).then(({ count }) => count ?? 0);
    cache.set(userId, p);
    // Expire quickly so a new booking shows up on the next page view
    setTimeout(() => cache.delete(userId), 30_000);
  }
  return p;
}

export function useActiveRentals(userId: string | undefined) {
  // Tagged with the user it belongs to, so a sign-out or account switch never shows a stale count
  const [result, setResult] = useState<{ userId: string; count: number } | null>(null);

  useEffect(() => {
    if (!userId) return;
    let alive = true;
    fetchCount(userId).then((count) => alive && setResult({ userId, count }));
    return () => {
      alive = false;
    };
  }, [userId]);

  return userId && result?.userId === userId ? result.count : 0;
}
