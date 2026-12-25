"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, Search, MessageCircle, Wallet } from "lucide-react";
import { useApp } from "@/context/AppContext";

const TABS = [
  { href: "/", label: "Home", icon: Home },
  { href: "/?search=1", label: "Search", icon: Search },
  { href: "/chat", label: "Chat", icon: MessageCircle },
  { href: "/wallet", label: "Wallet", icon: Wallet },
];

export default function BottomNav() {
  const pathname = usePathname();
  const { unreadCount } = useApp();

  return (
    // Floating dock, mobile only
    <nav aria-label="Primary" className="fixed inset-x-3 bottom-3 z-50 md:hidden pb-[env(safe-area-inset-bottom)]">
      <div className="surface-raised flex items-stretch rounded-2xl p-1.5">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const isActive = tab.label === "Home" ? pathname === "/" : tab.label !== "Search" && pathname.startsWith(tab.href.split("?")[0]);

          return (
            <Link
              key={tab.label}
              href={tab.href}
              aria-current={isActive ? "page" : undefined}
              // On the home page, focus the search box in place; elsewhere the home page focuses it on arrival (?search=1)
              onClick={
                tab.label === "Search" && pathname === "/"
                  ? (e) => {
                      e.preventDefault();
                      document.getElementById("global-search")?.focus();
                    }
                  : undefined
              }
              className={`relative flex flex-1 flex-col items-center justify-center gap-0.5 rounded-lg py-2 text-[11px] font-semibold transition-all duration-300 ease-spring ${
                isActive ? "bg-secondary text-secondary-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground"
              }`}
            >
              <span className="relative">
                <Icon className={`h-5 w-5 transition-transform ${isActive ? "-translate-y-0.5 text-primary" : ""}`} aria-hidden />
                {tab.label === "Chat" && unreadCount > 0 && (
                  <span className="absolute -right-1.5 -top-1 flex h-2.5 w-2.5">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-destructive opacity-75" />
                    <span className="relative inline-flex h-2.5 w-2.5 rounded-full border border-popover bg-destructive" />
                  </span>
                )}
              </span>
              <span>{tab.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
