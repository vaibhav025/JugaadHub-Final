import type { Metadata } from "next";
import Link from "next/link";
import LegalPage, { type LegalSection } from "@/components/legal/LegalPage";
import { LEGAL } from "@/lib/legal";

export const metadata: Metadata = {
  title: "Refund & Cancellation Policy · JugaadHub",
  description:
    "How money moves on JugaadHub: what you pay, when the owner gets the rent, how the security deposit is returned to your wallet, failed payments, cancellations and disputes.",
};

const link = "font-medium text-primary underline underline-offset-2 hover:no-underline";
const list = "list-disc space-y-1.5 pl-5";
const th = "border-b border-border px-3 py-2 text-left font-semibold text-foreground";
const td = "border-b border-border px-3 py-2 align-top";

const scenarios: { situation: string; outcome: string }[] = [
  {
    situation: "Your offer is rejected or expires",
    outcome: "Nothing to refund — no money moves during negotiation.",
  },
  {
    situation: "A Razorpay payment fails or you cancel it at checkout",
    outcome: `No booking is made. If your bank still deducted money, Razorpay/your bank will reverse it: ${LEGAL.refunds.bankRefundTimeline}.`,
  },
  {
    situation: "Your Razorpay payment succeeds but the booking can’t be completed (for example, someone booked the item at the same moment)",
    outcome: `The full amount is automatically credited to your ${LEGAL.productName} wallet.`,
  },
  {
    situation: "The owner confirms the return, or 48 hours pass after your return photo",
    outcome: `Your security deposit, minus any late fee, is credited to your ${LEGAL.productName} wallet.`,
  },
  {
    situation: "You want to cancel a booking you’ve already paid for",
    outcome: `Cancel on the Wallet page any time before the handover. You get everything back, including the ₹${LEGAL.platformFee} platform fee.`,
  },
  {
    situation: "You return the item late",
    outcome: "After 3 hours’ grace, one day’s rent for every late day that has started, up to 7 days. See “Late returns” below.",
  },
  {
    situation: "The owner says the item is damaged or missing",
    outcome: "The deposit stays on hold until an admin decides how it is split. See “Damaged or missing items” below.",
  },
];

