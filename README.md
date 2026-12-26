# JugaadHub

Campus-first peer-to-peer rental marketplace for students to list, discover, rent, and safely return gear inside a trusted college community.

JugaadHub is built around a simple idea: students should not have to buy expensive items for short-term needs. Instead, they can borrow from other students, while lenders stay protected by a deposit held until the return, a handover code, chat and photo proof.

## Highlights

- Campus-only access with `@std.ggsipu.ac.in` accounts
- Listings with photo, daily rent, deposit, item value and maximum rental length
- Checkout from the wallet or with Razorpay, with optional price negotiation
- Rent and deposit held until the handover; full refund if either side cancels before it
- Booking by date with a calendar per item: booked days are greyed out, and bookings never overlap
- Handover meetings: one person suggests a time and place, the other accepts
- A private calendar of everything you rented and lent
- Two-way reviews with stars, and limits on costly items for low-rated renters
- Handover with a 4-digit code and live camera photos
- Late fees, extra-day requests, and a "Report a problem" flow settled by an admin
- Wallet with history and withdrawals to UPI (sent by an admin)
- Chat between renter and owner, with phone numbers and UPI IDs hidden
- Jugaad AI assistant that switches between Groq, Gemini and OpenRouter, and still answers when all are down
- Admin dashboard: disputes, withdrawals, reported listings, privacy requests and statistics

## Problem It Solves

Students often need access to cameras, calculators, lab kits, speakers, books, or tools for a few hours or days. Buying these items is expensive and wasteful. JugaadHub turns unused student-owned gear into a campus utility network:

- Rent what you need, only when you need it
- Earn from items that would otherwise sit idle
- Keep both sides safer with held deposits, chat, and proof capture

## Product Flow

1. A student signs in with a campus account and lists an item.
2. Another student books it, or first agrees on a price with the owner.
3. The renter pays rent + deposit + platform fee. JugaadHub holds all of it.
4. They meet. The renter gives the owner a 4-digit code, and the owner takes a handover photo. The rent goes to the owner.
5. The renter takes a return photo when giving the item back. Late returns cost one day's rent per late day.
6. The owner confirms the return, or reports a problem within 48 hours. Otherwise the deposit is refunded automatically.

## Tech Stack

### Frontend

- Next.js 16 App Router
- React 19
- TypeScript
- Tailwind CSS
- Lucide React
- Recharts

### Backend and Services

- Next.js route handlers in `app/api`
- Supabase Auth, Postgres, Realtime and Storage
- Razorpay for online payments
- Groq, Google Gemini and OpenRouter for the assistant
- Telegram Bot API for login alerts

## Project Structure

```text
app/                    Pages, and app/api for everything that touches money or rental state
components/             UI: home/, wallet/, legal/ and ui/ (shared building blocks)
context/                App-wide state (session, items, chat)
lib/                    Shared rules and helpers; lib/server is server-only
supabase/migrations/    Database schema and rules, applied in file-name order
tests/                  unit/, db/ and e2e/
docs/                   Video brief (the audit and legal notes are kept out of the public repo)
```

`AGENTS.md` explains the architecture and security rules in detail. `DESIGN.md` and `PRODUCT.md` describe the design system and the product.

## Environment Variables

Copy `.env.example` to `.env.local` and fill it in. Each variable is explained there.

## Local Setup

### 1. Clone and install

```bash
git clone <your-repo-url>
cd JugaadHub
npm install
```

### 2. Add environment variables

Create `.env.local` from `.env.example`.

### 3. Start the dev server

```bash
npm run dev
```

Open `http://localhost:3000`.

## Database

Run the files in `supabase/migrations/` in order, in the Supabase SQL Editor. Run a new migration before deploying the app version that needs it.

## Scripts

```bash
npm run dev         # development server
npm run build       # production build
npm run lint
npm run typecheck
npm test            # unit and database tests, no network needed
npm run build:e2e && npm run e2e   # browser tests
```

## Deployment Notes

- Add all environment variables before building, and keep `SUPABASE_SERVICE_ROLE_KEY` server-only
- Set `CRON_SECRET`: `vercel.json` runs a daily job that refunds deposits
- Point the Razorpay webhook to `/api/payments/razorpay/webhook`
- Add the production address to the Supabase Auth redirect URLs
- Right before switching Razorpay to live keys, run `supabase/launch/reset_test_money.sql` once: balances from testing would otherwise become withdrawable
- Withdrawals stay off while the Razorpay key is a test key
- Before launch, work through the internal audit and legal notes (kept by the team, not in this repo)

## Team

- Vaibhav Singla: https://github.com/vaibhav025
- Bhavya Bansal: https://github.com/Bhavya080507
- Rohan Garg: https://github.com/RohanGarg1818
- Aryan Kumar Srivastava: https://github.com/Aryan-sri19

## Why JugaadHub Matters

JugaadHub is a trust layer for campus sharing. It combines marketplace convenience with the safety systems that matter in real student exchanges: campus-only accounts, held deposits, OTP-based handover, chat, and return-proof capture.
