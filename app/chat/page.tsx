"use client";

import { useState, useRef, useEffect, useMemo, useSyncExternalStore } from "react";
import Link from "next/link";
import { ArrowLeft, Send, ShieldCheck, Lock, MessageSquareOff, User as UserIcon, Bot, Trash2 } from "lucide-react";
import { useApp, type ChatMessage } from "@/context/AppContext";
import { supabase } from "@/lib/supabaseClient";
import { api, errorMessage } from "@/lib/api";
import { useIdentities } from "@/lib/useIdentities";
import { maskMessage } from "@/lib/privacyMask";
import Modal from "@/components/ui/Modal";

// Hides contact and payment details; pay links to an accepted offer stay clickable
function renderText(raw: string): React.ReactNode[] {
  return maskMessage(raw).map((part, i) => {
    if (part.type === "text") return <span key={i}>{part.text}</span>;
    if (part.type === "pay")
      // A full page load on purpose: OfferListener opens the payment when the page starts with ?pay=
      return (
        <a key={i} href={`/chat?pay=${part.rentalId}`} className="font-bold underline underline-offset-2">
          Open payment
        </a>
      );
    return (
      <span key={i} className="inline-flex items-center gap-1 px-2 py-0.5 bg-warning/15 text-warning-foreground rounded-full text-[11px] font-bold mx-0.5 border border-warning/40 align-middle" title="Sensitive Data Redacted">
        <Lock className="w-2.5 h-2.5" /> HIDDEN
      </span>
    );
  });
}

function formatTime(timestamp: string) {
  if (!timestamp) return "";
  return new Date(timestamp).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" });
}

const COLORS = [
  "bg-primary text-primary-foreground",
  "bg-secondary text-secondary-foreground",
  "bg-accent text-accent-foreground",
  "bg-muted text-foreground",
  "bg-warning/20 text-warning-foreground",
];

const AI_AGENT_ID = "jugaadhub-ai-agent";

// Item card returned by /api/chat
interface AiItem {
  id: string;
  title: string;
  description?: string | null;
  category?: string;
  dailyRent: number;
  owner: string;
  image?: string | null;
}

// A rendered message: a P2P ChatMessage or a local AI-agent message (which may carry item cards)
interface DisplayMessage extends Omit<ChatMessage, "receiver_id" | "sender_name"> {
  receiver_id?: string;
  sender_name?: string;
  items?: AiItem[] | null;
}

interface Contact {
  id: string;
  name: string;
  enrollment: string | null;
  avatar: React.ReactNode;
  color: string;
  is_verified: boolean;
}

// The query string is read on the client; the server snapshot is empty
const subscribeToNothing = () => () => {};
const getSearch = () => window.location.search;
const getServerSearch = () => "";

// "Delete chat" is per user (like messaging apps): the hidden_chats table stores
// the time of the last message they cleared for each partner. Older messages stay hidden for them;
// the other person keeps their copy, and a newer message brings the conversation back.
type HiddenChats = Record<string, string>;

