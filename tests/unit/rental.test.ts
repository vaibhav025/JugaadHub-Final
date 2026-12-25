import { describe, expect, it } from "vitest";
import { autoRefundAt, canCancel, canExtend, canReport, DAY, HOUR, isOverdue, lateFee, moneyView, type Rental } from "@/lib/rental";
import { maskMessage } from "@/lib/privacyMask";
import { minDepositFor, quote } from "@/lib/config";

const NOW = Date.parse("2026-12-20T12:00:00Z");
const at = (ms: number) => new Date(NOW + ms).toISOString();
const rental = (over: Partial<Rental> = {}): Rental => ({
  id: "r", renter_id: "a", owner_id: "b", rental_days: 2, total_rent: 200, deposit: 500, total_amount: 709, status: "active", created_at: at(-3 * DAY), ...over,
});
const handedOver = (due: number, over: Partial<Rental> = {}) =>
  rental({ otp_verified_at: at(-3 * DAY), before_image: "x", handed_over_at: at(-3 * DAY), rent_released_at: at(-3 * DAY), expected_return_at: at(due), ...over });

describe("late fees", () => {
  it("are free for 3 hours, then one day's rent per started day, up to 7", () => {
    expect(lateFee(handedOver(-3 * HOUR), NOW)).toBe(0);
    expect(lateFee(handedOver(-4 * HOUR), NOW)).toBe(100);
    expect(lateFee(handedOver(-DAY - HOUR), NOW)).toBe(200);
    expect(lateFee(handedOver(-30 * DAY), NOW)).toBe(700);
  });
  it("stop at the return photo, and never apply to rentals from before the rule", () => {
    expect(lateFee(handedOver(-5 * DAY, { after_image: "y", returned_at: at(-5 * DAY + HOUR) }), NOW)).toBe(0);
    expect(lateFee(rental({ before_image: "x", expected_return_at: at(-5 * DAY) }), NOW)).toBe(0);
  });
});

describe("what each side can do", () => {
  it("cancelling ends at the handover, and for the renter once the code is used", () => {
    expect(canCancel(rental(), false)).toBe(true);
    expect(canCancel(rental({ otp_verified_at: at(0) }), false)).toBe(false);
    expect(canCancel(rental({ otp_verified_at: at(0) }), true)).toBe(true);
    expect(canCancel(handedOver(DAY), true)).toBe(false);
  });
  it("the owner has 48 hours after the return to report a problem", () => {
    const returned = (h: number) => handedOver(DAY, { after_image: "y", returned_at: at(-h * HOUR) });
    expect(canReport(returned(47), true, NOW)).toBe(true);
    expect(canReport(returned(49), true, NOW)).toBe(false);
    expect(canReport(returned(1), false, NOW)).toBe(false);
    expect(autoRefundAt(returned(48))).toBe(at(0));
  });
  it("the owner can report an item 3 days overdue, and extra days end at the due time", () => {
    expect(canReport(handedOver(-2 * DAY), true, NOW)).toBe(false);
    expect(canReport(handedOver(-4 * DAY), true, NOW)).toBe(true);
    expect(canExtend(handedOver(HOUR), NOW)).toBe(true);
    expect(canExtend(handedOver(-HOUR), NOW)).toBe(false);
  });
});

describe("status labels", () => {
  it("go from booked to rented to overdue to settled", () => {
    expect(moneyView(rental(), true, NOW)).toMatchObject({ label: "Booked", amount: null });
    expect(moneyView(handedOver(DAY), true, NOW)).toMatchObject({ amount: 200 });
    expect(moneyView(handedOver(DAY), true, NOW).label).toMatch(/^Back by/);
    expect(isOverdue(handedOver(-HOUR), NOW)).toBe(true);
    expect(moneyView(handedOver(-HOUR), false, NOW).label).toBe("Overdue");
    expect(moneyView(rental({ status: "completed", late_fee: 100 }), false, NOW).amount).toBe(-309);
  });
});

describe("prices", () => {
  it("adds rent, deposit and fee, and asks for a 20% deposit from ₹5,000", () => {
    expect(quote(100, 2, 500)).toEqual({ rent: 200, deposit: 500, total: 709 });
    expect(minDepositFor(4999)).toBe(0);
    expect(minDepositFor(5001)).toBe(1001);
  });
});

describe("chat privacy mask", () => {
  const show = (t: string) => maskMessage(t).map((s) => (s.type === "text" ? s.text : `[${s.type}]`)).join("");
  it("hides phone numbers and UPI IDs, and leaves ordinary text alone", () => {
    expect(show("call 98765 43210 ok")).toMatch(/^call \[hidden\] ?ok$/);
    expect(show("pay riya@okaxis")).toBe("pay [hidden]");
    expect(show("Meet at 5 pm, rent 150 for 2 days")).toBe("Meet at 5 pm, rent 150 for 2 days");
  });
  it("keeps pay links working", () => {
    const id = "44444444-4444-4444-8444-444444444444";
    expect(maskMessage(`Pay here: https://x.app/chat?pay=${id}`)).toContainEqual({ type: "pay", rentalId: id });
  });
});
