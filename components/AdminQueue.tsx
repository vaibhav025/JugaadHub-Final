"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { useApp } from "@/context/AppContext";
import { api, errorMessage } from "@/lib/api";
import { identityLabel, type PublicIdentity } from "@/lib/identity";
import { formatDue, lateFee, rentalTitle, type Rental } from "@/lib/rental";
import { useNow } from "@/lib/useNow";
import ProofLink from "@/components/ProofLink";

type AdminRental = Rental & { disputed_by?: string | null };
interface Queue {
  disputes: AdminRental[];
  withdrawals: { id: string; user_id: string; amount: number; upi_id: string; created_at: string }[];
  locked: AdminRental[];
  legacy: AdminRental[];
  reports: { id: string; reporter_id: string; reason: string; details: string | null; created_at: string; item: { id: string; title: string; owner_id: string } | null }[];
  requests: { id: string; email: string; kind: string; details: string | null; status: string; created_at: string }[];
  reviews: { id: string; reviewer_id: string; reviewee_id: string; stars: number; comment: string; hidden: boolean; created_at: string }[];
  people: Record<string, PublicIdentity>;
}
type Act = (body: Record<string, unknown>, confirmText?: string) => Promise<void>;

function Group({ title, hint, count, children }: { title: string; hint: string; count: number; children: ReactNode }) {
  if (!count) return null;
  return (
    <section className="border-t divider px-4 py-5 sm:px-6">
      <h3 className="text-sm font-bold text-foreground">
        {title} <span className="chip ml-1 border-warning/40 bg-warning/15 text-warning-foreground">{count}</span>
      </h3>
      <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>
      <ul className="mt-3 space-y-3">{children}</ul>
    </section>
  );
}

const Row = ({ children }: { children: ReactNode }) => <li className="surface-muted space-y-3 rounded-xl p-4 text-sm">{children}</li>;

function DisputeForm({ r, now, act, busy }: { r: AdminRental; now: number; act: Act; busy: boolean }) {
  const deposit = r.deposit || 0;
  const fee = Math.min(lateFee(r, now), deposit);
  const [toOwner, setToOwner] = useState(String(fee));
  const [refundRent, setRefundRent] = useState(false);
  const [note, setNote] = useState("");
  const value = Number(toOwner);
  const valid = toOwner !== "" && Number.isInteger(value) && value >= 0 && value <= deposit && note.trim().length >= 5;

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void act(
          { action: "resolve_dispute", id: r.id, depositToOwner: value, refundRent, note: note.trim() },
          `Give ₹${value} of the deposit to the owner and ₹${deposit - value} to the renter${refundRent ? ", and refund the rent" : ""}? This can't be undone.`
        );
      }}
      className="space-y-3"
    >
      <label className="block text-xs font-semibold text-foreground">
        Deposit to owner (₹0 to ₹{deposit}){fee > 0 && `, late fee is ₹${fee}`}
        <input type="number" min={0} max={deposit} step={1} required value={toOwner} onChange={(e) => setToOwner(e.target.value)} className="input-field mt-1 py-2" />
      </label>
      {!r.rent_released_at && (
        <label className="flex items-center gap-2 text-xs font-medium text-foreground">
          <input type="checkbox" checked={refundRent} onChange={(e) => setRefundRent(e.target.checked)} /> Refund the rent (₹{r.total_rent}) and fee to the renter
        </label>
      )}
      <textarea required minLength={5} maxLength={1000} rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Reason (both people will see this)" aria-label="Reason" className="input-field py-2" />
      <button type="submit" disabled={busy || !valid} className="btn-primary px-4 py-2 text-xs">Settle dispute</button>
    </form>
  );
}

function WithdrawalForm({ id, act, busy }: { id: string; act: Act; busy: boolean }) {
  const [reference, setReference] = useState("");
  return (
    <div className="flex flex-wrap items-center gap-2">
      <input value={reference} onChange={(e) => setReference(e.target.value)} maxLength={200} placeholder="UPI reference, or reason for rejecting" aria-label="UPI reference, or reason for rejecting" className="input-field min-w-0 flex-1 py-2" />
      <button disabled={busy || reference.trim().length < 4} onClick={() => act({ action: "withdrawal", id, paid: true, reference }, "Have you already sent this money by UPI?")} className="btn-primary px-3 py-2 text-xs">Mark as sent</button>
      <button disabled={busy || reference.trim().length < 4} onClick={() => act({ action: "withdrawal", id, paid: false, reference }, "Reject and return the money to their wallet?")} className="btn-outline px-3 py-2 text-xs">Reject</button>
    </div>
  );
}

