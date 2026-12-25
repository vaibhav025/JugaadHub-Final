---
name: JugaadHub
description: Campus peer-to-peer rental marketplace for USICT students, with warm paper, canopy green and quiet trust.
colors:
  notebook-paper: "oklch(0.9711 0.0074 80.7211)"
  bark-ink: "oklch(0.3000 0.0358 30.2042)"
  canopy-green: "oklch(0.5234 0.1347 144.1672)"
  canopy-green-foreground: "oklch(1 0 0)"
  sprout-wash: "oklch(0.9571 0.0210 147.6360)"
  moss-ink: "oklch(0.4254 0.1159 144.3078)"
  oat-well: "oklch(0.9370 0.0142 74.4218)"
  clay-muted: "oklch(0.4495 0.0486 39.2110)"
  meadow-tint: "oklch(0.8952 0.0504 146.0366)"
  sandstone-line: "oklch(0.8805 0.0208 74.6428)"
  brick-alert: "oklch(0.5386 0.1937 26.7249)"
  ochre-signal: "oklch(0.7686 0.1286 74.0000)"
  ochre-ink: "oklch(0.4520 0.0890 55.0000)"
  forest-night: "oklch(0.2683 0.0279 150.7681)"
  forest-card: "oklch(0.3327 0.0271 146.9867)"
  linen-ink: "oklch(0.9423 0.0097 72.6595)"
  night-canopy: "oklch(0.6731 0.1624 144.2083)"
  night-leaf-text: "oklch(0.7660 0.1179 145.2950)"
  night-line: "oklch(0.3942 0.0265 142.9926)"
typography:
  display:
    fontFamily: "Inter, ui-sans-serif, system-ui, sans-serif"
    fontSize: "clamp(2.75rem, 7vw, 5.25rem)"
    fontWeight: 700
    lineHeight: 1.02
    letterSpacing: "-0.035em"
  headline:
    fontFamily: "Inter, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 700
    lineHeight: 1.4
    letterSpacing: "-0.025em"
  title:
    fontFamily: "Inter, ui-sans-serif, system-ui, sans-serif"
    fontSize: "15px"
    fontWeight: 600
    lineHeight: 1.375
  body:
    fontFamily: "Inter, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.5
  lede:
    fontFamily: "Inter, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 400
    lineHeight: 1.625
  label:
    fontFamily: "Inter, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 600
    lineHeight: 1
    letterSpacing: "0.05em"
  label-sm:
    fontFamily: "Inter, ui-sans-serif, system-ui, sans-serif"
    fontSize: "11px"
    fontWeight: 600
    lineHeight: 1.25
    letterSpacing: "0.05em"
  code:
    fontFamily: "Source Code Pro, ui-monospace, monospace"
    fontSize: "2.25rem"
    fontWeight: 700
    lineHeight: 1
rounded:
  sm: "4px"
  md: "6px"
  lg: "8px"
  xl: "12px"
  2xl: "16px"
  full: "9999px"
spacing:
  xs: "6px"
  sm: "10px"
  md: "16px"
  lg: "20px"
  xl: "24px"
  section: "64px"
