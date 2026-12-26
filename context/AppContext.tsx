"use client";

import React, { createContext, useContext, useState, useCallback, useEffect, useRef, ReactNode } from "react";
import { supabase } from "@/lib/supabaseClient";
import type { Session } from "@supabase/supabase-js";
import { CATEGORIES, isAllowedEmail } from "@/lib/config";
import type { BookedRange, RentalDates } from "@/lib/dates";

export type Category = (typeof CATEGORIES)[number];

export interface Item {
  id: string;
  title: string;
  category: Category;
  dailyRent: number;
  deposit: number;
  owner_id?: string;
  owner_name?: string;
  image: string;
  rating: number;
  reviews: number;
  description?: string;
  is_available?: boolean; 
  last_rental_days?: number;
  max_days?: number | null;
  rentals_count?: number;
  /** What it would cost to replace. Null on older listings. */
  item_value?: number | null;
  /** Days that are taken. Never says by whom. */
  booked?: BookedRange[];
  /** Public, minimal state of a current rental (no parties/amounts), for card badges */
  rental_state?: { handed_over: boolean; overdue: boolean; due_at: string | null };
}

// Public catalogue columns. The owner's email is deliberately not selected (and not readable).
export const ITEM_COLUMNS =
  'id, created_at, title, category, "dailyRent", deposit, owner_id, owner_name, image, rating, reviews, description, rentals_count, max_days, is_available, last_rental_days, item_value';

// Items plus a minimal public rental state per listing, so cards can show In Escrow / Rented / Overdue.
async function fetchItems() {
  const [items, states, ranges] = await Promise.all([
    supabase.from("items").select(ITEM_COLUMNS).order("created_at", { ascending: false }),
    supabase.rpc("jh_active_rental_states"),
    supabase.rpc("jh_booked_ranges"),
  ]);
  if (items.error || !items.data) return { data: null, error: items.error };
  const byItem = new Map<string, NonNullable<Item["rental_state"]>>();
  for (const st of (states.data as { item_id: string; handed_over: boolean; overdue: boolean; due_at: string | null }[] | null) ?? []) {
    byItem.set(st.item_id, { handed_over: st.handed_over, overdue: st.overdue, due_at: st.due_at });
  }
  // Without this the calendar shows no booked days, but the server still refuses a clash
  const booked = new Map<string, BookedRange[]>();
  for (const r of (ranges.data as { item_id: string; start_date: string; end_date: string }[] | null) ?? []) {
    booked.set(r.item_id, [...(booked.get(r.item_id) ?? []), { start: r.start_date, end: r.end_date }]);
  }
  const data = (items.data as unknown as Item[]).map((i) => ({ ...i, rental_state: byItem.get(i.id), booked: booked.get(i.id) }));
  return { data, error: null };
}

export interface User {
  id: string;
  email: string;
  name: string;
}

export interface ChatMessage {
  id: string;
  sender_id: string;
  receiver_id: string;
  sender_name: string;
  text: string;
  created_at: string;
  is_read?: boolean; 
}

export interface Toast {
  message: string;
  type: "error" | "success" | "info";
}

interface AppContextType {
  user: User | null;
  /** False until the saved session has been checked, so pages don't treat a refresh as signed out */
  authReady: boolean;
  setUser: (user: User | null) => void;
  items: Item[];
  itemsLoading: boolean;
  /** True when the last catalogue fetch failed (shown as a retryable state, not "empty") */
  itemsError: boolean;
  /** Re-fetch the catalogue, e.g. after a booking changes availability */
  refreshItems: () => Promise<void>;
  showLoginModal: boolean;
  setShowLoginModal: (v: boolean) => void;
  showAddItemModal: boolean;
  setShowAddItemModal: (v: boolean) => void;
  checkoutItem: Item | null;
  setCheckoutItem: (item: Item | null) => void;
  /** Dates chosen above the listings; they set prices and availability on every card */
  rentalDates: RentalDates | null;
  setRentalDates: (dates: RentalDates | null) => void;
  chatMessages: ChatMessage[];
  sendMessage: (text: string, receiverId: string) => Promise<void>;
  searchQuery: string;
  setSearchQuery: (query: string) => void;
  toast: Toast | null;
  showToast: (toast: Toast) => void;
  /** Set when someone tries to use a non-campus email; drives the CampusOnlyDialog popup. */
  campusBlock: { email: string | null } | null;
  showCampusBlock: (email?: string | null) => void;
  dismissCampusBlock: () => void;
  unreadCount: number; 
  markChatAsRead: (senderId: string) => Promise<void>; 
}

const AppContext = createContext<AppContextType | undefined>(undefined);

