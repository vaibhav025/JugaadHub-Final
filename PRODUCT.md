# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

USICT (GGSIPU) students, served on both sides of the marketplace with equal weight:

- **Renters** need gear for a short job: a camera or gimbal for a shoot, a lab kit or calculator for a practical, a textbook for one semester, tools for a hostel fix. They want something nearby, cheap by the day, and safe to pay for.
- **Owners** have gear sitting idle and want to earn from it without risking theft, damage or a "he-said-she-said" over condition.

Both sides use the app on their phones around campus and in hostels, often at the moment of handover. Desktop use is secondary. Admins (role `admin`) monitor activity from `/admin`.

## Product Purpose

JugaadHub is a peer-to-peer rental marketplace open only to verified students of one campus. It replaces informal WhatsApp borrowing with a structured, accountable flow: book, hand over with an OTP and a photo, return with a photo, and get the deposit back. Success means students save money, owners earn from idle gear, less gear gets bought for one use, and both sides finish a rental feeling protected.

## Positioning

- **Campus-gated trust.** Only `@std.ggsipu.ac.in` accounts can sign up. The check runs in the app and inside Postgres, so every counterparty is a real student.
- **Deposit held in escrow until the owner confirms the return.** The browser never touches money. Every amount is computed server-side in one locked transaction.
- **Proof at both ends:** a 4-digit OTP handover (5 attempts) plus timestamped before/after photos.
- No inventory and no logistics. It is hyper-local, and a new campus joins by whitelisting its domain.

## Operating Context

- **Rental lifecycle:** book (wallet or Razorpay; rent and deposit are held) → the owner verifies the renter's OTP → the owner takes a handover photo and gets the rent → the renter takes a return photo → the owner confirms the return → the deposit goes to the renter's wallet.
- **Negotiation:** renters can offer as low as 60% of the listed price, with turn-based counters before payment.
- **Chat:** in-app messaging masks phone numbers, UPI IDs, Aadhaar, PAN and card numbers. Jugaad AI (Gemini) understands Hinglish, suggests real listings and can schedule handover meetings.
- **Six categories:** Videography, Lab Gear, Electronics, Books, Tools, Music.
- **Fee:** a flat ₹9 platform fee.

## Capabilities and Constraints

- **Stack:** Next.js 16 App Router, React 19, TypeScript, Tailwind v3.4, Supabase (Postgres, Auth, Storage, Realtime, RLS), Razorpay, Cloudinary, Gemini. Deployed on Vercel.
- **Security model:** all money, rental-state and trust-badge changes go through authenticated `app/api/*` routes. The client never writes wallet, rental, payment or availability state (see `AGENTS.md`).
- **Demo features:** `DEMO_WALLET` and `DEMO_KYC` are off unless explicitly enabled.
- **Stage:** pre-launch, USICT only. The student team is CodeCrunchers.
- **Undecided** (see `docs/LEGAL_REVIEW_REQUIRED.md`):
  - operator identity and contact details;
  - the minimum age, which is 18+ or parental consent under the DPDP Act;
  - whether the wallet counts as an RBI prepaid payment instrument (PPI);
  - data retention periods.
- **Legal pages:** the policy pages are drafts (`LEGAL.isDraft = true`) and show bracketed placeholders.

## Brand Commitments

- **Name:** JugaadHub. The wordmark is "Jugaad" + "Hub" with the logo at `public/JugaadHub Logo.png`.
- **Hero line:** "Why buy it? Just jugaad it." (Never use "Own the Experience. Rent the Gear.": that is SharePal's tagline.)
- **Voice:** friendly and student-casual, with Hinglish welcome in the assistant. It is clear and procedural wherever money or trust is involved.
- **Escrow wording:** the "deposit held until return" promise is a core message wherever money appears.

## Evidence on Hand

- Real listings come from the live catalogue (Supabase `items`), and the item count can be shown live.
- Product walkthrough material is in `docs/VIDEO_BRIEF.md`. The security and compliance audit is in `docs/PRODUCTION_AUDIT.md`.
- Tests: 57 Vitest tests, plus Playwright end-to-end tests with axe WCAG 2.2 AA checks.
- **Not real:** the hero's "500+ Students" and the "400+" items fallback are placeholders. Do not reuse, inflate or present them as facts. Use live counts or no number.
- There are no testimonials, user reviews, partner logos or press yet. Do not fabricate them.

## Product Principles

1. **Trust is shown, not claimed.** Every safety promise maps to a real mechanism: escrow, OTP, photo proof, campus gating.
2. **Both sides feel protected.** Renter and owner flows get equal care, and neither side is the "customer" at the other's expense.
3. **Money flows are explicit.** Amounts, deposits, fees and refunds are always visible and computed by the server.
4. **Phone-first, at the handover.** The critical moments happen standing in a corridor with one hand free.
5. **Honest numbers only.** No vanity metrics until they are real.

## Accessibility & Inclusion

The target is WCAG 2.2 AA, enforced by axe checks in Playwright. The app must work in both light and dark themes and respect `prefers-reduced-motion`.
