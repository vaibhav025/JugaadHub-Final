// ─────────────────────────────────────────────────────────────────────────────
// Business & legal details used across the policy pages.
// Every value wrapped in [square brackets] is a PLACEHOLDER that must be confirmed
// by the JugaadHub team (and ideally reviewed by a lawyer) before launch.
// See docs/LEGAL_REVIEW_REQUIRED.md for the full list of open decisions.
// ─────────────────────────────────────────────────────────────────────────────

export const LEGAL = {
  /** Date shown as "Last updated" on every policy page (ISO yyyy-mm-dd). */
  lastUpdated: "2026-12-26",
  /** Draft banner is shown on policy pages while this is true. */
  isDraft: true,

  productName: "JugaadHub",
  website: "https://jugaad-hub.vercel.app",
  operatorName: "[Legal name of the person/entity operating JugaadHub]",
  operatorType: "[e.g. a student project / sole proprietorship / registered company]",
  postalAddress: "[Postal address for legal notices]",
  supportEmail: "[support@your-domain]",
  privacyEmail: "[privacy@your-domain]",

  grievanceOfficer: {
    name: "[Grievance Officer name]",
    designation: "[Designation]",
    email: "[grievance@your-domain]",
    responseTime: "[e.g. acknowledge within 24 hours, resolve within 15 days]",
  },

  eligibility: {
    allowedDomain: "std.ggsipu.ac.in",
    institution: "Guru Gobind Singh Indraprastha University (GGSIPU) — USICT",
    minimumAge: "[18 — confirm; see docs/LEGAL_REVIEW_REQUIRED.md on users under 18]",
  },

  dataRegion: "[Supabase project region — confirm in the Supabase dashboard]",
  liabilityCap: "[liability cap — to be confirmed in legal review]",

  governingLaw: "the laws of India",
  jurisdiction: "[courts at New Delhi, India — confirm]",

  platformFee: 9,

  retention: {
    account: "[e.g. for as long as your account is active]",
    transactions: "[e.g. 8 years after the transaction, to meet tax/accounting rules — confirm]",
    messages: "[e.g. until you delete your account, plus up to 90 days — confirm]",
    loginLog: "[e.g. 180 days — confirm]",
    proofPhotos: "[e.g. 180 days after the rental closes, or longer if disputed — confirm]",
  },

  refunds: {
    disputeWindow: "48 hours of the return photo",
    bankRefundTimeline: "[e.g. 5–7 business days after Razorpay processes a refund — confirm with Razorpay]",
  },
} as const;

export const LEGAL_PAGES = [
  { href: "/privacy-policy", label: "Privacy Policy" },
  { href: "/terms-and-conditions", label: "Terms & Conditions" },
  { href: "/refund-policy", label: "Refund & Cancellation" },
  { href: "/cookie-policy", label: "Cookie Policy" },
  { href: "/privacy-choices", label: "Your Data & Rights" },
] as const;

export const formatLegalDate = (iso: string) =>
  new Date(`${iso}T00:00:00+05:30`).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" });