export default function ChatPage() {
  const { chatMessages: allMessages, sendMessage, user, authReady, unreadCount, markChatAsRead, showToast } = useApp();
  const [hiddenChats, setHiddenChats] = useState<HiddenChats>({});
  const [confirmDelete, setConfirmDelete] = useState<Contact | null>(null);
  const [deletingChat, setDeletingChat] = useState(false);
  const [dismissedUrlId, setDismissedUrlId] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    let alive = true;
    const load = async () => {
      // These used to live in auth metadata, which is copied into every login token: move them once
      const { data: session } = await supabase.auth.getSession();
      const old = session.session?.user.user_metadata?.hidden_chats as HiddenChats | null | undefined;
      if (old && typeof old === "object") {
        const rows = Object.entries(old).map(([partner_id, cleared_at]) => ({ user_id: user.id, partner_id, cleared_at }));
        const { error } = rows.length ? await supabase.from("hidden_chats").upsert(rows, { ignoreDuplicates: true }) : { error: null };
        if (!error) await supabase.auth.updateUser({ data: { hidden_chats: null } });
      }
      const { data } = await supabase.from("hidden_chats").select("partner_id, cleared_at").eq("user_id", user.id);
      if (alive && data) setHiddenChats(Object.fromEntries(data.map((h) => [h.partner_id, h.cleared_at])));
    };
    load();
    return () => {
      alive = false;
    };
  }, [user]);

  const chatMessages = useMemo(() => {
    if (!user || Object.keys(hiddenChats).length === 0) return allMessages;
    return allMessages.filter((msg) => {
      const partner = msg.sender_id === user.id ? msg.receiver_id : msg.sender_id;
      const clearedAt = hiddenChats[partner];
      return !clearedAt || Date.parse(msg.created_at) > Date.parse(clearedAt);
    });
  }, [allMessages, hiddenChats, user]);
  const [input, setInput] = useState("");
  const endRef = useRef<HTMLDivElement>(null);

  const [kycVerified, setKycVerified] = useState<Record<string, boolean>>({});
  const search = useSyncExternalStore(subscribeToNothing, getSearch, getServerSearch);
  const urlData = useMemo(() => {
    const params = new URLSearchParams(search);
    const nId = params.get("newUserId");
    const nName = params.get("newUserName");
    return nId && nName ? { id: nId, name: nName } : { id: "", name: "" };
  }, [search]);
  // Opening a chat from a link starts on the conversation, not the list (until the user toggles it)
  const [mobileListOverride, setShowMobileList] = useState<boolean | null>(null);
  const showMobileList = mobileListOverride ?? !urlData.id;

  // Local state strictly for AI Agent messages
  const [aiMessages, setAiMessages] = useState<DisplayMessage[]>([
    {
      id: "init",
      text: "Hi! I am your Jugaad AI Assistant. Tell me what you need to rent, or ask me to book a handover meeting!",
      sender_id: AI_AGENT_ID,
      created_at: new Date().toISOString(),
      sender_name: "Jugaad AI"
    }
  ]);
  const [isAiTyping, setIsAiTyping] = useState(false);

  // Conversation partners, most recent first. A partner opened from a listing link is included
  // even before the first message, so "Message owner" always opens a conversation.
  const partnerIds = useMemo(() => {
    if (!user) return [];
    const lastAt = new Map<string, string>();
    for (const msg of chatMessages) {
      const id = msg.sender_id === user.id ? msg.receiver_id : msg.sender_id;
      if (id && id !== user.id) lastAt.set(id, msg.created_at);
    }
    const ids = [...lastAt.keys()].sort((a, b) => (lastAt.get(b) ?? "").localeCompare(lastAt.get(a) ?? ""));
    if (urlData.id && urlData.id !== user.id && urlData.id !== dismissedUrlId && !lastAt.has(urlData.id)) ids.unshift(urlData.id);
    return ids;
  }, [chatMessages, user, urlData.id, dismissedUrlId]);

  // One name per person, from their verified email — never the name snapshot stored on each message
  const identities = useIdentities(partnerIds, !!user);

  const dynamicContacts = useMemo<Contact[]>(() => {
    if (!user) return [];
    const aiContact: Contact = {
      id: AI_AGENT_ID,
      name: "Jugaad AI Assistant",
      enrollment: null,
      avatar: <Bot className="w-5 h-5" />,
      color: "bg-primary text-primary-foreground",
      is_verified: true
    };
    const people = partnerIds.map((id): Contact => {
      const identity = identities[id];
      const name = identity?.name || (id === urlData.id && urlData.name) || "Student";
      return {
        id,
        name,
        enrollment: identity?.enrollment ?? null,
        avatar: name.charAt(0).toUpperCase(),
        color: COLORS[id.length % COLORS.length],
        is_verified: kycVerified[id] || false
      };
    });
    return [aiContact, ...people];
  }, [partnerIds, identities, user, kycVerified, urlData]);

  // Track the selection by id so the header picks up names as they load
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const activeContact =
    dynamicContacts.find((c) => c.id === (selectedId ?? urlData.id)) ?? (user ? dynamicContacts[0] ?? null : null);
  const setActiveContact = (c: Contact) => setSelectedId(c.id);

  const deleteChat = async (contact: Contact) => {
    if (!user) return;
    // Clear up to the newest message we have (server timestamps, so a wrong device clock can't hide new messages)
    const latest = chatMessages
      .filter((m) => m.sender_id === contact.id || m.receiver_id === contact.id)
      .reduce((max, m) => (Date.parse(m.created_at) > Date.parse(max) ? m.created_at : max), new Date(0).toISOString());
    setDeletingChat(true);
    const { error } = await supabase.from("hidden_chats").upsert({ user_id: user.id, partner_id: contact.id, cleared_at: latest });
    setDeletingChat(false);
    if (error) {
      showToast({ message: "Couldn't delete this chat. Check your connection and try again.", type: "error" });
      return;
    }
    setHiddenChats((h) => ({ ...h, [contact.id]: latest }));
    if (contact.id === urlData.id) setDismissedUrlId(contact.id);
    markChatAsRead(contact.id);
    setConfirmDelete(null);
    if (activeContact?.id === contact.id) {
      setSelectedId(AI_AGENT_ID);
      setShowMobileList(true);
    }
    showToast({ message: `Chat with ${contact.name} deleted.`, type: "success" });
  };

  const partnerKey = partnerIds.join(",");
  useEffect(() => {
    if (!partnerKey) return;
    // KYC badge only; names come from useIdentities
    supabase
      .from("profiles")
      .select("id, is_verified")
      .in("id", partnerKey.split(","))
      .then(({ data, error }) => {
        if (error) return console.error("Error fetching contact details:", error.message);
        const next: Record<string, boolean> = {};
        for (const p of data ?? []) next[p.id] = !!p.is_verified;
        setKycVerified(next);
      });
  }, [partnerKey]);

  const currentChat = useMemo<DisplayMessage[]>(() => {
    if (!activeContact || !user) return [];
    if (activeContact.id === AI_AGENT_ID) return aiMessages;

    return chatMessages.filter(msg => 
      (msg.sender_id === user.id && msg.receiver_id === activeContact.id) ||
      (msg.sender_id === activeContact.id && msg.receiver_id === user.id)
    );
  }, [chatMessages, activeContact, user, aiMessages]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [currentChat, isAiTyping]);

  useEffect(() => {
    if (activeContact && unreadCount > 0 && user && activeContact.id !== AI_AGENT_ID) {
      const hasUnread = chatMessages.some(
        (msg) => msg.sender_id === activeContact.id && msg.receiver_id === user.id && msg.is_read === false
      );
      if (hasUnread) {
        markChatAsRead(activeContact.id);
      }
    }
  }, [activeContact, chatMessages, unreadCount, user, markChatAsRead]);

  const handleSend = async () => {
    const trimmed = input.trim();
    if (!trimmed || !user || !activeContact) return;
    
    const currentInput = trimmed;
    setInput(""); 

    if (activeContact.id === AI_AGENT_ID) {
      // Handle AI Agent Chat Flow
      const newUserMsg: DisplayMessage = {
        id: Date.now().toString(),
        text: currentInput,
        sender_id: user.id,
        created_at: new Date().toISOString()
      };
      setAiMessages(prev => [...prev, newUserMsg]);
      setIsAiTyping(true);

      try {
        const data = await api<{ reply?: string; items?: AiItem[] }>("/api/chat", { body: { userMessage: currentInput } });

        // 🎉 Added `items: data.items` here so we can render the cards!
        const newAiMsg: DisplayMessage = {
          id: (Date.now() + 1).toString(),
          text: data.reply || "Something went wrong.",
          items: data.items || null, 
          sender_id: AI_AGENT_ID,
          created_at: new Date().toISOString(),
          sender_name: "Jugaad AI"
        };
        setAiMessages(prev => [...prev, newAiMsg]);
      } catch (err) {
        setAiMessages(prev => [...prev, { id: Date.now().toString(), text: errorMessage(err, "Network error. Try again."), sender_id: AI_AGENT_ID, created_at: new Date().toISOString(), sender_name: "Jugaad AI" }]);
      } finally {
        setIsAiTyping(false);
      }
    } else {
      // Normal P2P Chat Flow
      await sendMessage(currentInput, activeContact.id);
    }
  };

  if (!authReady && !user) {
    return (
      <div className="flex h-screen items-center justify-center" role="status">
        <span className="sr-only">Loading...</span>
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="flex h-screen items-center justify-center px-4">
        <div className="surface w-full max-w-sm rounded-2xl p-8 text-center animate-slide-up">
          <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl surface-muted">
            <MessageSquareOff className="w-8 h-8 text-muted-foreground" />
          </div>
          <h2 className="font-display text-xl font-bold text-foreground">Please Login to Chat</h2>
          <Link href="/" className="btn-outline mt-5 w-full">Go back to Home</Link>
        </div>
      </div>
    );
  }

  return (
    <main id="main-content" className="flex h-screen pb-16 sm:gap-3 sm:px-3 sm:pt-3 md:pb-3">

      {/* Sidebar */}
      <aside className={`${showMobileList ? "flex" : "hidden"} sm:flex flex-col w-full sm:w-72 surface-raised overflow-hidden sm:rounded-2xl`}>
        <div className="px-3 py-3 border-b divider flex items-center gap-2">
          <Link href="/" aria-label="Back to home" className="icon-btn h-9 w-9">
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <h2 className="font-display font-bold text-lg tracking-tight text-foreground">Messages</h2>
        </div>

        <div className="mx-3 mt-3 mb-2 flex items-start gap-2 p-3 rounded-xl border border-destructive/30 bg-destructive/10">
          <ShieldCheck className="w-4 h-4 text-destructive-text shrink-0" />
          <p className="text-[11px] text-destructive-text font-medium leading-tight">Phone numbers, UPI IDs and card details are hidden automatically. Pay only through JugaadHub.</p>
        </div>

        <div className="flex-1 overflow-y-auto no-scrollbar px-2 py-2 space-y-1">
          {dynamicContacts.map((c) => {
            const hasUnreadFromThisContact = c.id !== AI_AGENT_ID && chatMessages.some(
              (msg) => msg.sender_id === c.id && msg.receiver_id === user.id && msg.is_read === false
            );

            return (
              <div
                key={c.id}
                className={`group relative flex items-center rounded-xl border transition-all ${
                  c.id === activeContact?.id ? "bg-secondary text-secondary-foreground border-primary/30" : "border-transparent hover:bg-muted"
                }`}
              >
              <button
                type="button"
                onClick={() => { setActiveContact(c); setShowMobileList(false); }}
                aria-current={c.id === activeContact?.id ? "true" : undefined}
                className="flex min-w-0 flex-1 items-center gap-3 rounded-xl px-3 py-2.5 text-left"
              >
                <div className={`w-10 h-10 rounded-full ${c.color} flex items-center justify-center font-bold shrink-0 relative ring-1 ring-border`}>
                  {c.avatar}
                  {hasUnreadFromThisContact && (
                    <span className="absolute top-0 right-0 w-3 h-3 bg-destructive border-2 border-popover rounded-full"></span>
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1">
                    <p className={`text-sm truncate ${hasUnreadFromThisContact ? "font-bold text-foreground" : "font-medium text-foreground/80"}`}>
                      {c.name}
                    </p>
                    {c.is_verified && <ShieldCheck className="w-3.5 h-3.5 text-primary fill-primary/20 shrink-0" />}
                  </div>
                  {c.enrollment && (
                    <p className="font-mono text-[11px] tabular-nums text-muted-foreground">{c.enrollment}</p>
                  )}
                </div>
              </button>
              {c.id !== AI_AGENT_ID && (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(c)}
                  aria-label={`Delete chat with ${c.name}`}
                  title="Delete chat"
                  className="icon-btn mr-1.5 h-8 w-8 shrink-0 text-muted-foreground hover:text-destructive-text sm:opacity-0 sm:focus-visible:opacity-100 sm:group-hover:opacity-100"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
              </div>
            );
          })}
        </div>
      </aside>

      {/* Main Chat Area */}
      <div className={`${!showMobileList ? "flex" : "hidden"} sm:flex flex-1 flex-col min-w-0 surface overflow-hidden sm:rounded-2xl`}>
        {activeContact ? (
          <>
            <div className="sticky top-0 z-10 bg-card border-b border-border px-3 sm:px-4 py-3 flex items-center gap-3">
              <button onClick={() => setShowMobileList(true)} aria-label="Back to conversations" className="sm:hidden icon-btn h-9 w-9">
                <ArrowLeft className="w-4 h-4" />
              </button>
              <div className={`w-9 h-9 rounded-full ${activeContact.color} flex items-center justify-center font-bold shrink-0 ring-1 ring-border`}>
                {activeContact.avatar}
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <p className="font-semibold text-foreground text-sm truncate">{activeContact.name}</p>
                  {activeContact.is_verified && (
                    <div title="Verified User" className="flex items-center justify-center p-0.5 rounded-full bg-secondary border border-primary/30 shrink-0">
                      <ShieldCheck className="w-3.5 h-3.5 text-primary fill-primary/20" />
                    </div>
                  )}
                </div>
                {activeContact.enrollment && (
                  <p className="font-mono text-[11px] tabular-nums text-muted-foreground" title="Enrollment number from their verified @std.ggsipu.ac.in email">
                    Enrollment {activeContact.enrollment}
                  </p>
                )}
              </div>
              {activeContact.id !== AI_AGENT_ID && (
                <div className="ml-auto flex items-center gap-2">
                  <div className="hidden sm:inline-flex chip bg-secondary text-secondary-foreground border-primary/30 uppercase tracking-wider">
                    <div className="w-1.5 h-1.5 bg-primary rounded-full animate-pulse" />
                    <span className="text-[10px] font-bold">Live</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(activeContact)}
                    aria-label={`Delete chat with ${activeContact.name}`}
                    title="Delete chat"
                    className="icon-btn h-9 w-9 text-muted-foreground hover:text-destructive-text"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              )}
            </div>

            <div className="flex-1 overflow-y-auto px-3 sm:px-5 py-5 space-y-4">
              {currentChat.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-muted-foreground space-y-3">
                  <div className="flex h-16 w-16 items-center justify-center rounded-2xl surface-muted">
                    <MessageSquareOff className="w-8 h-8" />
                  </div>
                  <p className="text-sm font-medium">No messages yet. Say hi to {activeContact.name.split(' ')[0]}!</p>
                </div>
              ) : (
                currentChat.map((msg) => {
                  const isMine = msg.sender_id === user.id;
                  return (
                    <div key={msg.id} className={`flex animate-fade-in ${isMine ? "justify-end" : "justify-start"}`}>
                      {!isMine && (
                        <div className={`w-7 h-7 shrink-0 rounded-full border flex items-center justify-center text-[10px] font-bold mr-2 mt-auto ${msg.sender_id === AI_AGENT_ID ? "bg-primary text-primary-foreground border-primary" : "bg-muted text-foreground border-border"}`}>
                          {msg.sender_id === AI_AGENT_ID ? <Bot className="w-4 h-4" /> : activeContact.avatar}
                        </div>
                      )}
                      <div className={`max-w-[90%] sm:max-w-[70%] rounded-2xl px-4 py-2.5 ${
                        isMine ? "bg-primary text-primary-foreground rounded-br-md shadow-sm" : "bg-card border border-border text-card-foreground rounded-bl-md shadow-xs"
                      }`}>
                        {/* Ensure whitespace is preserved for markdown-style lists */}
                        <p className="text-sm leading-relaxed break-words whitespace-pre-wrap">{renderText(msg.text)}</p>

                        {/* 🎉 This block renders the cards if data.items was sent! */}
                        {msg.items && msg.items.length > 0 && (
                          <div className="flex flex-col gap-3 mt-4">
                            {msg.items.map((item) => (
                              <Link
                                href={`/?rent=${item.id}`}
                                key={item.id}
                                className="flex items-center gap-3 sm:gap-4 p-3 bg-background text-foreground border border-border rounded-xl hover:bg-muted hover:border-primary/40 transition-all no-underline"
                              >
                                {item.image && (
                                  <img
                                    src={item.image}
                                    alt={item.title}
                                    className="w-16 h-16 object-cover rounded-lg border border-border shrink-0"
                                  />
                                )}
                                <div className="flex-1 overflow-hidden text-left">
                                  <h4 className="font-semibold text-sm m-0 text-foreground truncate">{item.title}</h4>
                                  <p className="text-xs text-muted-foreground m-0 line-clamp-1 mt-0.5">{item.description}</p>
                                  <p className="text-[10px] font-medium text-muted-foreground m-0 mt-1">Owner: {item.owner}</p>
                                </div>
                                <div className="text-right flex flex-col justify-between h-full min-w-max">
                                  <p className="font-bold text-sm text-primary m-0">₹{item.dailyRent}<span className="text-[10px] text-muted-foreground font-normal">/day</span></p>
                                  <span className="text-xs text-primary font-semibold hover:underline mt-2 inline-block">Rent Now ↗</span>
                                </div>
                              </Link>
                            ))}
                          </div>
                        )}

                        <p className={`text-[9px] mt-1 text-right font-medium ${isMine ? "text-primary-foreground/75" : "text-muted-foreground"}`}>
                          {formatTime(msg.created_at)}
                        </p>
                      </div>
                    </div>
                  );
                })
              )}
              {isAiTyping && (
                <div className="flex justify-start animate-fade-in">
                   <div className="w-7 h-7 shrink-0 rounded-full bg-primary text-primary-foreground border border-primary flex items-center justify-center mr-2 mt-auto"><Bot className="w-4 h-4" /></div>
                   <div className="bg-card border border-border rounded-2xl rounded-bl-md px-4 py-3 flex gap-1 items-center shadow-xs">
                     <div className="w-1.5 h-1.5 bg-muted-foreground rounded-full animate-bounce" />
                     <div className="w-1.5 h-1.5 bg-muted-foreground rounded-full animate-bounce delay-100" />
                     <div className="w-1.5 h-1.5 bg-muted-foreground rounded-full animate-bounce delay-200" />
                   </div>
                </div>
              )}
              <div ref={endRef} />
            </div>

            <div className="border-t divider bg-card p-3 sm:p-4">
              <div className="flex gap-2 items-end max-w-4xl mx-auto input-field rounded-xl p-1.5 transition-all focus-within:border-ring focus-within:ring-2 focus-within:ring-ring/25">
                <textarea
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      handleSend();
                    }
                  }}
                  placeholder={`Message ${activeContact.name}...`}
                  className="flex-1 resize-none bg-transparent px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground outline-none focus-visible:ring-0 focus-visible:ring-offset-0 max-h-32"
                  rows={1}
                />
                <button
                  onClick={handleSend}
                  disabled={!input.trim() || isAiTyping}
                  aria-label="Send message"
                  className="btn-primary h-11 w-11 shrink-0 p-0"
                >
                  <Send className="w-4 h-4" />
                </button>
              </div>
            </div>
          </>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center text-muted-foreground relative">
             <UserIcon className="w-16 h-16 mb-4 opacity-50" />
             <p>Select a contact to start chatting</p>
          </div>
        )}
      </div>
      {confirmDelete && (
        <Modal
          title="Delete this chat?"
          icon={<Trash2 className="h-4 w-4" />}
          size="sm"
          locked={deletingChat}
          onClose={() => setConfirmDelete(null)}
          footer={
            <div className="flex justify-end gap-2">
              <button onClick={() => setConfirmDelete(null)} disabled={deletingChat} className="btn-ghost">Cancel</button>
              <button onClick={() => deleteChat(confirmDelete)} disabled={deletingChat} className="btn-danger">
                {deletingChat ? "Deleting…" : "Delete chat"}
              </button>
            </div>
          }
        >
          <p className="text-sm text-muted-foreground">
            Your messages with <span className="font-semibold text-foreground">{confirmDelete.name}</span> will be removed from your inbox.
            They keep their copy, and the chat comes back if either of you sends a new message.
          </p>
        </Modal>
      )}
    </main>
  );
}
