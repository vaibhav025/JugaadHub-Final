import type { Metadata } from "next";
import Link from "next/link";
import LegalPage, { type LegalSection } from "@/components/legal/LegalPage";
import { LEGAL } from "@/lib/legal";

export const metadata: Metadata = {
  title: "Terms & Conditions · JugaadHub",
  description:
    "The rules for using JugaadHub, the campus rental marketplace: who can join, how listings, rentals, payments and disputes work, and what JugaadHub is and isn't responsible for.",
};

const link = "font-medium text-primary underline underline-offset-2 hover:no-underline";
const list = "list-disc space-y-1.5 pl-5";

const sections: LegalSection[] = [
  {
    id: "about",
    title: "About these terms",
    body: (
      <>
        <p>
          These Terms &amp; Conditions (“Terms”) are an agreement between you and <strong>{LEGAL.operatorName}</strong>{" "}
          ({LEGAL.operatorType}), {LEGAL.postalAddress} (“we”, “us”), the operator of {LEGAL.productName} at{" "}
          {LEGAL.website}.
        </p>
        <p>
          By creating an account or using {LEGAL.productName}, you agree to these Terms, our{" "}
          <Link href="/privacy-policy" className={link}>Privacy Policy</Link>, our{" "}
          <Link href="/refund-policy" className={link}>Refund &amp; Cancellation Policy</Link> and our{" "}
          <Link href="/cookie-policy" className={link}>Cookie Policy</Link>. If you don’t agree, please don’t use the
          platform.
        </p>
      </>
    ),
  },
  {
    id: "eligibility",
    title: "Who can use JugaadHub",
    body: (
      <>
        <ul className={list}>
          <li>
            You must be a student of {LEGAL.eligibility.institution} with a valid{" "}
            <strong>@{LEGAL.eligibility.allowedDomain}</strong> email address. Accounts can only be created with this
            email domain, either with email + password (confirmed by a code sent to your email) or Google sign-in.
          </li>
          <li>
            You must be at least <strong>{LEGAL.eligibility.minimumAge}</strong> years old and able to enter into a
            binding agreement under Indian law.
          </li>
          <li>You may only have one account, and it must be in your own name.</li>
        </ul>
        <p className="text-sm text-muted-foreground">
          Using a campus email does not mean {LEGAL.productName} is run or endorsed by the university.
        </p>
      </>
    ),
  },
  {
    id: "account",
    title: "Your account",
    body: (
      <ul className={list}>
        <li>Keep your password and login secure. Don’t share your account or let others use it.</li>
        <li>You are responsible for everything done through your account.</li>
        <li>
          Tell us straight away at {LEGAL.supportEmail} if you think someone else has accessed your account.
        </li>
        <li>Keep the information in your account accurate.</li>
      </ul>
    ),
  },
  {
    id: "acceptable-use",
    title: "Acceptable and prohibited use",
    body: (
      <>
        <p>Use {LEGAL.productName} honestly and respectfully. You must <strong>not</strong>:</p>
        <ul className={list}>
          <li>break any law, or help anyone else break one;</li>
          <li>
            arrange or complete payment <strong>outside the platform</strong> for a rental found on{" "}
            {LEGAL.productName} (for example, asking for UPI or cash to avoid the platform fee or deposit) — this also
            removes the protections described in these Terms;
          </li>
          <li>
            share other people’s personal data (phone numbers, addresses, ID documents, photos of people) without their
            permission;
          </li>
          <li>harass, threaten, abuse, impersonate or discriminate against anyone;</li>
          <li>post content that is false, misleading, obscene, hateful, defamatory or infringes someone’s rights;</li>
          <li>post spam, scams, chain messages or advertising unrelated to rentals;</li>
          <li>
            try to hack, overload, scrape or get around the security or access controls of {LEGAL.productName}, or use
            bots to access it; or
          </li>
          <li>create fake listings, fake bookings or multiple accounts.</li>
        </ul>
      </>
    ),
  },
  {
    id: "prohibited-items",
    title: "Items you can’t list",
    body: (
      <>
        <p>To keep campus safe, you may not list or rent:</p>
        <ul className={list}>
          <li>weapons, ammunition, explosives, fireworks or anything that could be used as a weapon;</li>
          <li>alcohol, tobacco, vapes, drugs, or drug paraphernalia;</li>
          <li>medicines, prescription items or medical devices that need a prescription;</li>
          <li>hazardous materials, chemicals, gas cylinders or flammable substances;</li>
          <li>stolen, counterfeit or pirated goods, or items you don’t own or have no right to rent out;</li>
          <li>university property (for example lab equipment or library books belonging to the institution);</li>
          <li>
            completed assignments, exam answers, proxy-attendance services or anything that breaks academic integrity
            rules;
          </li>
          <li>ID cards, SIM cards, bank cards, accounts or login credentials;</li>
          <li>live animals;</li>
          <li>adult or sexually explicit material; or</li>
          <li>anything else that is illegal to sell or rent in India.</li>
        </ul>
        <p>We may remove any listing that breaks these rules, including when we receive a valid notice about it.</p>
      </>
    ),
  },
  {
    id: "listings",
    title: "Listing guidelines",
    body: (
      <ul className={list}>
        <li>Only list items you own (or have permission to rent out) and that are in working condition.</li>
        <li>
          Describe the item honestly — correct category, daily rent, security deposit and maximum rental days.
        </li>
        <li>Use a real photo of the actual item. Don’t include people’s faces or personal details in photos.</li>
        <li>Your listing, its photo and your display name will be visible to everyone who visits the site.</li>
        <li>You can delete your listing at any time, except while it is being rented.</li>
      </ul>
    ),
  },
  {
    id: "rentals",
    title: "How rentals work and your responsibilities",
    body: (
      <>
        <p>
          A rental is an agreement between the <strong>owner</strong> and the <strong>renter</strong>. The steps are:
        </p>
        <ol className="list-decimal space-y-1.5 pl-5">
          <li>
            <strong>Booking:</strong> the renter pays the rent, a refundable security deposit and the ₹
            {LEGAL.platformFee} platform fee. {LEGAL.productName} holds the money. Either side can cancel until the
            handover, and the renter then gets everything back. A booking has a first and a last day: from the 28th to
            the 29th is one paid day, and the item is due back by the end of the 29th. If the item isn’t handed over by
            the last day, the booking is cancelled and the renter gets everything back.
          </li>
          <li>
            <strong>Handover:</strong> the renter shows a 4-digit code (OTP) from the app. The owner checks it in the
            app and takes a handover photo of the item. The rent then goes to the owner’s wallet.
          </li>
          <li>
            <strong>Return:</strong> the renter returns the item on time and takes a return photo in the app. The owner
            then confirms the return in the app. If the owner does nothing for 48 hours after the return photo, the return
            is confirmed automatically.
          </li>
        </ol>
        <p><strong>Owners must:</strong></p>
        <ul className={list}>
          <li>hand over the item as described, clean and working, at the agreed time;</li>
          <li>only verify the handover code in person, when actually handing over the item;</li>
          <li>take an honest handover photo showing the item’s condition; and</li>
          <li>confirm the return promptly once the item is returned in acceptable condition.</li>
        </ul>
        <p><strong>Renters must:</strong></p>
        <ul className={list}>
          <li>never share the handover code until they actually receive the item;</li>
          <li>use the item carefully and only for its normal purpose;</li>
          <li>not lend, sell or sub-rent the item to anyone else;</li>
          <li>return it on time, in the same condition (apart from normal wear), and take an honest return photo; and</li>
          <li>tell the owner straight away if the item is damaged, lost or stolen.</li>
        </ul>
        <p>
          <strong>Deposit:</strong> the security deposit is held by the platform during the rental. When the owner
          confirms the return, the deposit, minus any late fee, is credited to the renter’s {LEGAL.productName} wallet. If the owner
          believes the item was damaged or not returned, they can raise a dispute (see{" "}
          <a href="#disputes" className={link}>Disputes</a>). Items worth ₹5,000 or more need a deposit of at least 20% of
          their value.
        </p>
        <p>
          <strong>Reviews and limits:</strong> after a rental ends, both people can review each other for 7 days. Reviews
          appear once both are written, or after the 7 days. Write only what is true and fair; we hide abusive reviews.
          For items worth ₹5,000 or more, a renter with at least 3 reviews and an average below 3.5 stars pays double the
          deposit. A renter with at least 3 reviews and an average below 2.5, or with 2 disputes decided against them,
          can’t rent these items. You can ask an admin to review this from the Wallet page.
        </p>
        <p>
          <strong>Late returns:</strong> after 3 hours’ grace, the renter owes one day’s rent for each late day that has
          started, up to 7 days. It is taken from the deposit, then the wallet; anything left must be paid before renting or
          withdrawing again. After 3 days the owner can report the item as not returned.
        </p>
      </>
    ),
  },
  {
    id: "negotiation",
    title: "Making and accepting offers",
    body: (
      <ul className={list}>
        <li>
          A renter can offer a lower daily price — between 60% and 100% of the listed price. The owner can accept,
          counter or reject it.
        </li>
        <li>
          No money moves during negotiation. An accepted offer becomes a booking only when the renter pays for it, within 24 hours.
        </li>
        <li>Rejected or expired offers cost nothing.</li>
        <li>Only make offers you actually intend to pay for if accepted.</li>
      </ul>
    ),
  },
  {
    id: "payments",
    title: "Payments, fees and wallet",
    body: (
      <>
        <ul className={list}>
          <li>
            Each booking includes a <strong>₹{LEGAL.platformFee} platform fee</strong>, shown before you pay.
          </li>
          <li>
            You can pay from your {LEGAL.productName} wallet or through <strong>Razorpay</strong> (card, UPI, etc.).
            Payments are verified with Razorpay on our server before a booking is confirmed.
          </li>
          <li>The rent is credited to the owner’s {LEGAL.productName} wallet at the handover.</li>
          <li>
            Your <strong>wallet balance</strong> can be used to pay for bookings on {LEGAL.productName}. Once online
            payments are live, you can also withdraw ₹50 or more to your UPI ID. Our team sends withdrawals by hand, so they
            are not instant.
          </li>
        </ul>
        <p>
          Refunds, cancellations and what happens if a payment fails are explained in our{" "}
          <Link href="/refund-policy" className={link}>Refund &amp; Cancellation Policy</Link>.
        </p>
      </>
    ),
  },
  {
    id: "disputes",
    title: "Disputes between users",
    body: (
      <>
        <p>
          If something goes wrong with a rental — for example the item is damaged, missing, not as described, or not
          handed over — first try to sort it out politely with the other person through the in-app chat.
        </p>
        <p>If you can’t agree:</p>
        <ul className={list}>
          <li>
            an owner can use “Report a problem” on the Wallet page, instead of confirming the return, within <strong>{LEGAL.refunds.disputeWindow}</strong>;
          </li>
          <li>a renter can report a problem there if the owner used the handover code but didn’t give them the item. For anything else, contact support ({LEGAL.supportEmail}) or our Grievance Officer ({LEGAL.grievanceOfficer.email});</li>
          <li>
            include the rental details and any evidence — the handover and return photos recorded in the app are the
            main evidence of the item’s condition.
          </li>
        </ul>
        <p>
          An admin who isn’t part of the rental reviews both sides and decides how the deposit is split. We can’t promise a particular outcome, and our review does
          not stop you from using any legal remedy available to you. More details are in our{" "}
          <Link href="/refund-policy" className={link}>Refund &amp; Cancellation Policy</Link>.
        </p>
      </>
    ),
  },
  {
    id: "platform-role",
    title: "What JugaadHub does and doesn’t do",
    body: (
      <>
        <p><strong>We do:</strong></p>
        <ul className={list}>
          <li>provide the website where students list, find, negotiate and book items;</li>
          <li>check that accounts use a campus email address;</li>
          <li>collect payments through Razorpay and credit the rent to the owner’s wallet at the handover;</li>
          <li>hold the security deposit during the rental and release it to the renter’s wallet on return confirmation;</li>
          <li>provide the handover code and record the handover and return photos; and</li>
          <li>provide a support and grievance contact for problems.</li>
        </ul>
        <p><strong>We don’t:</strong></p>
        <ul className={list}>
          <li>own, inspect, store, deliver or insure any of the items listed;</li>
          <li>guarantee that an item is safe, works, or matches its description — the owner is responsible for that;</li>
          <li>guarantee how other users will behave; or</li>
          <li>become a party to the rental agreement between the owner and renter.</li>
        </ul>
        <p>
          To the extent the law allows, we are not liable for loss or damage caused by items or by other users’ actions,
          and our total liability to you for any claim related to the platform is limited to{" "}
          <strong>{LEGAL.liabilityCap}</strong>. Nothing in these Terms limits any right you have that cannot be excluded under
          Indian law, including consumer protection law.
        </p>
      </>
    ),
  },
  {
    id: "suspension",
    title: "Suspension and termination",
    body: (
      <>
        <p>
          We may remove content, or suspend or close an account, if we reasonably believe someone has broken these
          Terms or the law, or to protect other users. Where appropriate we will tell you why and give you a chance to
          respond.
        </p>
        <p>
          You can stop using {LEGAL.productName} at any time and ask us to delete your account from{" "}
          <Link href="/privacy-choices" className={link}>Your Data &amp; Rights</Link>. Any active rental must be
          completed or resolved first, and we may keep some records as described in our{" "}
          <Link href="/privacy-policy" className={link}>Privacy Policy</Link>.
        </p>
      </>
    ),
  },
  {
    id: "ip",
    title: "Your content and our content",
    body: (
      <>
        <p>
          <strong>You keep the rights to the photos and text you post.</strong> By posting them, you give us a
          non-exclusive, royalty-free licence to store, display and resize them on {LEGAL.productName} for as long as
          they are on the platform (and in our records as described in the Privacy Policy), only to run the service.
        </p>
        <p>Only post content you own or have permission to use.</p>
        <p>
          The {LEGAL.productName} name, logo, design and software belong to the operator. Please don’t copy them
          without permission.
        </p>
      </>
    ),
  },
  {
    id: "ai",
    title: "Jugaad AI assistant",
    body: (
      <p>
        The Jugaad AI assistant uses outside AI services (Groq, Google Gemini or OpenRouter) to generate replies. AI answers <strong>can be wrong</strong>,
        incomplete or out of date. Always check prices, availability and details on the actual listing before you
        book. Don’t enter sensitive personal information into the assistant.
      </p>
    ),
  },
  {
    id: "changes",
    title: "Changes to these terms",
    body: (
      <p>
        We may update these Terms as the platform changes. We will update the “Last updated” date and, for important
        changes, make reasonable efforts to tell you in the app or by email. If you keep using {LEGAL.productName}{" "}
        after the changes take effect, the new Terms will apply.
      </p>
    ),
  },
  {
    id: "law",
    title: "Governing law and jurisdiction",
    body: (
      <p>
        These Terms are governed by {LEGAL.governingLaw}. Any dispute will be subject to the jurisdiction of the{" "}
        {LEGAL.jurisdiction}. Before going to court, please contact our Grievance Officer so we can try to resolve the
        issue.
      </p>
    ),
  },
  {
    id: "contact",
    title: "Contact",
    body: (
      <>
        <p>Questions about these Terms: {LEGAL.supportEmail}</p>
        <p>
          Complaints, including about content on the platform:{" "}
          <Link href="/privacy-policy#contact" className={link}>Grievance Officer</Link> —{" "}
          {LEGAL.grievanceOfficer.name}, {LEGAL.grievanceOfficer.email} ({LEGAL.grievanceOfficer.responseTime}).
        </p>
        <p>Post: {LEGAL.operatorName}, {LEGAL.postalAddress}</p>
      </>
    ),
  },
];

export default function TermsPage() {
  return (
    <LegalPage
      title="Terms & Conditions"
      currentHref="/terms-and-conditions"
      summary={
        <p>
          In short: {LEGAL.productName} is for students with a campus email. Be honest in your listings, look after what
          you rent, pay through the platform, and use the handover code and photos so both sides are protected. We run
          the platform and hold deposits, but the rental itself is between you and the other student.
        </p>
      }
      sections={sections}
    />
  );
}