components:
  button-primary:
    backgroundColor: "{colors.canopy-green}"
    textColor: "{colors.canopy-green-foreground}"
    typography: "{typography.body}"
    rounded: "{rounded.lg}"
    padding: "10px 16px"
  button-primary-hover:
    backgroundColor: "oklch(0.5234 0.1347 144.1672 / 0.9)"
  button-secondary:
    backgroundColor: "{colors.sprout-wash}"
    textColor: "{colors.moss-ink}"
    rounded: "{rounded.lg}"
    padding: "10px 16px"
  button-secondary-hover:
    backgroundColor: "{colors.meadow-tint}"
  button-outline:
    backgroundColor: "{colors.notebook-paper}"
    textColor: "{colors.bark-ink}"
    rounded: "{rounded.lg}"
    padding: "10px 16px"
  button-outline-hover:
    backgroundColor: "{colors.sprout-wash}"
    textColor: "{colors.moss-ink}"
  button-danger:
    backgroundColor: "{colors.brick-alert}"
    textColor: "{colors.canopy-green-foreground}"
    rounded: "{rounded.lg}"
    padding: "10px 16px"
  input-field:
    backgroundColor: "{colors.notebook-paper}"
    textColor: "{colors.bark-ink}"
    typography: "{typography.body}"
    rounded: "{rounded.lg}"
    padding: "10px 14px"
  chip:
    typography: "{typography.label}"
    rounded: "{rounded.full}"
    padding: "4px 10px"
  card:
    backgroundColor: "{colors.notebook-paper}"
    textColor: "{colors.bark-ink}"
    rounded: "{rounded.xl}"
  card-product:
    backgroundColor: "{colors.notebook-paper}"
    rounded: "{rounded.2xl}"
    width: "17rem"
  modal:
    backgroundColor: "{colors.notebook-paper}"
    rounded: "{rounded.2xl}"
    padding: "20px 24px"
  nav-floating:
    backgroundColor: "{colors.notebook-paper}"
    rounded: "{rounded.2xl}"
    padding: "10px 16px"
---

# Design System: JugaadHub

## Overview

**Creative North Star: "The Campus Commons"**

JugaadHub works like a shared green on campus, where students lend cameras, lab kits and textbooks to each other and get them back. The surface is warm notebook paper. Canopy green marks every action that moves trust or money forward. Bark-brown ink keeps the text warm instead of clinical. Everything is set in Inter: tight, bold display headings carry the voice, and the same face keeps prices and controls crisp. The home hero is the one loud moment: "Why buy it? Just jugaad it." with a hand-drawn green oval around *jugaad*, surrounded by real gear drifting slowly in the background.

Density is moderate. Listings sit in horizontal rails of fixed-width cards, not in a dense classified grid. Each card shows a status, a price, an owner and a deposit promise, and nothing more. Behind every page, two very soft green washes drift slowly. They add life without drawing attention. Trust shows up in concrete UI, never as decoration: the deposit-held strip on each card, the four-step escrow timeline, the OTP boxes set in mono.

The system rejects two looks outright. The first is OLX-style classified clutter: dense, noisy grids with loud badges everywhere. The second is fintech neon and glass: dark glassmorphism, neon gradients, crypto-dashboard sheen. Money flows through this app, but the app should feel like a friend's locker, not a trading terminal.

**Key Characteristics:**
- Warm paper neutrals (hue ~75–80) paired with one green hue family (~144–147) for every semantic accent.
- One sans family (Inter) for display and UI, with tight tracking at display sizes. Mono is reserved for codes.
- Quiet lift: flat at rest, hairline shadows, a 2px rise on hover.
- Floating chrome: the navbar and the mobile dock are rounded panels inset from the viewport edge.
- Full light and dark parity. Dark mode is forest night, not black.

## Colors

The palette is earthy and nearly monochrome: paper and bark neutrals, one family of greens, plus ochre and brick reserved for state.

### Primary
- **Canopy Green** (`canopy-green`): primary buttons, the active progress fill, focus rings, category eyebrows and live dots. It is the colour of "go ahead, it's safe". In dark mode it becomes **Night Canopy** for fills and rings. Text set in the primary colour switches to **Night Leaf Text**, because Night Canopy reaches only ~4.2:1 on the dark background (enforced in `app/globals.css`).

### Secondary
- **Sprout Wash** (`sprout-wash`) with **Moss Ink** (`moss-ink`) as its text: the background behind reassurance, used for the deposit-protection strip, the "Available" badge, the active bottom-nav tab, modal icon tiles and secondary buttons.
- **Meadow Tint** (`meadow-tint`): the hover state of secondary buttons, the "Booked/escrow" badge, and the drifting background wash.

