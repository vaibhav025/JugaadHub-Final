# AGENTS.md

This file provides guidance to coding agents when working with code in this repository.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Commands

```bash
npm run dev        # Dev server at http://localhost:3000
npm run build      # Production build (also type-checks)
npm run lint       # ESLint
npm run typecheck  # tsc --noEmit
npm test           # Vitest: tests/unit (routes, Supabase mocked) + tests/db (migration applied to in-process Postgres via PGlite) — no network
npm run e2e        # Playwright (tests/e2e) against `next start` on :3100 — run `npm run build:e2e` first
                   # (builds into .next-e2e; never run `npm run build` while `npm run dev` is up — it breaks the dev server's HMR)
                   # Anonymous-visitor checks only (never signs up, logs in or pays).
```

## Architecture

**JugaadHub** is a campus peer-to-peer rental marketplace for USICT (GGSIPU) students: Next.js App Router, React 19, TypeScript, Tailwind v3.4, Supabase (Postgres, Auth, Storage, Realtime), Razorpay. Listing photos are in Supabase Storage (older ones still load from Cloudinary). The chat assistant uses Groq, Gemini or OpenRouter, whichever is up.

### Security model — read before touching data or money
- **The browser is untrusted.** It uses the anon key (`lib/supabaseClient.ts`) and can only do what Row Level Security and column grants allow (see `supabase/migrations/`): read the public catalogue, manage its own listings, read rentals it's a party to (never the OTP column), send/read its own messages, and read its own wallet balance via `jh_my_wallet_balance()`.
- **Everything involving money, rental state or trust badges goes through `app/api/*` route handlers**, which:
  1. authenticate with `requireUser(req)` (`lib/server/auth.ts`: verifies the `Authorization: Bearer <access token>` and enforces the `@std.ggsipu.ac.in` domain),
  2. validate input with zod via `readJson()` and rate-limit with `await limit()` (`lib/server/http.ts`),
  3. call the service-role client (`lib/server/supabaseAdmin.ts`) — mostly the `jh_*` SQL functions, which compute every amount from database values inside a single locked transaction.
- Client code calls these routes with `api()` from `lib/api.ts` (attaches the token). Never add client-side writes to `profiles.wallet_balance`, `rentals`, `payments`, or `items.is_available`.
- Razorpay: `lib/razorpayCheckout.ts` → `/api/payments/razorpay/order` (server-computed amount) → Razorpay window → `/verify` (HMAC check) → `finalizePayment()` (`lib/server/payments.ts`; asks Razorpay for the real amount, then `jh_finalize_payment` applies it exactly once; the webhook uses it too).
- **Chat assistant:** `/api/chat` answers simple item searches from the catalogue (`lib/server/search.ts`), then asks the first healthy provider (`lib/server/llm.ts`), then falls back to a built-in reply. It should never return an error because a provider is down.
- Never `select("*")` on `rentals` or `profiles` from the browser — use `RENTAL_COLUMNS` / explicit lists (`lib/columns.ts`, `ITEM_COLUMNS` in `context/AppContext.tsx`).
- Route files may only export HTTP handlers/config; put helpers in `lib/server/*`.
- Withdrawals work only with an `rzp_live_` key (`withdrawalsEnabled()`), so test-card money can't be cashed out.
- Demo-only features (`DEMO_WALLET`, `DEMO_KYC`) are off unless explicitly enabled.
- **Showing who someone is:** use `useIdentity(id)` / `useIdentities(ids)` (`lib/useIdentities.ts` → `/api/profiles`, signed-in only). It returns name + enrollment number built server-side from the verified email (`lib/identity.ts`). Never display `items.owner_name`, `messages.sender_name` or `profiles.full_name`: they are stale, user-editable snapshots.

### Rental lifecycle
Book (wallet or Razorpay; everything held) → owner verifies renter's 4-digit OTP (`/api/rentals/[id]/verify-otp`, 5 attempts) → owner handover photo (rent released to owner, clock starts) → renter return photo (`/api/rentals/[id]/proof`) → owner confirms return (`/api/rentals/[id]/settle`), or it settles automatically after 48 h (`/api/cron/settle`, daily) → deposit minus late fee credited to renter's wallet.

