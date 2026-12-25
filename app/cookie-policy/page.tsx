import type { Metadata } from "next";
import Link from "next/link";
import LegalPage, { type LegalSection } from "@/components/legal/LegalPage";
import { LEGAL } from "@/lib/legal";

export const metadata: Metadata = {
  title: "Cookie Policy · JugaadHub",
  description:
    "JugaadHub sets no cookies of its own and uses no analytics, advertising or tracking. See exactly what is stored in your browser, why, and how to clear it.",
};

const link = "font-medium text-primary underline underline-offset-2 hover:no-underline";
const list = "list-disc space-y-1.5 pl-5";
const th = "border-b border-border px-3 py-2 text-left font-semibold text-foreground";
const td = "border-b border-border px-3 py-2 align-top";

const storageRows: { name: string; where: string; purpose: string; type: string; duration: string }[] = [
  {
    name: "sb-<project>-auth-token",
    where: "localStorage",
    purpose: "Keeps you signed in (your Supabase login session).",
    type: "Essential",
    duration: "Until you sign out or clear your browser storage",
  },
  {
    name: "jh-theme",
    where: "localStorage",
    purpose: "Remembers whether you chose light or dark mode. Only saved when you change the theme yourself.",
    type: "Functional",
    duration: "Until you clear your browser storage",
  },
  {
    name: "dismissed_pay_<rentalId>",
    where: "localStorage",
    purpose: "Remembers that you chose to decide later on an accepted offer, so the payment reminder doesn’t pop up on every visit.",
    type: "Functional",
    duration: "Until you clear your browser storage",
  },
];

const sections: LegalSection[] = [
  {
    id: "summary",
    title: "The short version",
    body: (
      <ul className={list}>
        <li>{LEGAL.productName} sets <strong>no cookies of its own</strong>.</li>
        <li>
          We use <strong>no analytics, advertising or tracking</strong> scripts — no Google Analytics, no Facebook
          pixel, nothing that follows you around the web.
        </li>
        <li>
          We store a few small items in your browser’s <strong>local storage</strong> and{" "}
          <strong>session storage</strong> so the site works. They are listed below.
        </li>
      </ul>
    ),
  },
  {
    id: "what-is-storage",
    title: "What cookies and browser storage are",
    body: (
      <p>
        Cookies are small files a website saves in your browser. Local storage and session storage are similar: they
        let a website save small pieces of information on your device. Local storage stays until it is cleared; session
        storage is deleted when you close the tab. The law treats these technologies in the same way as cookies, so we
        list them here.
      </p>
    ),
  },
  {
    id: "what-we-store",
    title: "What we store in your browser",
    body: (
      <>
        <div className="overflow-x-auto rounded-lg focus-visible:ring-2 focus-visible:ring-ring" tabIndex={0} role="region" aria-label="Table (scroll sideways on small screens)">
          <table className="w-full border-collapse rounded-lg border border-border text-sm">
            <caption className="sr-only">Items JugaadHub stores in your browser</caption>
            <thead className="bg-muted">
              <tr>
                <th scope="col" className={th}>Name</th>
                <th scope="col" className={th}>Stored in</th>
                <th scope="col" className={th}>Purpose</th>
                <th scope="col" className={th}>Type</th>
                <th scope="col" className={th}>How long</th>
              </tr>
            </thead>
            <tbody>
              {storageRows.map((r) => (
                <tr key={r.name}>
                  <td className={`${td} font-mono text-xs text-foreground`}>{r.name}</td>
                  <td className={td}>{r.where}</td>
                  <td className={td}>{r.purpose}</td>
                  <td className={td}>{r.type}</td>
                  <td className={td}>{r.duration}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <ul className={list}>
          <li>
            <strong>Essential</strong> means the site can’t work properly without it — here, staying logged in.
          </li>
          <li>
            <strong>Functional</strong> means it remembers a choice you made, to make the site nicer to use.
          </li>
        </ul>
        <p>None of these items are used for advertising, profiling or tracking you across other websites.</p>
      </>
    ),
  },
  {
    id: "third-party",
    title: "Third-party services",
    body: (
      <>
        <p>Other companies’ storage or cookies may be involved only when you choose to use their services:</p>
        <ul className={list}>
          <li>
            <strong>Razorpay</strong> — when you open a payment, Razorpay’s checkout runs on Razorpay’s own web
            addresses and may set its own cookies, for example for fraud prevention. These are covered by Razorpay’s
            privacy and cookie policies.
          </li>
          <li>
            <strong>Google sign-in</strong> — if you choose “Sign in with Google”, you sign in on Google’s pages, under
            Google’s own policies.
          </li>
        </ul>
        <p>
          Our homepage may also show sample product images that your browser loads directly from Unsplash when there are
          few listings. Like any website loading an image, Unsplash receives standard technical information such as
          your IP address.
        </p>
      </>
    ),
  },
  {
    id: "no-banner",
    title: "Why there is no cookie banner",
    body: (
      <>
        <p>
          We only use storage that is essential for the site to work or that remembers a choice you made yourself. We
          don’t use optional analytics, advertising or tracking. Because of this, we don’t show a cookie consent banner
          — there is nothing optional to ask you about.
        </p>
        <p>
          <strong>Our commitment:</strong> if we ever want to add optional analytics or tracking, we will first add a
          consent tool so you can choose, and update this policy, before switching it on.
        </p>
      </>
    ),
  },
  {
    id: "clearing",
    title: "How to clear stored data",
    body: (
      <>
        <ul className={list}>
          <li>
            <strong>Sign out</strong> to remove your login session (you can do this from the app or from{" "}
            <Link href="/privacy-choices" className={link}>Your Data &amp; Rights</Link>).
          </li>
          <li>
            <strong>Close the tab</strong> to clear session storage.
          </li>
          <li>
            <strong>Clear site data</strong> in your browser settings (often under “Privacy”, “Site settings” or
            “Cookies and site data”) to remove everything {LEGAL.productName} has stored. You will be signed out and
            your theme choice will reset.
          </li>
        </ul>
      </>
    ),
  },
  {
    id: "more",
    title: "More information and contact",
    body: (
      <p>
        For how we handle personal data generally, see our{" "}
        <Link href="/privacy-policy" className={link}>Privacy Policy</Link>. Questions? Email {LEGAL.privacyEmail} or
        contact our <Link href="/privacy-policy#contact" className={link}>Grievance Officer</Link>.
      </p>
    ),
  },
];

export default function CookiePolicyPage() {
  return (
    <LegalPage
      title="Cookie Policy"
      currentHref="/cookie-policy"
      summary={
        <p>
          {LEGAL.productName} doesn’t set its own cookies and doesn’t track you. We only keep a few small items in your
          browser so you stay logged in and your preferences are remembered.
        </p>
      }
      sections={sections}
    />
  );
}