### Tertiary (state only)
- **Ochre Signal** (`ochre-signal`) / **Ochre Ink** (`ochre-ink`): the "Rented" state, star ratings and warnings. It is derived from the same earth hues.
- **Brick Alert** (`brick-alert`): destructive actions, overdue rentals and unread dots. Body-size red text uses the `destructive-text` token, which is lighter in dark mode.

### Neutral
- **Notebook Paper** (`notebook-paper`): page, card, popover and input backgrounds in light mode. Cards are the same colour as the page and separate from it by border and shadow, not by tone.
- **Bark Ink** (`bark-ink`): all primary text. It is a warm brown-black, never pure black.
- **Oat Well** (`oat-well`) / **Clay Muted** (`clay-muted`): recessed wells (bill breakdowns, stat values, OTP boxes, skeletons) and their secondary text.
- **Sandstone Line** (`sandstone-line`): every border, divider and input stroke.
- **Forest Night** / **Forest Card** / **Linen Ink** / **Night Line**: the dark palette. Background, raised card, text and border.

### Named Rules
**The Token-Only Rule.** Components never use hex, rgb or raw Tailwind palette colours (`slate-`, `emerald-`, …). Every colour comes from a semantic token, as `oklch(var(--x) / α)`. Recharts gets resolved colours from `useThemeColors()`.

**The One Green Rule.** All positive and brand signals share hue ~144. Express emphasis with lightness and alpha (`bg-primary/10`, `border-primary/25`), never with a second accent hue.

**The Category Accent Exception.** The six category tiles on the home page each get one muted earth accent (`--cat-videography` ochre 65, `--cat-lab` sage teal 180, `--cat-electronics` slate blue 250, `--cat-books` clay 38, `--cat-tools` olive 125, `--cat-music` heather 330, all at L≈0.50 so white text clears 4.5:1). They appear only on those tiles, never as brand or state colours elsewhere.

## Typography

**Display Font:** Inter via `font-display` (adds -0.025em tracking)
**Body Font:** Inter (fallback ui-sans-serif, system-ui)
**Label/Mono Font:** Source Code Pro (fallback ui-monospace), for OTPs, codes and verification digits only

**Character:** Premium and minimal. One neutral sans does everything; hierarchy comes from size, weight and tracking, never from a second family or italics.

### Hierarchy
- **Display** (700, 44px rising to 84px, line-height 1.02, -0.035em): the hero headline only, "Why buy it? / Just *jugaad* it." The word *jugaad* is Canopy Green inside a hand-drawn oval; a short stroke underlines "buy". Both strokes draw in once on load (650ms and 350ms) and appear already drawn under reduced motion.
- **Headline** (700, 16–18px, -0.025em): modal titles, section headings and the navbar wordmark, in `font-display`.
- **Title** (600, 15px, line-height 1.375): listing titles on cards, clamped to two lines.
- **Body** (400, 14px, line-height 1.5): UI copy, inputs and buttons (buttons use 600). The hero lede runs at 16–18px with relaxed leading (1.625), capped at `max-w-md`.
- **Label** (600, 12px, uppercase, 0.05em tracking): form labels and section labels.
- **Label small** (600, 11px): card meta, category lines on cards and suggestions, chips, dock labels, unread badges, units like "/day". This is the floor: nothing in the UI is set below 11px.
- **Code** (700, 30–36px, mono): one OTP digit per recessed box.

### Named Rules
**The No-Costume Rule.** No serif, script or italic display type. The voice comes from the copy and the hero's hand-drawn oval, not from a decorative face.

**The Tabular Money Rule.** Prices, counts and amounts use `tabular-nums`, so figures line up and don't jitter as they change.

## Layout

Content sits in a centred `max-w-7xl` (1280px) column with 16px side gutters. Categories are a horizontal scroll strip.

