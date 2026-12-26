import type { Metadata } from "next";
import Link from "next/link";
import LegalPage, { type LegalSection } from "@/components/legal/LegalPage";
import { LEGAL } from "@/lib/legal";

export const metadata: Metadata = {
  title: "Privacy Policy · JugaadHub",
  description:
    "What personal data JugaadHub collects, why we use it, who we share it with, how long we keep it, and how you can exercise your rights under India's DPDP Act 2023.",
};

const link = "font-medium text-primary underline underline-offset-2 hover:no-underline";
const list = "list-disc space-y-1.5 pl-5";
const th = "border-b border-border px-3 py-2 text-left font-semibold text-foreground";
const td = "border-b border-border px-3 py-2 align-top";

const dataRows: { data: string; source: string; purpose: string }[] = [
  {
    data: "Campus email address, password (stored only in hashed form by our authentication provider) and display name",
    source: "You, when you sign up or log in (email + password with an 8-digit email code for new accounts, or Google sign-in)",
    purpose: "Creating and securing your account; checking that you are a student with a campus email",
  },
  {
    data: "Basic Google profile (name and email)",
    source: "Google, only if you choose “Sign in with Google”",
    purpose: "Logging you in",
  },
  {
    data: "Profile details: name, account role (user or admin), a “verified” flag and your in-app wallet balance",
    source: "Created with your account and updated as you use JugaadHub",
    purpose: "Running your account and wallet",
  },
  {
    data: "Sign-in log: email, IP address, browser/device description (user-agent) and time of login",
    source: "Recorded automatically each time you log in successfully",
    purpose: "Security monitoring and spotting suspicious logins",
  },
  {
    data: "Listings: title, category, daily rent, deposit, replacement value, maximum rental days, photo, your display name, account ID and email (your email is stored but not shown publicly)",
    source: "You, when you list an item",
    purpose: "Showing your item on the marketplace",
  },
  {
    data: "Rentals and offers: who rented what, the dates, prices, deposit, platform fee, late fees, payment method, status, the 4-digit handover code, condition notes and any problem you report",
    source: "Created when you make an offer or booking",
    purpose: "Carrying out the rental you asked for",
  },
  {
    data: "Handover and return photos (taken in the app with your camera and stamped with date and time)",
    source: "The owner at handover, the renter at return",
    purpose: "A record of the item’s condition for both sides",
  },
  {
    data: "Chat messages between users (full text as typed)",
    source: "You and the people you chat with",
    purpose: "Letting renters and owners talk to each other",
  },
  {
    data: "Messages you type to the Jugaad AI assistant",
    source: "You",
    purpose: "Generating a helpful reply (sent to Groq, Google Gemini or OpenRouter; not stored by JugaadHub)",
  },
  {
    data: "Handover meetings: the time and place suggested or agreed for a booking",
    source: "You or the other person in the rental",
    purpose: "Helping the two of you meet; only you two and admins can see it",
  },
  {
    data: "Reviews: stars, comment, who wrote it and for which rental",
    source: "You and the people you rent with, after a rental ends",
    purpose: "Showing how reliable someone is, and deciding who may rent costly items",
  },
  {
    data: "Track record: late returns, disputes decided against you and whether a late fee is unpaid",
    source: "Worked out from your rentals",
    purpose: "Shown to other logged-in students next to your rating, and used for the limit on costly items",
  },
  {
    data: "Payment records: Razorpay order ID, payment ID, amount and status",
    source: "Razorpay, when you pay or top up your wallet",
    purpose: "Confirming payments, keeping accounts and preventing fraud",
  },
  {
    data: "Wallet history, late fees owed, and withdrawal requests with the UPI ID you enter",
    source: "Created when money moves in your wallet, or when you ask for a withdrawal",
    purpose: "Keeping your balance correct and sending you your money",
  },
  {
    data: "Reports you make about a listing",
    source: "You",
    purpose: "Reviewing and removing bad listings",
  },
  {
    data: "Privacy requests (for example deletion or correction) and any details you add",
    source: "You, via the Your Data & Rights page",
    purpose: "Handling your request",
  },
];

