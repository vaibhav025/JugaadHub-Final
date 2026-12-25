"use client";

import { useEffect, useSyncExternalStore } from "react";
import { api } from "@/lib/api";
import type { PublicIdentity } from "@/lib/identity";

// One shared store for the whole page: every card and chat row asks for ids,
// and the requests made in the same tick go to /api/profiles as one batch.
const store = new Map<string, PublicIdentity>();
const inFlight = new Set<string>();
const listeners = new Set<() => void>();
let queued = new Set<string>();
let timer: ReturnType<typeof setTimeout> | null = null;
let version = 0;

const emit = () => {
  version++;
  listeners.forEach((l) => l());
};

async function flush() {
  timer = null;
  const ids = [...queued];
  queued = new Set();
  for (let i = 0; i < ids.length; i += 100) {
    const chunk = ids.slice(i, i + 100);
    try {
      const { profiles } = await api<{ profiles: PublicIdentity[] }>("/api/profiles", { body: { ids: chunk } });
      for (const p of profiles) store.set(p.id, p);
    } catch {
      // Signed out or offline: callers keep their fallback and ask again on the next change.
    } finally {
      chunk.forEach((id) => inFlight.delete(id));
    }
  }
  emit();
}

function request(ids: string[]) {
  let added = false;
  for (const id of ids) {
    if (!id || store.has(id) || inFlight.has(id)) continue;
    inFlight.add(id);
    queued.add(id);
    added = true;
  }
  if (added && !timer) timer = setTimeout(flush, 0);
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

/**
 * Display identities (name + enrollment number) for the given user ids.
 * Pass `enabled = false` while signed out — the API is for signed-in students only.
 */
export function useIdentities(ids: (string | null | undefined)[], enabled = true): Record<string, PublicIdentity> {
  const key = ids.filter(Boolean).sort().join(",");
  useSyncExternalStore(subscribe, () => version, () => 0);

  useEffect(() => {
    if (enabled && key) request(key.split(","));
  }, [key, enabled]);

  const out: Record<string, PublicIdentity> = {};
  for (const id of ids) if (id && store.has(id)) out[id] = store.get(id)!;
  return out;
}

export function useIdentity(id: string | null | undefined, enabled = true): PublicIdentity | undefined {
  const map = useIdentities([id], enabled);
  return id ? map[id] : undefined;
}
