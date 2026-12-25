// Hides phone numbers, payment IDs and similar details in chat, so deals stay on JugaadHub.
const GAP = "[\\s\\-\\.\\u200B_~,]*";
const RULES: RegExp[] = [
  /eyJ[\w\-]+[\s\u200B]*\.[\s\u200B]*[\w\-]+[\s\u200B]*\.[\s\u200B]*[\w\-]+/g, // login tokens
  new RegExp(`(?:\\d${GAP}){14,15}\\d`, "g"), // cards
  new RegExp(`(?:\\d${GAP}){11}\\d`, "g"), // Aadhaar
  new RegExp(`(?:\\+?91${GAP})?[6-9](?:${GAP}\\d){9}`, "g"), // phones
  /0x[\s\u200B]*([a-fA-F0-9][\s\u200B]*){40}/gi,
  /(?:1|3)(?:[1-9A-HJ-NP-Za-km-z][\s\u200B]*){25,34}|bc1(?:[a-zA-HJ-NP-Z0-9][\s\u200B]*){39,59}/g,
  /\b[A-Z]{5}[ \-.]?[0-9]{4}[ \-.]?[A-Z]\b/gi, // PAN
  /\b[A-Z]{4}[ \-.]?0[A-Z0-9]{6}\b/gi, // IFSC
  /\b(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)[\s\u200B]*\.[\s\u200B]*){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)\b/g, // IP addresses
  /[A-Za-z0-9.\-_]{2,}[\s\u200B]*(@|\[at\]|\(at\))[\s\u200B]*[A-Za-z0-9]{2,20}/gi, // UPI IDs and emails
  /[A-Za-z0-9.\-_]{2,}[\s\u200B]+(at)[\s\u200B]+(paytm|ybl|ibl|axl|upi|ok[a-z]+|icici|sbi|hdfc|axis|kotak|yes|indus|fed|idfc|amazon|slice|post|navi|jio|airtel|freecharge|mobi|bhim|jupiter)[a-zA-Z]*/gi,
];
const PAY_LINK = /https?:\/\/[^\s/]+\/chat\?pay=([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})/gi;
const MASK = "\u0000";

export type Segment = { type: "text"; text: string } | { type: "hidden" } | { type: "pay"; rentalId: string };

function maskPlain(raw: string): Segment[] {
  const masked = RULES.reduce((t, re) => t.replace(re, MASK), raw.replaceAll(MASK, ""));
  const out: Segment[] = [];
  masked.split(MASK).forEach((part, i) => {
    if (i > 0) out.push({ type: "hidden" });
    if (part) out.push({ type: "text", text: part });
  });
  return out;
}

/** Splits a message into plain text, hidden parts and pay links. Pay links are taken out first, because their ids can look like bank codes. */
export function maskMessage(raw: string): Segment[] {
  const out: Segment[] = [];
  let last = 0;
  for (const m of raw.matchAll(PAY_LINK)) {
    out.push(...maskPlain(raw.slice(last, m.index)), { type: "pay", rentalId: m[1].toLowerCase() });
    last = m.index + m[0].length;
  }
  return [...out, ...maskPlain(raw.slice(last))];
}
