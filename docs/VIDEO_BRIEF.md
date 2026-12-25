# JugaadHub — Video Brief (30–60s motion graphics promo)

## 1. Identity

- **Project:** JugaadHub
- **Tagline:** *Why buy it? Just jugaad it.* (hero headline on the site)
- **Alt one-liner:** Borrow what you need, lend what you don't, all within a verified college community.
- **Team:** CodeCrunchers · USICT, GGSIPU

## 2. The problem

Students buy gear they'll use for a few hours: cameras, lab kits, calculators, tools. **Paying ₹2,000 for something you'll use for 10 hours** wastes pocket money and adds to "buy, use once, throw" waste. Borrowing over WhatsApp is free but gives owners no protection: no identity checks, no deposit, and no proof of what condition an item was handed over in.

## 3. The solution

JugaadHub is a peer-to-peer rental marketplace that only students from one campus can use. A student lists gear that is sitting idle, and another verified student rents it by the day. The platform holds a refundable deposit, checks the handover with an OTP, and records the item's condition with timestamped photos, so both sides are protected. It's open only to `@std.ggsipu.ac.in` accounts, and there's no middleman.

## 4. Key features

| Feature | One-line benefit |
|---|---|
| **Campus-gated access** | Only `@std.ggsipu.ac.in` emails can sign up, including via Google. The check runs in the app *and* inside the Postgres database, so every user is a real student. |
| **Escrow deposit** | The renter's deposit stays locked until the **owner confirms the return**, so owners are protected against theft and damage. |
| **OTP handover** | At handover the owner enters the renter's 4-digit code. The server checks it and locks after 5 wrong tries, which proves the item changed hands. |
| **Live photo proof** | The camera captures "before" and "after" shots stamped with *"JugaadHub BEFORE/AFTER Proof: [timestamp]"*, so there's no he-said-she-said over damage. |
| **Bargain, then chat safely** | Renters can offer down to 60% of the listed price in turn-based negotiation. In-app chat hides phone numbers, UPI IDs, Aadhaar, PAN and card numbers ("🔒 HIDDEN BY JUGAADHUB"). |

Bonus beat: **Jugaad AI Assistant** (Google Gemini) understands Hinglish ("Bhai videography ke liye gears batao"), suggests real listings and can book a handover meeting on Google Calendar.

## 5. How it works (5 beats)

1. **Sign in** with your campus email. Outsiders get "Access Denied: Only verified USICT student IDs are allowed."
2. **Discover** gear across 6 categories: Videography, Lab Gear, Electronics, Books, Tools, Music.
3. **Book & pay** with the wallet or Razorpay. Rent goes to the owner, the deposit is held in escrow, and there's a flat ₹9 platform fee.
4. **Handover:** the owner verifies the renter's OTP and takes a "before" photo.
5. **Return:** the renter takes an "after" photo, the owner confirms, and the deposit goes back to the renter's wallet.

## 6. Tech stack and what's impressive

- **Frontend:** Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS, Lucide icons, Recharts (admin analytics). Deployed on Vercel.
- **Backend:** Supabase (Postgres, Auth, Realtime chat, Storage, Row Level Security), Cloudinary (listing photos), Razorpay (test mode), Google Gemini (AI assistant with function calling), Telegram Bot API (login alerts).
- **Technically impressive:**
  - **The browser never touches money.** All wallet, escrow and rental changes go through authenticated API routes that call SQL functions. These lock rows and work out every amount from the database in a single transaction.
  - **Razorpay payments are verified on the server** with an HMAC signature check. Finalisation is idempotent and shares one code path with a signed webhook.
  - **Built-in security:** RLS on every table, column-level grants, rate limiting, zod input validation, magic-byte checks on uploads, CSP and security headers.
  - **Tested:** 57 Vitest tests (unit, route, and the migration run against in-process Postgres) and Playwright end-to-end tests with axe WCAG 2.2 AA accessibility checks.
  - **Visual polish:** a cursor "spotlight" in the hero reveals the opposite light/dark theme underneath.

## 7. Who it's for and why it matters

- **Who:** college students who need lab coats, calculators or equipment; content creators who need cameras, gimbals and mics; hostel residents who need everyday items.
- **Impact:** students save money, owners earn from idle gear, reuse cuts waste, and a structured, accountable system replaces chaotic WhatsApp renting.
- **Scales cheaply:** no inventory, no logistics (it's hyper-local), and new campuses join by whitelisting another `ac.in` domain.

## 8. Brand

**Colours** ("Nature" theme from `app/globals.css`, converted from OKLCH):

| Role | Hex |
|---|---|
| Primary (forest green) | `#2E7D32` |
| Deep green (text on light green) | `#1B5E20` |
| Bright leaf green (highlights) | `#4CAF50` |
| Mint accent | `#C8E6C9` |
| Pale mint surface | `#E8F5E9` |
| Background (warm cream) | `#F8F5F0` |
| Foreground (dark earth brown) | `#3E2723` |
| Warning / "Booked" (ochre) | `#E4A64C` |
| Destructive / "Access Denied" | `#C62828` |
| Dark-mode background / card | `#1C2A1F` / `#2D3A2E` |
| Logo teal / logo navy outline | ≈ `#3A6E67` / ≈ `#14233F` |

**Fonts:** Merriweather (serif, Black 900, for display headings like "Own the *Experience.*"), Montserrat (UI and body), Source Code Pro (OTPs and codes).

**Logo** (`public/JugaadHub Logo.png`): a circular badge with a teal top and a cream lower half, outlined in thin navy. In the centre, a crossed **wrench and screwdriver** sit inside a cream ring, surrounded by small line icons: a gear with a checkmark, a user with a key, gears with a magnifier, and card-to-phone payment. "JUGAAD HUB" is set in bold condensed teal type along the bottom arc.

**Vibe:** warm, earthy and trustworthy. It should feel like a friendly campus bazaar with bank-grade safety: cream paper backgrounds, leaf greens, rounded cards and gentle floating motion (the hero's item cards bob up and down). The copy can be playful and desi ("Jugaad", Hinglish lines) while the visuals stay clean.

## 9. The one thing judges should remember

**JugaadHub isn't just a listings board. It's a trust layer for campus sharing.** Six layers protect every rental: campus-only login, KYC, escrow deposit, OTP handover, timestamped before/after photos, and chat that hides personal details. The money logic runs in the database, not the browser.

## 10. Closing call to action

- **Try it:** jugaad-hub.vercel.app
- **Code:** github.com/vaibhav025/JugaadHub-Final
- **End card:** "JugaadHub — Why buy it? Just jugaad it." · Team CodeCrunchers · USICT, GGSIPU
- **Closing line (from the deck):** *"JugaadHub isn't just an idea, it's the beginning of a campus economy."*