/** Everything that needs an admin: disputes, payouts, locked codes, reports, privacy requests and old open rentals. */
export default function AdminQueue() {
  const { showToast, refreshItems } = useApp();
  const now = useNow();
  const [queue, setQueue] = useState<Queue | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(
    () =>
      api<Queue>("/api/admin").then(
        (q) => {
          setQueue(q);
          setFailed(false);
        },
        () => setFailed(true)
      ),
    []
  );
  useEffect(() => {
    void load();
  }, [load]);

  const act: Act = async (body, confirmText) => {
    if (confirmText && !window.confirm(confirmText)) return;
    setBusy(true);
    try {
      await api("/api/admin", { body });
      showToast({ message: "Done.", type: "success" });
      await load();
      void refreshItems();
    } catch (err) {
      showToast({ message: errorMessage(err), type: "error" });
    } finally {
      setBusy(false);
    }
  };

  const who = (id: string) => (queue?.people[id] ? identityLabel(queue.people[id]) : "Student");
  const Summary = ({ r }: { r: AdminRental }) => (
    <div>
      <p className="font-semibold text-foreground">{rentalTitle(r)}</p>
      <p className="mt-0.5 text-xs text-muted-foreground">
        Owner: {who(r.owner_id)} · Renter: {who(r.renter_id)} · Rent ₹{r.total_rent} · Deposit ₹{r.deposit || 0}
        {r.expected_return_at && ` · Due ${formatDue(r.expected_return_at)}`}
        {r.returned_at && ` · Returned ${formatDue(r.returned_at)}`}
      </p>
      <div className="mt-2 flex flex-wrap gap-2 empty:hidden">
        {r.before_image && <ProofLink rentalId={r.id} type="before" />}
        {r.after_image && <ProofLink rentalId={r.id} type="after" />}
      </div>
    </div>
  );

  const total = queue ? queue.disputes.length + queue.withdrawals.length + queue.locked.length + queue.legacy.length + queue.reports.length + queue.requests.length : 0;

  return (
    <div className="surface mb-8 overflow-hidden">
      <div className="px-4 py-4 sm:px-6">
        <h2 className="font-display font-bold text-foreground">Needs your attention</h2>
        {failed ? (
          <p role="alert" className="mt-1 text-sm text-destructive-text">
            Couldn&apos;t load the queue. <button onClick={load} className="font-semibold underline">Try again</button>
          </p>
        ) : (
          <p className="mt-0.5 text-sm text-muted-foreground">{!queue ? "Loading…" : total ? `${total} waiting` : "Nothing is waiting."}</p>
        )}
      </div>
      {queue && (
        <>
          <Group title="Disputes" hint="Compare the photos and both sides, then split the deposit." count={queue.disputes.length}>
            {queue.disputes.map((r) => (
              <Row key={r.id}>
                <Summary r={r} />
                <p className="text-foreground">
                  <strong>{r.disputed_by === r.owner_id ? "Owner" : "Renter"} says:</strong> {r.dispute_reason}
                </p>
                {r.condition_ok != null && <p className="text-xs text-muted-foreground">Renter at handover: {r.condition_ok ? "condition was fine" : r.condition_note}</p>}
                <DisputeForm r={r} now={now} act={act} busy={busy} />
              </Row>
            ))}
          </Group>
          <Group title="Withdrawals" hint="Send the money by UPI first, then record the reference number." count={queue.withdrawals.length}>
            {queue.withdrawals.map((w) => (
              <Row key={w.id}>
                <p className="text-foreground">
                  <strong>₹{w.amount.toLocaleString()}</strong> to <span className="select-all font-mono">{w.upi_id}</span>
                  <span className="block text-xs text-muted-foreground">{who(w.user_id)} · asked {formatDue(w.created_at)}</span>
                </p>
                <WithdrawalForm id={w.id} act={act} busy={busy} />
              </Row>
            ))}
          </Group>
          <Group title="Locked handover codes" hint="5 wrong tries. Reset only after checking with the renter." count={queue.locked.length}>
            {queue.locked.map((r) => (
              <Row key={r.id}>
                <Summary r={r} />
                <button disabled={busy} onClick={() => act({ action: "reset_otp", id: r.id })} className="btn-outline px-3 py-2 text-xs">Allow 5 more tries</button>
              </Row>
            ))}
          </Group>
          <Group title="Reported listings" hint="Removing a listing also cancels its open offers." count={queue.reports.length}>
            {queue.reports.map((r) => (
              <Row key={r.id}>
                <p className="text-foreground">
                  <strong>{r.item?.title ?? "Removed listing"}</strong> · {r.reason.replace("_", " ")}
                  <span className="block text-xs text-muted-foreground">
                    {r.item && `Listed by ${who(r.item.owner_id)} · `}Reported by {who(r.reporter_id)}
                  </span>
                  {r.details && <span className="mt-1 block">{r.details}</span>}
                </p>
                <div className="flex gap-2">
                  <button disabled={busy} onClick={() => act({ action: "report", id: r.id, remove: true }, "Remove this listing?")} className="btn-danger px-3 py-2 text-xs">Remove listing</button>
                  <button disabled={busy} onClick={() => act({ action: "report", id: r.id, remove: false })} className="btn-outline px-3 py-2 text-xs">Keep it</button>
                </div>
              </Row>
            ))}
          </Group>
          <Group title="Requests" hint="Account deletion, data corrections and rental limits." count={queue.requests.length}>
            {queue.requests.map((r) => (
              <Row key={r.id}>
                <p className="text-foreground">
                  <strong className="capitalize">{r.kind}</strong> · {r.email} · {formatDue(r.created_at)}
                  {r.details && <span className="mt-1 block">{r.details}</span>}
                </p>
                <div className="flex flex-wrap gap-2">
                  {r.status === "open" && <button disabled={busy} onClick={() => act({ action: "request", id: r.id, status: "in_progress" })} className="btn-outline px-3 py-2 text-xs">Start</button>}
                  {r.details?.startsWith("[Rental limit]") && <button disabled={busy} onClick={() => act({ action: "clear_limits", id: r.id }, "Lift this person's limit on costly items? Only reviews and disputes from now on will count.")} className="btn-primary px-3 py-2 text-xs">Lift the limit</button>}
                  <button disabled={busy} onClick={() => act({ action: "request", id: r.id, status: "closed" }, "Have you finished this request?")} className="btn-primary px-3 py-2 text-xs">Done</button>
                  <button disabled={busy} onClick={() => act({ action: "request", id: r.id, status: "rejected" }, "Reject this request?")} className="btn-outline px-3 py-2 text-xs">Reject</button>
                </div>
              </Row>
            ))}
          </Group>
          <Group title="Latest reviews" hint="Hide a review only if it is abusive. Hidden reviews don't count." count={queue.reviews.length}>
            {queue.reviews.map((r) => (
              <Row key={r.id}>
                <p className="text-foreground">
                  <strong>{r.stars} of 5</strong> · {who(r.reviewer_id)} about {who(r.reviewee_id)}
                  <span className="mt-1 block whitespace-pre-line break-words">{r.comment}</span>
                </p>
                <button disabled={busy} onClick={() => act({ action: "review", id: r.id, hidden: !r.hidden })} className="btn-outline px-3 py-2 text-xs">{r.hidden ? "Show again" : "Hide review"}</button>
              </Row>
            ))}
          </Group>
          <Group title="Old open rentals" hint="Booked before the new rules, so they never close by themselves. The owner already has the rent." count={queue.legacy.length}>
            {queue.legacy.map((r) => (
              <Row key={r.id}>
                <Summary r={r} />
                <div className="flex flex-wrap gap-2">
                  <button disabled={busy} onClick={() => act({ action: "close_legacy", id: r.id, refundDeposit: true }, `Close this rental and refund ₹${r.deposit || 0} to the renter?`)} className="btn-primary px-3 py-2 text-xs">Close and refund deposit</button>
                  <button disabled={busy} onClick={() => act({ action: "close_legacy", id: r.id, refundDeposit: false }, "Close this rental without a refund?")} className="btn-outline px-3 py-2 text-xs">Close, no refund</button>
                </div>
              </Row>
            ))}
          </Group>
        </>
      )}
    </div>
  );
}