const providers: { name: string; role: string }[] = [
  { name: "Supabase", role: "Database, login/authentication and file storage (including listing, handover and return photos)" },
  { name: "Vercel", role: "Hosting the website; keeps standard server logs" },
  { name: "Cloudinary", role: "Hosting photos of older listings" },
  { name: "Razorpay", role: "Processing card, UPI and other payments" },
  { name: "Groq", role: "AI for the Jugaad AI assistant" },
  { name: "OpenRouter", role: "Backup AI for the Jugaad AI assistant; it passes your message to one of several AI companies" },
  { name: "Google", role: "Backup Gemini AI for the Jugaad AI assistant, and Google sign-in if you choose it" },
  { name: "Telegram", role: "Delivering login-alert messages to the JugaadHub operator" },
  { name: "Unsplash", role: "Sample product images on the homepage when there are few listings; your browser loads these directly from Unsplash" },
];

const retentionRows: { what: string; period: string }[] = [
  { what: "Account and profile", period: LEGAL.retention.account },
  { what: "Rentals, offers and payment records", period: LEGAL.retention.transactions },
  { what: "Chat messages", period: LEGAL.retention.messages },
  { what: "Sign-in log", period: LEGAL.retention.loginLog },
  { what: "Handover and return photos", period: LEGAL.retention.proofPhotos },
];

