import { supabaseAdmin } from "./supabaseAdmin";

/** Keeps only letters, numbers, spaces and hyphens. */
export function sanitizeSearch(q: unknown) {
  return String(q ?? "")
    .replace(/[^\p{L}\p{N}\s\-]/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 40);
}

export interface CatalogueItem {
  id: string;
  title: string;
  description: string | null;
  category: string;
  dailyRent: number;
  owner_name: string | null;
  image: string | null;
}

const TTL_MS = 30_000;
let cache: { at: number; items: CatalogueItem[] } | null = null;

/** Listings that can be booked right now (cached for 30 seconds; checkout re-checks availability). */
export async function availableItems(now = Date.now()): Promise<CatalogueItem[]> {
  if (cache && now - cache.at < TTL_MS) return cache.items;
  const { data, error } = await supabaseAdmin()
    .from("items")
    .select("id, title, description, category, dailyRent, owner_name, image")
    .eq("is_available", true)
    .is("archived_at", null)
    .order("created_at", { ascending: false })
    .limit(500);
  if (error) throw error;
  cache = { at: now, items: (data ?? []) as CatalogueItem[] };
  return cache.items;
}

/** Tests only. */
export const resetCatalogueCache = () => {
  cache = null;
};

// Words that carry no search meaning, in English and Hinglish
const FILLER = new Set(
  ("a an the i me my we you is are am be do does can could want wants need needs looking look find search show get give for to of on in at with and or any some " +
    "available rent rental borrow hire please plz item items something thing hi hello hey bro bhai yaar " +
    "mujhe muje mereko mera meri hame chahiye chaiye chahie hai hain ho kya koi kuch ek ka ki ke ko se par pe do dedo de dikhao dikha batao bata milega milegi mil sakta sakti")
    .split(" ")
);
const SYNONYMS: Record<string, string[]> = {
  camera: ["dslr", "gopro", "mirrorless", "videography"],
  dslr: ["camera"],
  calculator: ["casio", "fx"],
  book: ["books", "textbook"],
  guitar: ["music", "ukulele"],
  speaker: ["jbl", "music"],
  drill: ["tools"],
};

export const searchWords = (q: string) =>
  sanitizeSearch(q).toLowerCase().split(/[\s\-]+/).filter((w) => w.length > 1 && !FILLER.has(w));

/** Best matches first. A word matches the start of a word in the title, category or description. */
export function searchCatalogue(items: CatalogueItem[], words: string[], max = 3) {
  const starts = (text: string | null, w: string) => {
    const stem = w.length > 3 ? w.replace(/s$/, "") : w;
    return (text || "").toLowerCase().split(/[^\p{L}\p{N}]+/u).some((t) => t.startsWith(stem));
  };
  return items
    .map((item) => {
      let score = 0;
      for (const w of words) {
        if (starts(item.title, w)) score += 5;
        else if (starts(item.category, w)) score += 3;
        else if ((SYNONYMS[w] ?? SYNONYMS[w.replace(/s$/, "")] ?? []).some((s) => starts(item.title, s) || starts(item.category, s))) score += 2;
        else if (starts(item.description, w)) score += 1;
      }
      return { item, score };
    })
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, max)
    .map((r) => r.item);
}