**Feed.** With fewer than 12 results, or whenever a search or category filter is on, the feed is one wrapping grid of fixed 17rem cards under a heading that names the filter ("Results for “cam”", "Videography", "All gear") plus a count. With 12 or more unfiltered items, it splits into rails (Trending, only when items have reviews; Quick Pickups under ₹100; New Listings) and each item appears in exactly one rail. Rails scroll horizontally. From `md` up they get prev/next buttons and a 64px fade at the right edge to show there is more.

**Home page order.** Hero (for everyone; the logo always returns here), then the status strip for signed-in students, the category tiles, the feed, "How a rental works", and the footer. Floating gear: six cut-outs from `lg` up, the two top corners from `sm`, and two small 40%-opacity items at the edges on phones, so the category tiles land inside the first screen at 390×844 (enforced by an e2e test).

The rhythm builds on Tailwind's 4px scale, with 10px (`2.5`) as the recurring inner step: card padding 16px, modal padding 20–24px, gaps of 8–12px between controls, and 48–64px of section padding at the top of the hero.

Mobile: the navbar search drops to a full-width second row. A floating bottom dock (`md:hidden`) inset 12px from the edges takes over primary navigation and respects `safe-area-inset-bottom`. Modals become bottom sheets (`rounded-t-2xl`, `items-end`) and centre from `sm` up, with a height cap of `92dvh`.

## Elevation & Depth

The system uses quiet lift. Surfaces are flat at rest. A neutral 10%-black hairline shadow (`shadow-sm`) separates cards from the same-coloured page. Depth grows only for things that float above content: the sticky navbar, the dock, modals, menus and toasts use `surface-raised` (`shadow-xl`). Interactive cards rise 2px on hover, pick up a 35% primary border and gain `shadow-lg`. Tonal recess (`surface-muted`) marks wells that hold values. The overlay is 40% black with a 2px blur. That is the only blur in the system apart from the background washes.

### Shadow Vocabulary
- **Hairline** (`0 1px 3px 0 hsl(0 0% 0% / 0.10), 0 1px 2px -1px hsl(0 0% 0% / 0.10)`): cards and primary buttons at rest.
- **Hover lift** (`0 1px 3px 0 hsl(0 0% 0% / 0.10), 0 4px 6px -1px hsl(0 0% 0% / 0.10)`): interactive cards under the pointer.
- **Floating** (`0 1px 3px 0 hsl(0 0% 0% / 0.10), 0 8px 10px -1px hsl(0 0% 0% / 0.10)`): navbar, dock, modals, menus, toasts.

### Named Rules
**The Lift-On-Intent Rule.** Shadows grow only in response to hover or to a layer floating over content. Never stack a heavy shadow on a resting element.

## Shapes

All corners derive from one 8px base radius (`--radius: 0.5rem`). Controls (buttons, inputs, icon buttons, rate badges) use 8px. Content containers (cards, the escrow timeline) use 12px. Floating chrome, product cards and modals use 16px. Chips, status badges, timeline nodes and avatars are fully round. Borders are 1px Sandstone Line everywhere. Hover borders shift toward green rather than thickening. Images clip inside their card's radius and scale to 1.06 on hover.

## Components

### Buttons
Friendly and dependable: rounded but not bubbly, semibold labels, and a gentle 0.98 press scale.
- **Shape:** gently rounded (8px). Hero CTAs go to 12px with larger padding (14px 28px, 16px text).
- **Primary:** Canopy Green fill with a white label, padding 10px 16px, 14px semibold, hairline shadow. On hover the fill drops to 90% opacity. Trailing arrow icons nudge up and right on hover.
- **Secondary:** Sprout Wash fill with Moss Ink text. Hover moves to Meadow Tint.
- **Outline:** a paper fill with an input-colour border. On hover the border turns 40% green and the fill becomes Sprout Wash.
- **Ghost / Icon:** no fill, with an Oat Well hover. Icon buttons are 40×40 and use muted text that darkens on hover.
- **Danger:** Brick Alert fill.
- **Focus / Disabled:** every button gets a 2px green ring with a 2px background offset on `:focus-visible`. Disabled buttons sit at 50% opacity with pointer events off.