export function AppProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [items, setItems] = useState<Item[]>([]);
  const [itemsLoading, setItemsLoading] = useState(true);
  const [itemsError, setItemsError] = useState(false);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [showLoginModal, setShowLoginModal] = useState(false);
  const [showAddItemModal, setShowAddItemModal] = useState(false);
  const [checkoutItem, setCheckoutItem] = useState<Item | null>(null);
  const [rentalDates, setRentalDates] = useState<RentalDates | null>(null);
  const [toast, setToastState] = useState<Toast | null>(null);
  const [campusBlock, setCampusBlock] = useState<{ email: string | null } | null>(null);
  const showCampusBlock = useCallback((email?: string | null) => setCampusBlock({ email: email?.trim() || null }), []);
  const dismissCampusBlock = useCallback(() => setCampusBlock(null), []);
  const [unreadCount, setUnreadCount] = useState(0); 

  useEffect(() => {
    // Campus-only accounts. The database rejects new non-campus sign-ups; this also signs out any
    // existing non-campus session (e.g. a personal Google account created before the rule existed).
    const applySession = async (session: Session | null) => {
      if (!session?.user) {
        setUser(null);
        return;
      }
      if (!isAllowedEmail(session.user.email)) {
        await supabase.auth.signOut();
        setUser(null);
        setCampusBlock({ email: session.user.email || null });
        return;
      }
      const next: User = {
        id: session.user.id,
        email: session.user.email!,
        name: session.user.user_metadata?.name || session.user.email!.split('@')[0],
      };
      // Token refreshes repeat the same user: keep the object so nothing is fetched again
      setUser((prev) => (prev && prev.id === next.id && prev.email === next.email && prev.name === next.name ? prev : next));
    };

    // Google sign-in that the database rejected comes back as ?error=…&error_description=… (or in the hash)
    const showOAuthError = () => {
      if (window.location.pathname === "/reset-password") return; // that page explains its own link errors
      const params = new URLSearchParams(window.location.search);
      const hash = new URLSearchParams(window.location.hash.replace(/^#/, ""));
      const description = params.get("error_description") || hash.get("error_description");
      if (!description) return;
      const isDomainBlock = /database error saving new user|std\.ggsipu\.ac\.in/i.test(description);
      if (isDomainBlock) setCampusBlock({ email: null });
      else setToastState({ message: "Sign-in failed. Please try again.", type: "error" });
      window.history.replaceState(null, "", window.location.pathname);
    };

    showOAuthError();
    supabase.auth
      .getSession()
      .then(({ data: { session } }) => applySession(session))
      .finally(() => setAuthReady(true));

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      // Defer: calling supabase.auth inside this callback synchronously can deadlock the client
      setTimeout(() => applySession(session), 0);
    });

    return () => {
      subscription.unsubscribe();
    };
  }, []);

  const refreshItems = useCallback(async () => {
    const { data, error } = await fetchItems();
    if (data) setItems(data);
    if (error) console.error("Error fetching items:", error);
    setItemsError(!!error && !data);
    setItemsLoading(false);
  }, []);

  useEffect(() => {
    const fetchData = async () => {
      await refreshItems();

      if (user) {
        const { data: msgData, error: msgError } = await supabase
          .from("messages")
          .select("*")
          .or(`sender_id.eq.${user.id},receiver_id.eq.${user.id}`)
          .order("created_at", { ascending: false })
          .limit(1000); // the newest ones; the API never returns more than 1000 rows

        if (msgData) {
          msgData.reverse();
          setChatMessages(msgData);
          const unread = msgData.filter(m => m.receiver_id === user.id && !m.is_read).length;
          setUnreadCount(unread);
        }
        if (msgError) console.error("Error fetching messages:", msgError);
      } else {
        setChatMessages([]);
        setUnreadCount(0);
      }
    };
    fetchData();
  }, [user, refreshItems]);

  useEffect(() => {
    if (!user) return;

    const channel = supabase
      .channel("realtime-chat")
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "messages" },
        (payload) => {
          const newMessage = payload.new as ChatMessage;
          if (newMessage.sender_id === user.id || newMessage.receiver_id === user.id) {
            setChatMessages((prev) => {
              if (prev.some((msg) => msg.id === newMessage.id)) return prev;
              return [...prev, newMessage];
            });
            
            if (newMessage.receiver_id === user.id) {
              setUnreadCount((prev) => prev + 1);
            }
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [user]);

  // One timer at a time, so an older toast's timeout can't dismiss a newer message early
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const showToast = useCallback((t: Toast) => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
    setToastState(t);
    toastTimer.current = setTimeout(() => setToastState(null), t.type === "error" ? 7000 : 4500);
  }, []);

  const sendMessage = useCallback(
    async (text: string, receiverId: string) => {
      if (!user) return;
      // The database sets the sender's name, time and read state
      const { error } = await supabase.from("messages").insert({ text, sender_id: user.id, receiver_id: receiverId });
      if (error) {
        const tooFast = error.message.includes("RATE_LIMITED");
        showToast({ message: tooFast ? "You're sending messages too quickly. Wait a minute." : "Message send failed", type: "error" });
      }
    },
    [user, showToast]
  );

  const markChatAsRead = useCallback(async (senderId: string) => {
    if (!user) return;
    
    setChatMessages((prev) => 
      prev.map(m => (m.sender_id === senderId && m.receiver_id === user.id) ? { ...m, is_read: true } : m)
    );
    
    setUnreadCount(() => {
      const remaining = chatMessages.filter(m => m.receiver_id === user.id && !m.is_read && m.sender_id !== senderId).length;
      return remaining > 0 ? remaining : 0;
    });

    await supabase.from("messages")
      .update({ is_read: true })
      .eq("receiver_id", user.id)
      .eq("sender_id", senderId);
  }, [user, chatMessages]);

  return (
    <AppContext.Provider
      value={{
        user, authReady, setUser, items, itemsLoading, itemsError, refreshItems,
        showLoginModal, setShowLoginModal,
        showAddItemModal, setShowAddItemModal, 
        checkoutItem, setCheckoutItem,
        rentalDates, setRentalDates,
        chatMessages, sendMessage,
        searchQuery, setSearchQuery, 
        toast, showToast,
        unreadCount, markChatAsRead,
        campusBlock, showCampusBlock, dismissCampusBlock 
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp(): AppContextType {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used inside AppProvider");
  return ctx;
}