const sections: LegalSection[] = [
  {
    id: "what-you-pay",
    title: "What you pay",
    body: (
      <>
        <p>When you book an item, you pay three things:</p>
        <ul className={list}>
          <li>
            <strong>Rent</strong> — the daily rent × the number of days (or the lower price agreed in an offer);
          </li>
          <li>
            <strong>Security deposit</strong> — set by the owner, refundable as explained below; and
          </li>
          <li>
            <strong>Platform fee</strong> — ₹{LEGAL.platformFee} per booking.
          </li>
        </ul>
        <p>
          You can pay from your {LEGAL.productName} wallet or through <strong>Razorpay</strong> (card, UPI, etc.). The
          full breakdown is shown before you pay.
        </p>
      </>
    ),
  },
  {
    id: "money-flow",
    title: "Where your money goes",
    body: (
      <ul className={list}>
        <li>
          <strong>Rent:</strong> held by {LEGAL.productName} when you book, and credited to the owner’s wallet at the handover (code + photo).
        </li>
        <li>
          <strong>Deposit:</strong> held back by {LEGAL.productName} during the rental. It is not given to the owner.
        </li>
        <li>
          <strong>Platform fee:</strong> kept by {LEGAL.productName} to run the service, unless the booking is cancelled before the handover.
        </li>
      </ul>
    ),
  },
  {
    id: "deposit",
    title: "Getting your deposit back",
    body: (
      <>
        <ol className="list-decimal space-y-1.5 pl-5">
          <li>Return the item to the owner and take the return photo in the app.</li>
          <li>
            The owner checks the item and confirms the return. If they do nothing for 48 hours after your return photo, it
            is confirmed automatically.
          </li>
          <li>
            The rental is completed and your <strong>deposit, minus any late fee, is credited to your {LEGAL.productName} wallet</strong>.
          </li>
        </ol>
        <p>
          Please note: the deposit goes back to your <strong>wallet</strong>, not to your card, UPI or bank account. You
          can use it for future bookings or withdraw it. Always take the return photo when you hand the item back: it is your
          proof of when you returned it.
        </p>
      </>
    ),
  },
  {
    id: "offers",
    title: "Offers and negotiation",
    body: (
      <p>
        You can offer a lower daily price (60–100% of the listed price). Nothing is charged while you negotiate. Money
        only moves when you pay for an offer the owner has accepted. Once an offer is accepted you have 24 hours to pay before it expires. Rejected or expired offers cost nothing.
      </p>
    ),
  },
  {
    id: "at-a-glance",
    title: "Refunds at a glance",
    body: (
      <div className="overflow-x-auto rounded-lg focus-visible:ring-2 focus-visible:ring-ring" tabIndex={0} role="region" aria-label="Table (scroll sideways on small screens)">
        <table className="w-full border-collapse rounded-lg border border-border text-sm">
          <caption className="sr-only">What happens to your money in different situations</caption>
          <thead className="bg-muted">
            <tr>
              <th scope="col" className={th}>Situation</th>
              <th scope="col" className={th}>What happens</th>
            </tr>
          </thead>
          <tbody>
            {scenarios.map((s) => (
              <tr key={s.situation}>
                <td className={`${td} font-medium text-foreground`}>{s.situation}</td>
                <td className={td}>{s.outcome}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    ),
  },
  {
    id: "failed-payments",
    title: "Failed or interrupted payments",
    body: (
      <>
        <ul className={list}>
          <li>
            <strong>Payment fails or is cancelled:</strong> no booking is created and {LEGAL.productName} does not
            receive the money. If your bank deducted an amount anyway, it is reversed by Razorpay and your bank under
            their own processes — usually {LEGAL.refunds.bankRefundTimeline}.
          </li>
          <li>
            <strong>Payment succeeds but the booking fails:</strong> sometimes an item gets booked by someone else at
            the same moment. In that case the full amount you paid is automatically credited to your{" "}
            {LEGAL.productName} wallet.
          </li>
        </ul>
        <p>
          If you were charged and don’t see a booking or a wallet credit, contact {LEGAL.supportEmail} with your Razorpay
          payment ID.
        </p>
      </>
    ),
  },
  {
    id: "cancellation",
    title: "Cancelling a paid booking",
    body: (
      <>
        <p>
          Either side can cancel on the Wallet page <strong>until the handover</strong>. The renter gets back the full
          amount, including the platform fee, in their {LEGAL.productName} wallet.
        </p>
        <ul className={list}>
          <li>Once the owner has used your handover code, you can’t cancel any more. If they then don’t give you the item, report a problem.</li>
          <li>If you never collect the item, the booking is cancelled after its last day and you get the full amount back.</li>
          <li>If the previous renter is late and the item isn’t back in time for you, you can wait or cancel for a full refund.</li>
          <li>After the handover, returning early doesn’t refund the unused days.</li>
        </ul>
      </>
    ),
  },
  {
    id: "late-returns",
    title: "Late returns",
    body: (
      <>
        <ul className={list}>
          <li>Need longer? Ask for extra days on the Wallet page before the return time. The owner has to agree, then you pay for them.</li>
          <li>You have 3 hours’ grace. After that, each late day that has started costs one day’s rent, up to 7 days.</li>
          <li>
            The late fee goes to the owner. It comes out of your deposit first, then your wallet. Anything left is a debt on
            your account, and you can’t rent or withdraw until it’s paid.
          </li>
          <li>You can’t book anything else while an item is overdue.</li>
          <li>
            After 3 days the owner can report the item as not returned. An admin can then give them up to the whole deposit.
          </li>
        </ul>
      </>
    ),
  },
  {
    id: "damage",
    title: "Damaged or missing items",
    body: (
      <>
        <p>
          If an item comes back damaged or incomplete, or isn’t returned:
        </p>
        <ul className={list}>
          <li>
            the owner should <strong>not confirm the return</strong>, and should use “Report a problem” on the Wallet page
            within <strong>{LEGAL.refunds.disputeWindow}</strong> — this keeps the deposit on hold;
          </li>
          <li>
            an admin who isn’t part of the rental looks at both sides and decides how the deposit is split. The most an owner
            can receive through {LEGAL.productName} is the deposit;
          </li>
          <li>
            both sides should share the rental details and any evidence. The date-and-time-stamped handover and return
            photos taken in the app, and any problem the renter noted within 24 hours of the handover, are the main record.
          </li>
        </ul>
        <p>
          We will review what both sides send us. How a dispute is resolved — including whether any part of the deposit
          goes to the owner — depends on the facts, and we can’t promise a particular outcome in advance. Our review does
          not affect any legal rights either side has.
        </p>
        <p>
          If you disagree with a decision, contact our{" "}
          <Link href="/privacy-policy#contact" className={link}>Grievance Officer</Link>.
        </p>
      </>
    ),
  },
  {
    id: "wallet",
    title: "Your JugaadHub wallet",
    body: (
      <ul className={list}>
        <li>
          Your wallet holds money credited to you — rent you earned as an owner, deposits returned to you, and refunds
          for failed bookings.
        </li>
        <li>You can use your wallet balance to pay for bookings on {LEGAL.productName}.</li>
        <li>Adding money to your wallet is done through Razorpay, when this option is available.</li>
        <li>
          <strong>Withdrawals:</strong> once online payments are live, you can withdraw ₹50 or more to your UPI ID from the Wallet page. Our team sends each
          one by hand. If one can’t be sent, the money returns to your wallet.
        </li>
      </ul>
    ),
  },
  {
    id: "contact",
    title: "Questions and contact",
    body: (
      <>
        <p>
          Refund or payment questions: {LEGAL.supportEmail}. Please include your rental details and, for Razorpay
          payments, your payment ID.
        </p>
        <p>
          If you’re not happy with how your issue was handled, contact our{" "}
          <Link href="/privacy-policy#contact" className={link}>Grievance Officer</Link>: {LEGAL.grievanceOfficer.name},{" "}
          {LEGAL.grievanceOfficer.email} ({LEGAL.grievanceOfficer.responseTime}).
        </p>
        <p>
          See also our <Link href="/terms-and-conditions" className={link}>Terms &amp; Conditions</Link>.
        </p>
      </>
    ),
  },
];

export default function RefundPolicyPage() {
  return (
    <LegalPage
      title="Refund & Cancellation Policy"
      currentHref="/refund-policy"
      summary={
        <p>
          In short: you pay rent + a refundable deposit + a ₹{LEGAL.platformFee} platform fee. You can cancel
          for a full refund until the handover, when the rent goes to the owner. The deposit goes back to your{" "}
          {LEGAL.productName} wallet when the owner confirms the return, or 48 hours after your return photo. Late returns cost
          one day’s rent per late day. If a payment goes through but the booking fails, you get the full amount back in
          your wallet.
        </p>
      }
      sections={sections}
    />
  );
}