### Chips
- **Style:** a fully round pill, 11px semibold, 1px tinted border with a matching tinted fill. An icon or a live dot leads the label.
- **StatusBadge states:** Available (Sprout/Moss), Booked (Meadow), Rented (Ochre 15%), Overdue (Brick 10%, with a pulsing live dot) and Pending (Oat/Clay).

### Cards / Containers
- **Corner Style:** 12px (`surface`), or 16px for product cards.
- **Background:** the same paper as the page, separated by a 1px Sandstone border and the hairline shadow.
- **Shadow Strategy:** quiet lift (see Elevation).
- **Internal Padding:** 16px. Recessed wells use Oat Well with a 70% border.
- **Product card:** a 17rem fixed width. A 176px image carries the status badge top-left and a paper price tag bottom-left (bold rupee figure, "/day" in muted text). The badge sits on an opaque background pill so it stays readable over any photo. Rented items desaturate to 50%.
  - **Body:** a green category line, the rating, a two-line title, the owner, and a Sprout Wash "deposit held until return" strip. The action row sits at the bottom.
  - **Rating:** an ochre star with a count, shown only when the item has reviews. Otherwise the card says "New listing", never a default 5.0.
  - **Owner's own card:** a dashed "This is your listing" note, not a disabled button. Delete is a two-tap inline confirm: the trash button expands to a brick "Remove?" pill and disarms on blur.

### Inputs / Fields
- **Style:** a paper fill, 1px input border, 8px radius, padding 10px 14px, an `xs` shadow, and a placeholder at 70% muted.
- **Focus:** the border turns ring green, plus a 2px ring at 25% green.
- **Error / Disabled:** `aria-invalid` gives a brick border with a 20% brick ring. Disabled fields sit at 50% opacity with a not-allowed cursor.
- **Labels:** 12px uppercase semibold muted text, placed 6px above the field.

### Navigation
- **Top bar:** a sticky, floating `surface-raised` panel inset 12–16px from the viewport, with a 16px radius, a 95% popover fill and a small backdrop blur. It holds the logo tile and a bold wordmark ("Jugaad" in Bark Ink, "Hub" in Canopy Green), a centred search with auto-suggest, and icon actions with a brick unread badge.
- **Messages** use a chat-bubble icon, never a bell. The unread badge is a brick pill with an 11px tabular count and a 2px popover-coloured ring.
- **Search** is a proper combobox: arrow keys move through up to 5 suggestions and Enter commits. Committing scrolls to the feed and drops the on-screen keyboard. The browser's clear "×" is re-drawn in muted ink.
- **Mobile dock:** a floating raised panel at the bottom with four equal tabs (Home, Search, Chat, Wallet), each an icon over an 11px semibold label. The active tab gets a Sprout Wash fill, a green icon lifted 2px, and `aria-current="page"`. The transition uses the spring easing (`cubic-bezier(0.34, 1.56, 0.64, 1)`).

### Escrow Timeline (signature)
A four-node horizontal stepper: Handover, Deposit Held, Returned, Funds Released. A 4px track runs between the node centres, and the green fill animates its width over 700ms. Completed nodes are solid green with a check mark. The current node has a paper fill, a green border, a 4px 15% green ring and a slow ping. Upcoming nodes are Oat Well. It has a compact variant for lists.

### How a Rental Works (signature)
The homepage explainer, built on the escrow timeline's own rail: four 40px nodes (Sprout Wash fill, green icon, a 4px background-coloured ring cutting the track) on a 1px Sandstone track. The track runs vertically on phones and horizontally from `md` up. A segmented "I'm renting / I'm lending" tab switch (a muted well with a card-coloured selected pill) swaps the four steps. Every step names a real mechanism: the deposit hold, the OTP, the photos, the owner's confirmation. Steps enter with `slide-up`, staggered 60ms.