- `/api/rentals/[id]/actions`: cancel (before handover, full refund), dispute, extend, condition check. Disputes, withdrawals, reports and stuck rentals are handled at `/admin` (`/api/admin`).
- Late: 3 h grace, then one day's rent per started day, max 7; deposit → wallet → the `dues` table. Anyone overdue or with dues can't book or withdraw.
- The rules live in `supabase/migrations/20261226000000_rental_lifecycle.sql`; `lib/config.ts` and `lib/rental.ts` repeat them for display only, so change both.
- **Dates:** a booking has `start_date` and `end_date` (India time). 28 to 29 is one paid day, due by 11:59 pm on the 29th; the next booking can start on the 30th. `jh_check_dates` prevents overlaps; `jh_booked_ranges()` gives the public calendar (no names). `items.is_available` only means "not with a renter right now". Not picked up by the last day: automatic full refund. Client helpers: `lib/dates.ts` (days are `YYYY-MM-DD` strings), `components/ui/RentalCalendar.tsx`.
- **Meetings, reviews:** both through `/api/rentals/[id]/actions` (`meeting`, `review`). Reviews stay hidden until both are written or 7 days pass; never send unrevealed ones to a browser.
- **Limits** on items worth ₹5,000 or more: `jh_trust_level` (ok / double deposit / blocked), applied by `jh_booking_deposit`; admins clear them with `jh_clear_limits`.
- These rules live in `supabase/migrations/20261227000000_bookings_meetings_reviews.sql`, which also replaces some functions of the file above. Re-running the older file means running this one again after it.
- Negotiation: `/api/offers` → `/api/offers/[id]/respond` (turn-based) → `/api/offers/[id]/pay`.

### State
`context/AppContext.tsx` (`useApp()`): Supabase session user, catalogue items (+ public `rental_state` badges via `jh_active_rental_states()`), modal flags, toasts, chat messages (realtime), unread count. `AppProvider` is mounted in `components/ClientProviders.tsx` from `app/layout.tsx`.

### Pages
`/` marketplace · `/wallet` balance, rentals, OTP/proof/return actions · `/chat` messaging + Jugaad AI (phone/UPI masked on display only) · `/admin` dashboard (role `admin` via RLS `is_admin()`) · legal: `/privacy-policy`, `/terms-and-conditions`, `/cookie-policy`, `/refund-policy`, `/privacy-choices` (data export + deletion/correction requests). Business/legal details live in `lib/legal.ts`; open decisions in `docs/LEGAL_REVIEW_REQUIRED.md`.

### Styling

Tailwind CSS **v3.4** is what actually runs (`postcss.config.js` → `tailwindcss`, `@tailwind` directives in `app/globals.css`); the `@tailwindcss/postcss` v4 package and `postcss.config.mjs` are unused. The `@/*` path alias maps to the repo root.

The UI uses the **Nature** theme (tweakcn `nature` preset, the one behind 21st.dev's theme editor `?from=nature`), wired shadcn-style:
- **Tokens** live in `app/globals.css` as CSS custom properties holding bare OKLCH channels (`--primary: 0.5234 0.1347 144.1672`). `:root` = light (default), `.dark` = dark. `tailwind.config.js` maps them to semantic colors (`background`, `foreground`, `card`, `popover`, `primary`, `secondary`, `muted`, `accent`, `destructive`, `warning`, `border`, `input`, `ring`, `chart-1..5`) as `oklch(var(--x) / <alpha-value>)`, so `bg-primary/10` works. Radius and shadows also come from tokens. **Never hardcode hex/rgb or raw Tailwind palette colors (slate-, emerald-, …) in components.**
- **Fonts:** Inter (`font-sans`, default; `font-display` for headings, which adds tighter tracking in `globals.css`), Source Code Pro (`font-mono`, OTPs/codes), via `next/font` in `app/layout.tsx`. No serif or italic display type.
- **Dark mode:** `darkMode: "class"`. `components/ui/ThemeToggle.tsx` toggles `.dark` on `<html>` and stores `jh-theme` in localStorage; an inline script in the layout applies it before paint. A subtree can force the dark palette with `className="dark"` (the camera screen does) or the opposite palette with `theme-invert` (the spotlight's hidden layer does).
- **Component classes** (`app/globals.css`): `surface`, `surface-raised` (modals/menus/nav), `surface-muted`, `surface-hover`, `overlay`, `btn-primary`, `btn-secondary`, `btn-outline`, `btn-ghost`, `btn-danger`, `icon-btn`, `input-field`, `label`, `chip`, `skeleton`.
- **Primitives** (`components/ui/`): `AppBackground` (mounted in layout — pages must not set an opaque background), `Modal`, `StatusBadge`, `OtpInput`, `EscrowTimeline` (+ `getEscrowStage(rental)`), `ThemeToggle`.
- **Home** (`components/home/`, `HeroSection.tsx`, `CategoryNav.tsx`): the hero shows for everyone (the logo returns to it; signed-in users also get a status strip). `FloatingGear` drifts licensed cut-outs from `public/hero/` with CSS only — any new image needs an entry in `public/hero/CREDITS.md` and `app/credits/page.tsx`. Category tile accents (`--cat-*`) are used only on those tiles.
- **Charts:** Recharts can't resolve `var()` in SVG attributes — use `useThemeColors()` from `lib/useThemeColors.ts`.

### Audit
See `docs/PRODUCTION_AUDIT.md` for the security/compliance audit and deployment checklist. It and `docs/LEGAL_REVIEW_REQUIRED.md` are git-ignored because this repo is public: never commit them.

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
