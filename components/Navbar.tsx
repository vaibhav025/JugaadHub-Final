"use client";

import { Search, Plus, LogOut, User, LayoutDashboard, MessageCircle, ShieldCheck, Wallet, Package, ChevronDown, Activity, SearchX } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useRef, type KeyboardEvent } from "react";
import { useApp } from "@/context/AppContext";
import { supabase } from "@/lib/supabaseClient";
import { api, useServerConfig } from "@/lib/api";
import { useActiveRentals } from "@/lib/useActiveRentals";
import ThemeToggle from "@/components/ui/ThemeToggle";

import DigilockerModal from "@/components/DigilockerModal";

const LISTBOX_ID = "search-suggestions";

/** Bring the results into view (home page) or go there (any other page). */
function showResults(router: ReturnType<typeof useRouter>) {
  const feed = document.getElementById("marketplace");
  if (feed) feed.scrollIntoView({ behavior: "smooth", block: "start" });
  else router.push("/#marketplace");
}

export default function Navbar() {
  const { user, setUser, setShowLoginModal, setShowAddItemModal, searchQuery, setSearchQuery, unreadCount, showToast, items } = useApp();
  const router = useRouter();

  const [isAdmin, setIsAdmin] = useState(false);
  const [showKycModal, setShowKycModal] = useState(false);
  const activeRentals = useActiveRentals(user?.id);
  const config = useServerConfig();
  const [menuOpen, setMenuOpen] = useState(false);

  // Search dropdown
  const [isFocused, setIsFocused] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const menuPanelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const checkRole = async () => {
      if (!user?.id) return setIsAdmin(false);
      try {
        const { isAdmin } = await api<{ isAdmin: boolean }>("/api/account/role");
        setIsAdmin(isAdmin);
      } catch {
        setIsAdmin(false);
      }
    };
    checkRole();
  }, [user]);

  const query = searchQuery.trim().toLowerCase();
  const suggestions = query
    ? items.filter((item) => item.title.toLowerCase().includes(query) || item.category.toLowerCase().includes(query)).slice(0, 5)
    : [];
  const dropdownOpen = isFocused && query !== "";

  // Click-outside closes search suggestions and profile menu
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) setIsFocused(false);
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) setMenuOpen(false);
    }
    function handleEsc(e: globalThis.KeyboardEvent) {
      if (e.key === "Escape") {
        setIsFocused(false);
        setMenuOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleEsc);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleEsc);
    };
  }, []);

  // Move focus into the profile menu when it opens
  useEffect(() => {
    if (menuOpen) menuPanelRef.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
  }, [menuOpen]);

  const commitSearch = (title?: string) => {
    if (title) setSearchQuery(title);
    setIsFocused(false);
    inputRef.current?.blur(); // drop the on-screen keyboard so the results are visible
    showResults(router);
  };

  const onSearchKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown" && suggestions.length) {
      e.preventDefault();
      setIsFocused(true);
      setActiveIndex((i) => (i + 1) % suggestions.length);
    } else if (e.key === "ArrowUp" && suggestions.length) {
      e.preventDefault();
      setActiveIndex((i) => (i <= 0 ? suggestions.length - 1 : i - 1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      commitSearch(activeIndex >= 0 ? suggestions[activeIndex]?.title : undefined);
    }
  };

  const onMenuKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    const els = Array.from(menuPanelRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? []);
    const i = els.indexOf(document.activeElement as HTMLElement);
    const next = e.key === "ArrowDown" ? (i + 1) % els.length : (i <= 0 ? els.length - 1 : i - 1);
    els[next]?.focus();
  };

  const menuItemBase = "flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors focus-visible:ring-offset-0";
  const menuItem = `${menuItemBase} text-foreground hover:bg-muted focus:bg-muted`;

  return (
    <>
      <div className="sticky top-0 z-40 px-3 pt-3 sm:px-4">
        <nav className="surface-raised mx-auto flex max-w-7xl flex-wrap items-center gap-x-2 gap-y-2.5 rounded-2xl bg-popover/95 px-3 py-2.5 backdrop-blur-sm sm:gap-x-3 sm:px-4">
          {/* Logo */}
          <Link href="/" className="flex shrink-0 select-none items-center gap-2 rounded-lg transition-opacity hover:opacity-90">
            {/* The logo artwork is drawn for a white ground, in both themes */}
            <span className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-lg border border-border bg-white p-1 shadow-xs">
              <img src="/JugaadHub Logo.png" alt="" className="h-full w-full object-contain" />
            </span>
            <span className="font-display text-lg font-bold tracking-tight text-foreground">
              Jugaad<span className="text-primary">Hub</span>
            </span>
          </Link>

          {/* Search with auto-suggest — full-width second row on mobile */}
          <div ref={wrapperRef} className="relative order-last w-full md:order-none md:mx-auto md:w-auto md:max-w-lg md:flex-1">
            <label htmlFor="global-search" className="sr-only">
              Search gear
            </label>
            <Search className="pointer-events-none absolute left-3.5 top-1/2 z-10 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <input
              ref={inputRef}
              id="global-search"
              type="search"
              role="combobox"
              aria-autocomplete="list"
              aria-expanded={dropdownOpen && suggestions.length > 0}
              aria-controls={LISTBOX_ID}
              aria-activedescendant={activeIndex >= 0 ? `${LISTBOX_ID}-${activeIndex}` : undefined}
              enterKeyHint="search"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setIsFocused(true);
                setActiveIndex(-1); // the list changed, so the old highlight is meaningless
              }}
              onFocus={() => setIsFocused(true)}
              onKeyDown={onSearchKeyDown}
              placeholder="Search cameras, lab gear, books..."
              autoComplete="off"
              className="input-field pl-10"
            />

            {dropdownOpen && (
              <div className="surface-raised absolute left-0 top-full z-[100] mt-2 w-full overflow-hidden rounded-xl animate-fade-in">
                {suggestions.length > 0 ? (
                  <ul id={LISTBOX_ID} className="p-1.5" role="listbox" aria-label="Matching gear">
                    {suggestions.map((item, i) => (
                      <li
                        key={item.id}
                        id={`${LISTBOX_ID}-${i}`}
                        role="option"
                        aria-selected={i === activeIndex}
                        // mousedown keeps focus in the input; click commits
                        onMouseDown={(e) => e.preventDefault()}
                        onMouseEnter={() => setActiveIndex(i)}
                        onClick={() => commitSearch(item.title)}
                        className={`flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5 transition-colors ${i === activeIndex ? "bg-muted" : ""}`}
                      >
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-border bg-muted">
                          {item.image ? <img src={item.image} alt="" className="h-full w-full object-cover" /> : <Package className="h-5 w-5 text-muted-foreground" aria-hidden />}
                        </span>
                        <span className="flex min-w-0 flex-col">
                          <span className="truncate text-sm font-semibold text-foreground">{item.title}</span>
                          <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{item.category}</span>
                        </span>
                        <span className="ml-auto shrink-0 text-sm font-semibold tabular-nums text-foreground">
                          ₹{item.dailyRent}
                          <span className="text-xs font-medium text-muted-foreground">/day</span>
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <div className="flex items-center gap-3 px-4 py-4" role="status">
                    <SearchX className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden />
                    <p className="text-sm text-muted-foreground">
                      Nothing matches &ldquo;<span className="font-medium text-foreground">{searchQuery.trim()}</span>&rdquo; yet.
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Right actions */}
          <div className="ml-auto flex shrink-0 items-center gap-1.5 sm:gap-2 md:ml-0">
            {user ? (
              <>
                {/* Active rental indicator */}
                {activeRentals > 0 && (
                  <Link
                    href="/wallet"
                    className="chip hidden border-primary/30 bg-secondary py-1.5 text-secondary-foreground transition hover:bg-accent sm:inline-flex"
                    title="Your active rentals"
                  >
                    <span className="h-2 w-2 rounded-full bg-primary" aria-hidden />
                    {activeRentals} active
                  </Link>
                )}

                <ThemeToggle />

                <Link href="/chat" className="icon-btn relative" aria-label={unreadCount > 0 ? `Messages, ${unreadCount} unread` : "Messages"}>
                  <MessageCircle className="h-[18px] w-[18px]" />
                  {unreadCount > 0 && (
                    <span className="absolute right-0.5 top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full border-2 border-popover bg-destructive px-1 text-[11px] font-bold leading-none tabular-nums text-destructive-foreground">
                      {unreadCount > 9 ? "9+" : unreadCount}
                    </span>
                  )}
                </Link>

                <button onClick={() => setShowAddItemModal(true)} className="btn-primary px-3 sm:px-4" aria-label="List an item">
                  <Plus className="h-4 w-4" />
                  <span className="hidden sm:inline">List Item</span>
                </button>

                {/* Profile menu */}
                <div ref={menuRef} className="relative">
                  <button
                    onClick={() => setMenuOpen((o) => !o)}
                    aria-haspopup="menu"
                    aria-expanded={menuOpen}
                    aria-label={`Account menu for ${user.name}`}
                    className="flex items-center gap-2 rounded-lg border border-border bg-card py-1 pl-1 pr-2 transition hover:border-primary/40 hover:bg-muted"
                  >
                    <span className="flex h-8 w-8 items-center justify-center rounded-md bg-primary text-xs font-bold text-primary-foreground" aria-hidden>
                      {user.name.charAt(0).toUpperCase()}
                    </span>
                    <span className="hidden max-w-[100px] truncate text-sm font-medium text-foreground lg:block">{user.name}</span>
                    <ChevronDown className={`h-4 w-4 text-muted-foreground transition-transform ${menuOpen ? "rotate-180" : ""}`} aria-hidden />
                  </button>

                  {menuOpen && (
                    <div
                      ref={menuPanelRef}
                      role="menu"
                      aria-label="Account"
                      onKeyDown={onMenuKeyDown}
                      className="surface-raised absolute right-0 top-full z-50 mt-2 w-60 rounded-xl p-1.5 animate-fade-in"
                    >
                      <div className="px-3 pb-2 pt-1.5">
                        <p className="truncate text-sm font-semibold text-foreground">{user.name}</p>
                        <p className="truncate text-xs text-muted-foreground">{user.email}</p>
                      </div>
                      <div className="my-1 border-t divider" />
                      <Link href="/wallet" role="menuitem" className={menuItem} onClick={() => setMenuOpen(false)}>
                        <Wallet className="h-4 w-4 text-muted-foreground" /> Wallet & Rentals
                        {activeRentals > 0 && (
                          <span className="ml-auto flex items-center gap-1 text-xs text-primary">
                            <Activity className="h-3 w-3" />
                            {activeRentals}
                          </span>
                        )}
                      </Link>
                      {/* Only the demo flow exists so far, so it's hidden unless DEMO_KYC is on */}
                      {config?.demoKyc && (
                        <button
                          role="menuitem"
                          className={menuItem}
                          onClick={() => {
                            setMenuOpen(false);
                            setShowKycModal(true);
                          }}
                        >
                          <ShieldCheck className="h-4 w-4 text-primary" /> Verify KYC
                        </button>
                      )}
                      {isAdmin && (
                        <Link href="/admin" role="menuitem" className={menuItem} onClick={() => setMenuOpen(false)}>
                          <LayoutDashboard className="h-4 w-4 text-muted-foreground" /> Admin Console
                        </Link>
                      )}
                      <div className="my-1 border-t divider" />
                      <button role="menuitem" onClick={async () => {
                          setMenuOpen(false);
                          await supabase.auth.signOut();
                          setUser(null);
                        }} className={`${menuItemBase} text-destructive-text hover:bg-destructive/10 focus:bg-destructive/10`}>
                        <LogOut className="h-4 w-4" /> Logout
                      </button>
                    </div>
                  )}
                </div>
              </>
            ) : (
              <>
                <ThemeToggle />
                <button onClick={() => setShowLoginModal(true)} className="btn-primary">
                  <User className="h-4 w-4" />
                  Login
                </button>
              </>
            )}
          </div>
        </nav>
      </div>

      {showKycModal && (
        <DigilockerModal
          onClose={() => setShowKycModal(false)}
          onSuccess={() => showToast({ message: "KYC Verified Successfully via DigiLocker!", type: "success" })}
        />
      )}
    </>
  );
}