### Home Hero (signature)
Centred text over a layer of real gear cut-outs (camera, calculator, Arduino, drill, boombox, guitar; sources in `/credits`) that drift with CSS only: 8–16px of translation and ±4° of rotation over 17–24s, alternating, with staggered negative delays, and a soft two-layer drop shadow. Below the headline: one lede sentence, "Browse gear" and "List your gear", and a trust line (campus email only, deposit held until return, OTP + photo, and a live item count only when it is above zero).

### Status Strip
Signed-in students see a slim `surface` row under the hero: "Welcome back, Name." plus one line of live status (the active-rental count, or a nudge to browse or list), and "Open wallet" / "List gear".

### Category Tiles (signature)
Six `<button aria-pressed>` tiles: name, one-line blurb and a large outline icon in the category accent, with a 4px accent band along the bottom. On hover (pointer devices only), keyboard focus or selection, the band scales up to fill the tile from the bottom (`scaleY`, 280ms, `cubic-bezier(0.23, 1, 0.32, 1)`), text turns white, the tile lifts 2px and an arrow fades in. A swipeable row on phones, 3 columns from `sm`, 6 from `lg`. Selecting one filters the feed; selecting it again clears the filter.

### Empty States
A dashed Sandstone border box (no fill), a 56px recessed icon tile, a bold title and one muted sentence. Each cause has its own copy and action: no match (Clear search / Show all categories), an empty category or catalogue (List your gear), or a load failure (Try again).

### OTP Input (signature)
One recessed Oat Well box per digit, 56×64, 12px radius, with 36px bold Source Code Pro numerals. A wrong code triggers the `shake` keyframe.

### Modal
A raised panel that is a bottom sheet on mobile and centred from `sm` up (sm/md/lg widths: 384px, 448px, 672px). The header has an optional 36px Sprout Wash icon tile and a bold title, with a divider below. The modal can lock (no Esc, no backdrop close, no X) while a payment is processing. It enters with `slide-up` (250ms, `cubic-bezier(0.22, 1, 0.36, 1)`).

### App Background
A fixed decorative layer behind every page. It paints the background colour plus two blurred (140px) circles of Meadow Tint and Sprout Wash that drift over 26s and 34s. Pages must not set their own opaque background.

## Do's and Don'ts

### Do:
- **Do** pull every colour from the semantic tokens, and use alpha modifiers (`/10`, `/25`, `/35`) for tints.
- **Do** set prices as bold sans figures with a muted "/day" unit. Show the deposit promise wherever money is shown.
- **Do** use the component classes (`surface`, `surface-raised`, `surface-muted`, `btn-*`, `input-field`, `label`, `chip`, `icon-btn`) before writing new utility stacks.
- **Do** check both light and dark mode, and use Night Leaf Text for green text on dark backgrounds.
- **Do** keep motion short (200–300ms) with the `cubic-bezier(0.22, 1, 0.36, 1)` ease-out. Honour `prefers-reduced-motion`, which the global stylesheet already flattens.

### Don't:
- **Don't** drift toward OLX-style classified clutter: dense grids, loud stacked badges, competing callouts on one card.
- **Don't** drift toward fintech neon or glass: dark glassmorphism, neon gradients, glowing crypto-dashboard sheen.
- **Don't** hardcode hex/rgb or use raw Tailwind palette colours (`slate-`, `emerald-`, `gray-`) in components.
- **Don't** introduce a second accent hue. Ochre and brick are for state only, never decoration. The category tile accents are the one documented exception.
- **Don't** set a page-level opaque background over `AppBackground`.
- **Don't** use serif or italic display type, and don't use mono outside codes, OTPs and enrollment numbers.
- **Don't** put a kicker or eyebrow chip above a headline. The headline carries itself.
- **Don't** show a rating, a count or a "trending" label that isn't backed by real data. Show "New listing" or nothing.
- **Don't** use `window.confirm`, or a disabled button as a status label.