const sections: LegalSection[] = [
  {
    id: "who-we-are",
    title: "Who we are",
    body: (
      <>
        <p>
          {LEGAL.productName} ({LEGAL.website}) is a peer-to-peer rental marketplace for students of{" "}
          {LEGAL.eligibility.institution}. Students list things they own, and other students rent them.
        </p>
        <p>
          {LEGAL.productName} is operated by <strong>{LEGAL.operatorName}</strong> ({LEGAL.operatorType}),{" "}
          {LEGAL.postalAddress}. In this policy, “we”, “us” and “our” mean the operator. Under India’s Digital
          Personal Data Protection Act, 2023 (“DPDP Act”), we are the “Data Fiduciary” for the personal data
          described here.
        </p>
      </>
    ),
  },
  {
    id: "data-we-collect",
    title: "What data we collect and why",
    body: (
      <>
        <p>
          We only collect what we need to run the marketplace. Here is everything we collect, where it comes from
          and what we use it for.
        </p>
        <div className="overflow-x-auto rounded-lg focus-visible:ring-2 focus-visible:ring-ring" tabIndex={0} role="region" aria-label="Table (scroll sideways on small screens)">
          <table className="w-full border-collapse rounded-lg border border-border text-sm">
            <caption className="sr-only">Personal data JugaadHub collects, its source and purpose</caption>
            <thead className="bg-muted">
              <tr>
                <th scope="col" className={th}>Data</th>
                <th scope="col" className={th}>Where it comes from</th>
                <th scope="col" className={th}>Why we use it</th>
              </tr>
            </thead>
            <tbody>
              {dataRows.map((r) => (
                <tr key={r.data}>
                  <td className={td}>{r.data}</td>
                  <td className={td}>{r.source}</td>
                  <td className={td}>{r.purpose}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p>
          We <strong>do not</strong> ask for your phone number (our database has a phone field, but the app never
          collects it). We do not collect your card or UPI details — you enter those on Razorpay’s checkout, not on{" "}
          {LEGAL.productName}.
        </p>
        <p>
          <strong>Identity verification demo:</strong> the app contains a demonstration “DigiLocker / KYC” screen. It is
          switched off on the live site. Where it is shown, any Aadhaar number typed into it is not stored or sent
          anywhere — only a “verified” flag is set on your profile.
        </p>
      </>
    ),
  },
  {
    id: "lawful-basis",
    title: "Our legal basis for using your data",
    body: (
      <>
        <p>
          <strong>Consent.</strong> When you create an account, you agree to this Privacy Policy and our{" "}
          <Link href="/terms-and-conditions" className={link}>Terms &amp; Conditions</Link>. We rely on that consent to
          process your data for the purposes listed above — mainly to provide the rental service you signed up for.
        </p>
        <p>
          <strong>Certain legitimate uses.</strong> The DPDP Act also allows some processing without fresh consent in
          limited situations — for example, where you have voluntarily given us data for a specific purpose (such as
          details you include in a privacy request), or where the law requires us to keep or share information (such
          as responding to a lawful order from a court or government authority). We will only rely on these where
          they genuinely apply.
        </p>
        <p>
          You can withdraw your consent at any time (see <a href="#your-rights" className={link}>Your rights</a>).
          Withdrawing consent does not affect what we did before, and because an account cannot work without the core
          data above, it will usually mean closing your account. We may still keep some records where the law
          requires it.
        </p>
        <p className="text-sm text-muted-foreground">
          Note: the DPDP Act, 2023 and the Digital Personal Data Protection Rules, 2025 are being brought into force in
          phases, so some of the obligations and rights described in this policy may not yet be legally in effect.
          We describe them here because we intend to follow them.
        </p>
      </>
    ),
  },
  {
    id: "account",
    title: "Your account and sign-in",
    body: (
      <>
        <ul className={list}>
          <li>
            Accounts are only available to people with an <strong>@{LEGAL.eligibility.allowedDomain}</strong> email
            address. This is checked by our database for both email/password and Google sign-in.
          </li>
          <li>
            New email/password accounts are confirmed with an 8-digit code sent to your campus email. Your password is
            stored by our authentication provider (Supabase) only in hashed form — we cannot see it.
          </li>
          <li>Your display name is taken from your email address or your Google profile.</li>
          <li>
            Your login session is kept in your browser’s local storage so you stay signed in. See our{" "}
            <Link href="/cookie-policy" className={link}>Cookie Policy</Link>.
          </li>
        </ul>
      </>
    ),
  },
  {
    id: "marketplace",
    title: "Listings, rentals, photos and chat",
    body: (
      <>
        <ul className={list}>
          <li>
            <strong>Listings are public.</strong> Anyone who visits {LEGAL.productName} can see your listing, its photo
            and your display name. Your email is stored with the listing but is not shown publicly.
          </li>
          <li>
            <strong>Listing photos</strong> are hosted on Supabase (older ones on Cloudinary) at a public web address.
          </li>
          <li>
            <strong>Handover and return photos</strong> are taken in the app, stamped with the date and time, and kept
            in private Supabase storage. Only the owner, the renter and {LEGAL.productName} admins can open them, through
            links that stop working after 10 minutes.
          </li>
          <li>
            <strong>Rental records</strong> (prices, dates, status, the 4-digit handover code) are visible to the owner
            and renter involved.
          </li>
          <li>
            <strong>Chat messages</strong> are stored in full as you type them. The chat screen hides things that look
            like phone numbers or UPI IDs from view, but the original text is still stored. Please don’t share personal
            details you don’t need to.
          </li>
          <li>Your name is visible to people you chat with or rent to/from.</li>
        </ul>
      </>
    ),
  },
  {
    id: "payments",
    title: "Payments",
    body: (
      <>
        <p>
          Payments and wallet top-ups are processed by <strong>Razorpay</strong>. You enter your card, UPI or bank
          details on Razorpay’s checkout — they never pass through or get stored on {LEGAL.productName}. We receive and
          store only the Razorpay order ID, payment ID, amount and status, so we can confirm the payment, keep accounts
          and prevent fraud.
        </p>
        <p>
          Payments are verified on our server with Razorpay before a booking or wallet credit is recorded. Razorpay
          handles your payment details under its own privacy policy. For how money moves on the platform, see our{" "}
          <Link href="/refund-policy" className={link}>Refund &amp; Cancellation Policy</Link>.
        </p>
      </>
    ),
  },
  {
    id: "ai-assistant",
    title: "Jugaad AI assistant",
    body: (
      <>
        <p>
          When you type to the <strong>Jugaad AI</strong> assistant, your message may be sent to Groq, or to Google
          (Gemini) or OpenRouter as backups, to generate a reply. Simple item searches are answered without them.{" "}
          {LEGAL.productName} does not store these assistant conversations, but these companies process them under their own
          terms. <strong>Please don’t type sensitive personal information</strong> (for example ID
          numbers, passwords or health details) into the assistant.
        </p>
      </>
    ),
  },
  {
    id: "security-log",
    title: "Login security log and alerts",
    body: (
      <>
        <p>
          Each time someone logs in successfully, we record the email, IP address, browser/device description
          (user-agent) and time. We use this to spot suspicious activity and protect accounts.
        </p>
        <p>
          Where this feature is set up, the same details are also sent as a “login alert” message to the operator’s
          private Telegram account using Telegram’s Bot API. This means Telegram processes that information as well.
        </p>
      </>
    ),
  },
  {
    id: "sharing",
    title: "Who we share data with",
    body: (
      <>
        <p>
          We do <strong>not</strong> sell your personal data, and we don’t share it with advertisers. We use the
          following service providers to run {LEGAL.productName}. They only receive what they need for their task:
        </p>
        <div className="overflow-x-auto rounded-lg focus-visible:ring-2 focus-visible:ring-ring" tabIndex={0} role="region" aria-label="Table (scroll sideways on small screens)">
          <table className="w-full border-collapse rounded-lg border border-border text-sm">
            <caption className="sr-only">Service providers used by JugaadHub and what they do</caption>
            <thead className="bg-muted">
              <tr>
                <th scope="col" className={th}>Provider</th>
                <th scope="col" className={th}>What they do for us</th>
              </tr>
            </thead>
            <tbody>
              {providers.map((p) => (
                <tr key={p.name}>
                  <td className={`${td} font-medium text-foreground`}>{p.name}</td>
                  <td className={td}>{p.role}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p>We may also share information:</p>
        <ul className={list}>
          <li>with <strong>other students</strong>, as described in “Listings, rentals, photos and chat” above;</li>
          <li>
            with <strong>government authorities, courts or law enforcement</strong> where the law requires us to; and
          </li>
          <li>to protect the safety of users or investigate fraud or misuse of the platform.</li>
        </ul>
      </>
    ),
  },
  {
    id: "transfers",
    title: "Data stored outside India",
    body: (
      <p>
        Some of our service providers may store or process data on servers outside India. Our main database provider
        (Supabase) hosts our data in: <strong>{LEGAL.dataRegion}</strong>. Other providers listed above
        may use servers in different countries. The DPDP Act allows transfers outside India except to countries the
        Government of India specifically restricts; we will follow any such restriction.
      </p>
    ),
  },
  {
    id: "retention",
    title: "How long we keep data",
    body: (
      <>
        <p>We keep data only as long as we need it for the purposes above or as the law requires:</p>
        <div className="overflow-x-auto rounded-lg focus-visible:ring-2 focus-visible:ring-ring" tabIndex={0} role="region" aria-label="Table (scroll sideways on small screens)">
          <table className="w-full border-collapse rounded-lg border border-border text-sm">
            <caption className="sr-only">How long JugaadHub keeps each type of data</caption>
            <thead className="bg-muted">
              <tr>
                <th scope="col" className={th}>Data</th>
                <th scope="col" className={th}>How long we keep it</th>
              </tr>
            </thead>
            <tbody>
              {retentionRows.map((r) => (
                <tr key={r.what}>
                  <td className={`${td} font-medium text-foreground`}>{r.what}</td>
                  <td className={td}>{r.period}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p>
          When the period ends, we delete the data or make it anonymous. If there is an open dispute or a legal
          requirement, we may keep the relevant records longer until it is resolved.
        </p>
      </>
    ),
  },
  {
    id: "security",
    title: "How we protect your data",
    body: (
      <>
        <p>We take reasonable steps to protect your data, including:</p>
        <ul className={list}>
          <li>
            <strong>Database access rules</strong> (row-level security) so that users can only read and change the
            records they are allowed to;
          </li>
          <li>passwords stored only in hashed form by our authentication provider;</li>
          <li>
            <strong>payments verified on our server</strong> with Razorpay before any booking or wallet credit is
            recorded;
          </li>
          <li>all traffic to the website encrypted using HTTPS; and</li>
          <li>a sign-in log to help detect suspicious logins.</li>
        </ul>
        <p>
          No system is perfectly secure. If a personal data breach happens, we will inform affected users and the
          relevant authorities as required by law.
        </p>
      </>
    ),
  },
  {
    id: "your-rights",
    title: "Your rights and how to use them",
    body: (
      <>
        <p>Subject to the DPDP Act and its Rules as they come into force, you have the right to:</p>
        <ul className={list}>
          <li><strong>Access</strong> — get a summary of the personal data we hold about you and how we use it;</li>
          <li><strong>Correction</strong> — ask us to correct, complete or update inaccurate data;</li>
          <li><strong>Erasure</strong> — ask us to delete your data, unless we must keep it by law;</li>
          <li>
            <strong>Withdraw consent</strong> — at any time (this usually means closing your account, as explained
            above);
          </li>
          <li>
            <strong>Nominate</strong> someone to exercise your rights if you die or become unable to do so;
          </li>
          <li><strong>Grievance redressal</strong> — complain to our Grievance Officer (see below); and</li>
          <li>
            <strong>Complain to the Data Protection Board of India</strong> if you are not satisfied, after first using
            our grievance process.
          </li>
        </ul>
        <p>
          <strong>How to use them:</strong> go to{" "}
          <Link href="/privacy-choices" className={link}>Your Data &amp; Rights</Link>. There you can instantly download
          a copy of your data (as a JSON file), and submit a deletion, correction or other privacy request. Requests are
          handled by our Grievance Officer. You can also email{" "}
          <span className="font-medium text-foreground">{LEGAL.privacyEmail}</span>. We may need to confirm your
          identity before acting on a request.
        </p>
        <p>
          You can also delete your own listings at any time (except while an item is being rented).
        </p>
      </>
    ),
  },
  {
    id: "children",
    title: "Age requirement",
    body: (
      <p>
        {LEGAL.productName} is meant for college students. You must be at least{" "}
        <strong>{LEGAL.eligibility.minimumAge}</strong> years old to use it. We do not knowingly collect data from
        anyone below this age without verifiable consent from a parent or guardian, as the DPDP Act requires for
        children (under 18). If you believe someone under the required age has an account, please contact us and we
        will look into it.
      </p>
    ),
  },
  {
    id: "changes",
    title: "Changes to this policy",
    body: (
      <p>
        We may update this policy when the platform or the law changes. We will change the “Last updated” date at the
        top, and for important changes we will make reasonable efforts to tell you in the app or by email before they
        take effect. If a change needs your fresh consent, we will ask for it.
      </p>
    ),
  },
  {
    id: "contact",
    title: "Contact and Grievance Officer",
    body: (
      <>
        <p>For any question or complaint about your personal data, contact our Grievance Officer:</p>
        <div className="surface-muted rounded-lg p-4 text-sm">
          <p><strong>{LEGAL.grievanceOfficer.name}</strong>, {LEGAL.grievanceOfficer.designation}</p>
          <p>Email: {LEGAL.grievanceOfficer.email}</p>
          <p>Post: {LEGAL.operatorName}, {LEGAL.postalAddress}</p>
          <p>Response time: {LEGAL.grievanceOfficer.responseTime}</p>
        </div>
        <p>
          Privacy questions: {LEGAL.privacyEmail} · General support: {LEGAL.supportEmail}
        </p>
      </>
    ),
  },
];

export default function PrivacyPolicyPage() {
  return (
    <LegalPage
      title="Privacy Policy"
      currentHref="/privacy-policy"
      summary={
        <p>
          In short: we collect what we need to run a campus rental marketplace — your campus email, listings, rentals,
          chats, proof photos and payment references. We don’t sell your data, we don’t use ads or tracking, and you can
          download your data or ask us to delete it from{" "}
          <Link href="/privacy-choices" className={link}>Your Data &amp; Rights</Link>.
        </p>
      }
      sections={sections}
    />
  );
}
