import { isAllowedEmail } from "@/lib/config";

/** Average stars and what is on record. Null stars: no visible reviews yet. */
export interface Rating {
  renterStars: number | null;
  renterReviews: number;
  ownerStars: number | null;
  ownerReviews: number;
  lateReturns: number;
  lostDisputes: number;
  unpaidFees: boolean;
}

/** How a user is shown to other students: one name + enrollment number, the same everywhere. */
export interface PublicIdentity {
  id: string;
  name: string;
  /** IPU enrollment number taken from the verified campus email (e.g. "00000000001"), or null if the email has none. */
  enrollment: string | null;
  /** True when the account signed up with an @std.ggsipu.ac.in address. */
  campus: boolean;
  rating?: Rating;
}

const titleCase = (s: string) =>
  s
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");

/**
 * "vaibhav.00000000001@std.ggsipu.ac.in" → { firstName: "Vaibhav", enrollment: "00000000001" }.
 * Also handles addresses without the dot ("bhavya00000000002@…").
 */
export function parseCampusEmail(email: string): { firstName: string; enrollment: string | null } {
  const local = (email.split("@")[0] || "").toLowerCase();
  const letters = local.match(/^[a-z]+/)?.[0] ?? "";
  const digits = local.match(/\d{6,}/)?.[0] ?? null;
  return { firstName: titleCase(letters), enrollment: digits };
}

/**
 * Builds the display identity from data only the server can read.
 * The enrollment number always comes from the verified email, so it can't be faked by editing a profile name.
 * The self-chosen name is used only when its first word matches the email's first name;
 * otherwise we fall back to the email's first name.
 */
export function buildIdentity(id: string, email: string, chosenName?: string | null): PublicIdentity {
  const campus = isAllowedEmail(email);
  const { firstName, enrollment } = parseCampusEmail(email);
  const cleaned = titleCase((chosenName || "").replace(/[^\p{L}\s]/gu, " "));
  const chosenFirst = cleaned.split(" ")[0]?.toLowerCase() ?? "";

  let name: string;
  if (!campus) name = cleaned || "Student";
  else if (cleaned && firstName && chosenFirst === firstName.toLowerCase()) name = cleaned;
  else name = firstName || cleaned || "Student";

  return { id, name: name.slice(0, 60), enrollment: campus ? enrollment : null, campus };
}

/** "Vaibhav Singla · 00000000001" — for one-line contexts such as chat titles. */
export const identityLabel = (p: Pick<PublicIdentity, "name" | "enrollment">) =>
  p.enrollment ? `${p.name} · ${p.enrollment}` : p.name;
