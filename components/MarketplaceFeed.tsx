"use client";

import { useRef, useState, type ReactNode } from "react";
import { Flame, Zap, Sparkles, SearchX, PackageOpen, WifiOff, X, Plus, RotateCw, ChevronLeft, ChevronRight } from "lucide-react";
import { useApp, type Item, type Category } from "@/context/AppContext";
import ProductCard from "./ProductCard";
import DateFilter from "./DateFilter";

// Below this many results, rails would just repeat a thin catalogue — show one grid instead
const RAIL_THRESHOLD = 12;
const TRENDING_LIMIT = 8;

const countLabel = (n: number) => `${n} ${n === 1 ? "item" : "items"}`;

function FeedRow({
  title,
  icon,
  items,
  onDeleteSuccess,
}: {
  title: string;
  icon: React.ReactNode;
  items: Item[];
  onDeleteSuccess: (id: string) => void;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  if (items.length === 0) return null;

  // Mouse users get arrows; touch users swipe (the arrows are hidden below md)
  const page = (dir: 1 | -1) => scroller.current?.scrollBy({ left: dir * scroller.current.clientWidth * 0.8, behavior: "smooth" });

  return (
    <div className="mb-10">
      <div className="mb-4 flex items-center gap-2.5 px-4">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-primary/20 bg-secondary text-primary" aria-hidden>{icon}</span>
        <h2 className="min-w-0 font-display text-lg font-bold tracking-tight text-foreground sm:text-xl">{title}</h2>
        <span className="chip shrink-0 whitespace-nowrap border-border bg-muted tabular-nums text-muted-foreground">{countLabel(items.length)}</span>
        <div className="ml-auto hidden shrink-0 gap-1.5 md:flex">
          <button onClick={() => page(-1)} className="icon-btn h-9 w-9 border border-border bg-card" aria-label={`Scroll ${title} back`}>
            <ChevronLeft className="h-4 w-4" aria-hidden />
          </button>
          <button onClick={() => page(1)} className="icon-btn h-9 w-9 border border-border bg-card" aria-label={`Scroll ${title} forward`}>
            <ChevronRight className="h-4 w-4" aria-hidden />
          </button>
        </div>
      </div>
      <div
        ref={scroller}
        // The fade at the right edge says "there's more this way"
        className="no-scrollbar flex snap-x gap-4 overflow-x-auto px-4 pb-4 pt-1 [&>*]:snap-start md:[mask-image:linear-gradient(to_right,#000_calc(100%-64px),transparent)]"
      >
        {items.map((item) => (
          <ProductCard
            key={item.id}
            item={item}
            onDeleteSuccess={onDeleteSuccess}
          />
        ))}
      </div>
    </div>
  );
}

function EmptyState({ icon, title, body, children }: { icon: ReactNode; title: string; body: ReactNode; children?: ReactNode }) {
  return (
    <div className="mx-4 flex flex-col items-center rounded-2xl border border-dashed border-border px-6 py-14 text-center" role="status">
      <span className="mb-4 flex h-14 w-14 items-center justify-center rounded-xl surface-muted text-muted-foreground" aria-hidden>
        {icon}
      </span>
      <h2 className="text-balance font-display text-xl font-bold text-foreground">{title}</h2>
      <p className="mx-auto mt-1.5 max-w-sm text-pretty text-sm leading-relaxed text-muted-foreground">{body}</p>
      {children && <div className="mt-6 flex flex-wrap justify-center gap-2.5">{children}</div>}
    </div>
  );
}

interface Props {
  activeCategory: Category | null;
  onClearCategory: () => void;
}

export default function MarketplaceFeed({ activeCategory, onClearCategory }: Props) {
  const { items, itemsLoading, itemsError, refreshItems, searchQuery, setSearchQuery, user, setShowLoginModal, setShowAddItemModal } = useApp();
  const [deletedItemIds, setDeletedItemIds] = useState<string[]>([]);
  const [retrying, setRetrying] = useState(false);

  const handleItemDeleted = (id: string) => {
    setDeletedItemIds((prev) => [...prev, id]);
  };

  const listGear = () => (user ? setShowAddItemModal(true) : setShowLoginModal(true));
  const clearAll = () => {
    setSearchQuery("");
    onClearCategory();
  };
  const retry = async () => {
    setRetrying(true);
    await refreshItems();
    setRetrying(false);
  };

  const query = searchQuery.trim();
  const q = query.toLowerCase();
  const isFiltered = query !== "" || activeCategory !== null;
  const catalogue = items.filter((i) => !deletedItemIds.includes(i.id));

  // 🔥 FILTER LOGIC: Rented items ko hide nahi karna, ProductCard khud unhe "Rented" dikhayega
  const filtered = catalogue.filter((i) => {
    const matchesCategory = activeCategory ? i.category === activeCategory : true;
    const matchesSearch = i.title.toLowerCase().includes(q) || i.category.toLowerCase().includes(q);
    return matchesCategory && matchesSearch;
  });

  // Each item appears in exactly one rail. `items` arrives newest-first.
  // Trending needs real reviews — no rail when nobody has reviewed anything yet.
  const showRails = !isFiltered && filtered.length >= RAIL_THRESHOLD;
  const trending = filtered
    .filter((i) => i.reviews > 0)
    .sort((a, b) => b.reviews - a.reviews)
    .slice(0, TRENDING_LIMIT);
  const trendingIds = new Set(trending.map((i) => i.id));
  const rest = filtered.filter((i) => !trendingIds.has(i.id));
  const quickPickups = rest.filter((i) => i.dailyRent < 100);
  const newListings = rest.filter((i) => i.dailyRent >= 100);

  // Heading for the single grid: says what the results are, so a filter is never invisible
  const gridTitle = query ? <>Results for &ldquo;{query}&rdquo;</> : activeCategory ?? "All gear";

  let body: ReactNode;
  if (itemsLoading) {
    body = (
      <div className="px-4" role="status" aria-label="Loading listings">
        <div className="skeleton mb-4 h-7 w-56" />
        <div className="no-scrollbar flex gap-4 overflow-hidden">
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="surface w-[17rem] shrink-0 overflow-hidden rounded-2xl">
              <div className="skeleton h-44 rounded-none" />
              <div className="space-y-2.5 p-4">
                <div className="skeleton h-3 w-20" />
                <div className="skeleton h-4 w-full" />
                <div className="skeleton h-3 w-24" />
                <div className="skeleton h-9 w-full" />
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  } else if (itemsError && catalogue.length === 0) {
    body = (
      <EmptyState icon={<WifiOff className="h-7 w-7" />} title="Couldn't load the gear" body="Check your connection and try again. Nothing you've booked is affected.">
        <button onClick={retry} disabled={retrying} className="btn-primary rounded-xl px-5">
          <RotateCw className={`h-4 w-4 ${retrying ? "animate-spin" : ""}`} aria-hidden />
          {retrying ? "Retrying…" : "Try again"}
        </button>
      </EmptyState>
    );
  } else if (catalogue.length === 0) {
    body = (
      <EmptyState
        icon={<PackageOpen className="h-7 w-7" />}
        title="Nothing listed yet"
        body="Be the first: list a camera, a calculator or a lab coat you aren't using, and earn from it while it would sit idle."
      >
        <button onClick={listGear} className="btn-primary rounded-xl px-5">
          <Plus className="h-4 w-4" aria-hidden />
          List your gear
        </button>
      </EmptyState>
    );
  } else if (filtered.length === 0) {
    const where = activeCategory ? ` in ${activeCategory}` : "";
    body = (
      <EmptyState
        icon={<SearchX className="h-7 w-7" />}
        title={query ? `No matches for “${query}”${where}` : `No ${activeCategory} gear yet`}
        body={
          query
            ? "Try a shorter word, check the spelling, or look across every category."
            : "Nobody has listed anything in this category yet. Have something that fits?"
        }
      >
        {query && (
          <button onClick={() => setSearchQuery("")} className="btn-outline rounded-xl px-5">
            Clear search
          </button>
        )}
        {activeCategory && (
          <button onClick={onClearCategory} className="btn-outline rounded-xl px-5">
            Show all categories
          </button>
        )}
        {!query && (
          <button onClick={listGear} className="btn-primary rounded-xl px-5">
            <Plus className="h-4 w-4" aria-hidden />
            List your gear
          </button>
        )}
      </EmptyState>
    );
  } else if (!showRails) {
    body = (
      <div>
        <div className="mb-4 flex flex-wrap items-center gap-2.5 px-4">
          <h2 className="min-w-0 truncate font-display text-lg font-bold tracking-tight text-foreground sm:text-xl">{gridTitle}</h2>
          <span className="chip border-border bg-muted tabular-nums text-muted-foreground" aria-live="polite">
            {countLabel(filtered.length)}
          </span>
          {isFiltered && (
            <button onClick={clearAll} className="btn-ghost ml-auto px-2.5 py-1.5 text-xs text-muted-foreground">
              <X className="h-3.5 w-3.5" aria-hidden />
              Clear filters
            </button>
          )}
        </div>
        <div className="grid grid-cols-[repeat(auto-fill,17rem)] justify-center gap-4 px-4 pb-4 sm:justify-start">
          {filtered.map((item) => (
            <ProductCard key={item.id} item={item} onDeleteSuccess={handleItemDeleted} />
          ))}
        </div>
      </div>
    );
  } else {
    body = (
      <>
        <FeedRow
          title="Trending at USICT"
          icon={<Flame className="w-4 h-4" />}
          items={trending}
          onDeleteSuccess={handleItemDeleted}
        />

        <FeedRow
          title="Quick Pickups · Under ₹100/day"
          icon={<Zap className="w-4 h-4" />}
          items={quickPickups}
          onDeleteSuccess={handleItemDeleted}
        />

        <FeedRow
          title="New Listings"
          icon={<Sparkles className="w-4 h-4" />}
          items={newListings}
          onDeleteSuccess={handleItemDeleted}
        />
      </>
    );
  }

  return (
    <section id="marketplace" aria-label="Gear for rent" className="mx-auto max-w-7xl scroll-mt-28 py-8">
      {!itemsLoading && catalogue.length > 0 && <DateFilter />}
      {body}
    </section>
  );
}
