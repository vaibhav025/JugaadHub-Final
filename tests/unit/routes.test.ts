import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createHmac } from "crypto";
import { createFakeSupabase } from "./fakeSupabase";

const fake = createFakeSupabase();
vi.mock("@/lib/server/supabaseAdmin", () => ({ supabaseAdmin: () => fake.client }));

const OWNER = { id: "11111111-1111-4111-8111-111111111111", email: "owner@std.ggsipu.ac.in" };
const RENTER = { id: "22222222-2222-4222-8222-222222222222", email: "renter@std.ggsipu.ac.in" };
const STRANGER = { id: "33333333-3333-4333-8333-333333333333", email: "x@std.ggsipu.ac.in" };
const RENTAL_ID = "44444444-4444-4444-8444-444444444444";
const ITEM_ID = "55555555-5555-4555-8555-555555555555";

const params = (id: string) => ({ params: Promise.resolve({ id }) });
const post = (body?: unknown, auth = true, headers: Record<string, string> = {}) =>
  new Request("http://localhost/api", {
    method: "POST",
    headers: { "content-type": "application/json", ...(auth ? { authorization: "Bearer test-token" } : {}), ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

/** What Razorpay's API would say about a payment. */
const razorpaySays = (payment: Record<string, unknown>) => {
  const mock = vi.fn(async () => Response.json({ currency: "INR", status: "captured", ...payment }));
  vi.stubGlobal("fetch", mock);
  return mock;
};

beforeEach(() => fake.reset());
afterEach(() => vi.unstubAllGlobals());

describe("every protected route requires a signed-in campus user", () => {
  const routes: [string, () => Promise<Response>][] = [];

  it("returns 401 without a token", async () => {
    const checkout = await import("@/app/api/rentals/checkout/route");
    const offers = await import("@/app/api/offers/route");
    const respond = await import("@/app/api/offers/[id]/respond/route");
    const pay = await import("@/app/api/offers/[id]/pay/route");
    const order = await import("@/app/api/payments/razorpay/order/route");
    const verify = await import("@/app/api/payments/razorpay/verify/route");
    const otp = await import("@/app/api/rentals/[id]/verify-otp/route");
    const settle = await import("@/app/api/rentals/[id]/settle/route");
    const notify = await import("@/app/api/notify/route");
    const chat = await import("@/app/api/chat/route");
    const items = await import("@/app/api/items/[id]/route");
    const exp = await import("@/app/api/account/export/route");
    const reqs = await import("@/app/api/account/requests/route");

    routes.push(
      ["checkout", () => checkout.POST(post({ itemId: ITEM_ID, days: 1 }, false))],
      ["offers", () => offers.POST(post({ itemId: ITEM_ID, days: 1, offeredPrice: 50 }, false))],
      ["respond", () => respond.POST(post({ action: "accept" }, false), params(RENTAL_ID))],
      ["pay", () => pay.POST(post({}, false), params(RENTAL_ID))],
      ["order", () => order.POST(post({ kind: "topup", amount: 100 }, false))],
      ["verify", () => verify.POST(post({ orderId: "o", paymentId: "p", signature: "s" }, false))],
      ["verify-otp", () => otp.POST(post({ otp: "1234" }, false), params(RENTAL_ID))],
      ["settle", () => settle.POST(post({}, false), params(RENTAL_ID))],
      ["notify", () => notify.POST(post({ email: "spoof@gmail.com" }, false))],
      ["chat", () => chat.POST(post({ userMessage: "hi" }, false))],
      ["delete item", () => items.DELETE(new Request("http://localhost", { method: "DELETE" }), params(ITEM_ID))],
      ["export", () => exp.GET(new Request("http://localhost"))],
      ["privacy request", () => reqs.POST(post({ kind: "deletion" }, false))],
    );

    for (const [name, call] of routes) {
      const res = await call();
      expect(res.status, name).toBe(401);
    }
    // No database writes happened for any of them
    expect(fake.calls.filter((c) => c.ops.some(([op]) => ["insert", "update", "delete"].includes(op)))).toHaveLength(0);
    expect(fake.rpcCalls).toHaveLength(0);
  });

  it("returns 403 for a valid session from a non-campus email (e.g. Google sign-in with Gmail)", async () => {
    const checkout = await import("@/app/api/rentals/checkout/route");
    fake.signIn({ id: STRANGER.id, email: "someone@gmail.com" });
    const res = await checkout.POST(post({ itemId: ITEM_ID, days: 1 }));
    expect(res.status).toBe(403);
    expect(fake.rpcCalls).toHaveLength(0);
  });
});

describe("wallet checkout", () => {
  it("never accepts a client-supplied price; amounts come from the SQL function", async () => {
    const { POST } = await import("@/app/api/rentals/checkout/route");
    fake.signIn(RENTER);
    fake.rpcResult("jh_checkout", { data: { id: RENTAL_ID, total_amount: 209, total_rent: 100 }, error: null });
    const res = await POST(post({ itemId: ITEM_ID, days: 2, expectedTotal: 209, totalAmount: 1, price: 0 }));
    expect(res.status).toBe(200);
    const args = fake.rpcCalls[0].args as Record<string, unknown>;
    expect(args).toMatchObject({ p_renter: RENTER.id, p_item: ITEM_ID, p_days: 2, p_method: "wallet", p_expected_total: 209 });
    expect(args).not.toHaveProperty("totalAmount");
    expect(String(args.p_otp)).toMatch(/^\d{4}$/);
  });

  it("maps insufficient balance to a 402 without leaking SQL details", async () => {
    const { POST } = await import("@/app/api/rentals/checkout/route");
    fake.signIn(RENTER);
    fake.rpcResult("jh_checkout", { data: null, error: { message: "P0001: INSUFFICIENT_BALANCE at jh_wallet_debit line 4" } });
    const res = await POST(post({ itemId: ITEM_ID, days: 1, expectedTotal: 159 }));
    expect(res.status).toBe(402);
    expect(JSON.stringify(await res.json())).not.toContain("jh_wallet_debit");
  });

  it("refuses a booking that doesn't say which total the renter saw", async () => {
    const { POST } = await import("@/app/api/rentals/checkout/route");
    fake.signIn(RENTER);
    expect((await POST(post({ itemId: ITEM_ID, days: 1 }))).status).toBe(400);
    expect(fake.rpcCalls).toHaveLength(0);
  });

  it("rejects out-of-range days before touching the database", async () => {
    const { POST } = await import("@/app/api/rentals/checkout/route");
    fake.signIn(RENTER);
    const res = await POST(post({ itemId: ITEM_ID, days: 0, expectedTotal: 9 }));
    expect(res.status).toBe(400);
    expect(fake.rpcCalls).toHaveLength(0);
  });
});

describe("negotiation turn-taking", () => {
  const pendingOffer = { id: RENTAL_ID, product_id: ITEM_ID, owner_id: OWNER.id, renter_id: RENTER.id, offer_status: "pending", status: "pending", rental_days: 2, deposit: 100 };

  it("lets the owner accept a pending offer with a conditional update", async () => {
    const { POST } = await import("@/app/api/offers/[id]/respond/route");
    fake.signIn(OWNER);
    fake.queue("rentals", { data: pendingOffer, error: null }, { data: { id: RENTAL_ID, offer_status: "accepted" }, error: null });
    fake.queue("items", { data: { is_available: true, archived_at: null }, error: null });
    const res = await POST(post({ action: "accept" }), params(RENTAL_ID));
    expect(res.status).toBe(200);
    const update = fake.calls.find((c) => c.ops.some(([op]) => op === "update"))!;
    expect(update.ops).toContainEqual(["eq", ["offer_status", "pending"]]);
  });

  it("doesn't accept an offer whose days were booked meanwhile", async () => {
    const { POST } = await import("@/app/api/offers/[id]/respond/route");
    fake.signIn(OWNER);
    fake.queue("rentals", { data: pendingOffer, error: null });
    fake.queue("items", { data: { archived_at: null }, error: null });
    fake.rpcResult("jh_check_dates", { data: null, error: { message: "ITEM_UNAVAILABLE" } });
    expect((await POST(post({ action: "accept" }), params(RENTAL_ID))).status).toBe(409);
    expect(fake.rpcCalls[0].args).toMatchObject({ p_exclude: RENTAL_ID });
    expect(fake.calls.some((c) => c.ops.some(([op]) => op === "update"))).toBe(false);
  });

  it("stops the renter from accepting their own offer", async () => {
    const { POST } = await import("@/app/api/offers/[id]/respond/route");
    fake.signIn(RENTER);
    fake.queue("rentals", { data: pendingOffer, error: null });
    const res = await POST(post({ action: "accept" }), params(RENTAL_ID));
    expect(res.status).toBe(409);
  });

  it("lets the renter decline an accepted offer that hasn't been paid", async () => {
    const { POST } = await import("@/app/api/offers/[id]/respond/route");
    fake.signIn(RENTER);
    fake.queue(
      "rentals",
      { data: { ...pendingOffer, offer_status: "accepted", status: "pending_payment" }, error: null },
      { data: { id: RENTAL_ID, offer_status: "rejected", status: "cancelled" }, error: null }
    );
    const res = await POST(post({ action: "reject" }), params(RENTAL_ID));
    expect(res.status).toBe(200);
    const update = fake.calls.find((c) => c.ops.some(([op]) => op === "update"))!;
    expect(update.ops).toContainEqual(["eq", ["offer_status", "accepted"]]);
  });

  it("doesn't let anyone cancel an offer that's already paid", async () => {
    const { POST } = await import("@/app/api/offers/[id]/respond/route");
    fake.signIn(RENTER);
    fake.queue("rentals", { data: { ...pendingOffer, offer_status: "paid", status: "active" }, error: null });
    const res = await POST(post({ action: "reject" }), params(RENTAL_ID));
    expect(res.status).toBe(409);
  });

  it("doesn't let the renter accept an accepted offer again", async () => {
    const { POST } = await import("@/app/api/offers/[id]/respond/route");
    fake.signIn(RENTER);
    fake.queue("rentals", { data: { ...pendingOffer, offer_status: "accepted", status: "pending_payment" }, error: null });
    const res = await POST(post({ action: "accept" }), params(RENTAL_ID));
    expect(res.status).toBe(409);
  });

  it("blocks people who aren't part of the offer", async () => {
    const { POST } = await import("@/app/api/offers/[id]/respond/route");
    fake.signIn(STRANGER);
    fake.queue("rentals", { data: pendingOffer, error: null });
    const res = await POST(post({ action: "reject" }), params(RENTAL_ID));
    expect(res.status).toBe(403);
  });

  it("rejects counter offers outside 60–100% of the listed rent", async () => {
    const { POST } = await import("@/app/api/offers/[id]/respond/route");
    fake.signIn(OWNER);
    fake.queue("rentals", { data: pendingOffer, error: null });
    fake.queue("items", { data: { is_available: true, archived_at: null }, error: null }, { data: { dailyRent: 100 }, error: null });
    const res = await POST(post({ action: "counter", counterPrice: 500 }), params(RENTAL_ID));
    expect(res.status).toBe(400);
  });
});

describe("Razorpay", () => {
  const sign = (s: string, secret: string) => createHmac("sha256", secret).update(s).digest("hex");

  it("refuses a forged payment signature and books nothing", async () => {
    const { POST } = await import("@/app/api/payments/razorpay/verify/route");
    fake.signIn(RENTER);
    const res = await POST(post({ orderId: "order_1", paymentId: "pay_1", signature: "forged" }));
    expect(res.status).toBe(400);
    expect(fake.rpcCalls).toHaveLength(0);
  });

  it("refuses to verify someone else's order", async () => {
    const { POST } = await import("@/app/api/payments/razorpay/verify/route");
    fake.signIn(STRANGER);
    fake.queue("payments", { data: { user_id: RENTER.id }, error: null });
    const res = await POST(post({ orderId: "order_1", paymentId: "pay_1", signature: sign("order_1|pay_1", "test_secret") }));
    expect(res.status).toBe(404);
  });

  const verify = async (orderId = "order_1", paymentId = "pay_1") => {
    const { POST } = await import("@/app/api/payments/razorpay/verify/route");
    fake.signIn(RENTER);
    fake.queue("payments", { data: { user_id: RENTER.id }, error: null }, { data: { id: "p1" }, error: null });
    return POST(post({ orderId, paymentId, signature: sign(`${orderId}|${paymentId}`, "test_secret") }));
  };

  it("books with the amount Razorpay reports, never one from the browser", async () => {
    razorpaySays({ order_id: "order_1", amount: 20900 });
    fake.rpcResult("jh_finalize_payment", { data: { status: "paid", kind: "checkout", rentalId: RENTAL_ID }, error: null });
    const body = await (await verify()).json();
    expect(body).toMatchObject({ status: "paid", rentalId: RENTAL_ID });
    expect(fake.rpcCalls).toHaveLength(1);
    expect(fake.rpcCalls[0]).toMatchObject({ fn: "jh_finalize_payment", args: { p_order: "order_1", p_payment: "pay_1", p_amount_paise: 20900 } });
  });

  it("captures a payment that is only authorised before booking", async () => {
    const mock = vi.fn(async (url: string) =>
      Response.json({ order_id: "order_1", amount: 20900, currency: "INR", status: mock.mock.calls.some(([u]) => u.endsWith("/capture")) || url.endsWith("/capture") ? "captured" : "authorized" })
    );
    vi.stubGlobal("fetch", mock);
    fake.rpcResult("jh_finalize_payment", { data: { status: "paid", kind: "checkout", rentalId: RENTAL_ID }, error: null });
    expect((await verify()).status).toBe(200);
    expect(mock.mock.calls.filter(([u]) => u.endsWith("/capture"))).toHaveLength(1);
  });

  it("books nothing when the payment failed or belongs to another order", async () => {
    razorpaySays({ order_id: "order_1", amount: 20900, status: "failed" });
    expect((await verify()).status).toBe(409);
    razorpaySays({ order_id: "order_other", amount: 20900 });
    expect((await verify()).status).toBe(409);
    expect(fake.rpcCalls).toHaveLength(0);
  });

  it("tells the buyer when the booking failed and the money went to their wallet", async () => {
    razorpaySays({ order_id: "order_1", amount: 20900 });
    fake.rpcResult("jh_finalize_payment", { data: { status: "finalize_failed", kind: "checkout", creditedToWallet: 209 }, error: null });
    expect(await (await verify()).json()).toMatchObject({ status: "finalize_failed", creditedToWallet: 209 });
  });

  it("webhook rejects unsigned or tampered events", async () => {
    const { POST } = await import("@/app/api/payments/razorpay/webhook/route");
    const body = JSON.stringify({ event: "payment.captured", payload: { payment: { entity: { id: "pay_1", order_id: "order_1" } } } });
    const unsigned = await POST(new Request("http://localhost", { method: "POST", body }));
    expect(unsigned.status).toBe(401);
    const tampered = await POST(
      new Request("http://localhost", { method: "POST", body: body.replace("pay_1", "pay_2"), headers: { "x-razorpay-signature": sign(body, "test_webhook_secret") } })
    );
    expect(tampered.status).toBe(401);
    expect(fake.rpcCalls).toHaveLength(0);
  });
});

describe("handover proof upload", () => {
  const upload = (type: string, bytes: Uint8Array) => {
    const form = new FormData();
    form.append("type", type);
    form.append("file", new Blob([bytes as BlobPart]), "x.jpg");
    return new Request("http://localhost", { method: "POST", body: form, headers: { authorization: "Bearer t" } });
  };
  const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
  const active = { id: RENTAL_ID, owner_id: OWNER.id, renter_id: RENTER.id, status: "active", otp: "1234", otp_verified_at: "2026-10-15", before_image: null, after_image: null };

  it("rejects files that aren't real images", async () => {
    const { POST } = await import("@/app/api/rentals/[id]/proof/route");
    fake.signIn(OWNER);
    const res = await POST(upload("before", new TextEncoder().encode("<svg onload=alert(1)>")), params(RENTAL_ID));
    expect(res.status).toBe(415);
  });

  it("only the owner can add the handover photo", async () => {
    const { POST } = await import("@/app/api/rentals/[id]/proof/route");
    fake.signIn(RENTER);
    fake.queue("rentals", { data: active, error: null });
    const res = await POST(upload("before", jpeg), params(RENTAL_ID));
    expect(res.status).toBe(403);
  });

  it("requires the renter's OTP to be verified before handover", async () => {
    const { POST } = await import("@/app/api/rentals/[id]/proof/route");
    fake.signIn(OWNER);
    fake.queue("rentals", { data: { ...active, otp_verified_at: null }, error: null });
    const res = await POST(upload("before", jpeg), params(RENTAL_ID));
    expect(res.status).toBe(409);
  });

  it("a return photo never releases the deposit by itself", async () => {
    const { POST } = await import("@/app/api/rentals/[id]/proof/route");
    fake.signIn(RENTER);
    fake.queue("rentals", { data: { ...active, before_image: "https://x/b.jpg" }, error: null }, { data: { id: RENTAL_ID }, error: null });
    const res = await POST(upload("after", jpeg), params(RENTAL_ID));
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ awaitingOwnerConfirmation: true });
    expect(fake.rpcCalls.map((c) => c.fn)).toEqual(["jh_record_return"]);
  });

  it("deletes the uploaded file if the photo can't be recorded", async () => {
    const { POST } = await import("@/app/api/rentals/[id]/proof/route");
    fake.signIn(OWNER);
    fake.queue("rentals", { data: active, error: null });
    fake.rpcResult("jh_record_handover", { data: null, error: { message: "INVALID_STATE" } });
    expect((await POST(upload("before", jpeg), params(RENTAL_ID))).status).toBe(409);
    expect(fake.removed).toHaveLength(1);
  });

  it("shows proof photos only to the two people in the rental", async () => {
    const { GET } = await import("@/app/api/rentals/[id]/proof/route");
    const view = () => GET(new Request("http://localhost/x?type=before", { headers: { authorization: "Bearer t" } }), params(RENTAL_ID));
    const row = { data: { owner_id: OWNER.id, renter_id: RENTER.id, before_image: `${RENTAL_ID}/before_1.jpg`, after_image: null }, error: null };
    fake.signIn(STRANGER);
    fake.queue("rentals", row);
    fake.queue("profiles", { data: { role: "user" }, error: null });
    expect((await view()).status).toBe(403);
    fake.signIn(RENTER);
    fake.queue("rentals", row);
    expect((await (await view()).json()).url).toContain("/signed/");
  });
});

describe("listing deletion", () => {
  it("blocks deleting someone else's listing", async () => {
    const { DELETE } = await import("@/app/api/items/[id]/route");
    fake.signIn(STRANGER);
    fake.rpcResult("jh_archive_item", { data: null, error: { message: "FORBIDDEN" } });
    const res = await DELETE(new Request("http://localhost", { method: "DELETE", headers: { authorization: "Bearer t" } }), params(ITEM_ID));
    expect(res.status).toBe(403);
    expect(fake.rpcCalls).toEqual([{ fn: "jh_archive_item", args: { p_user: STRANGER.id, p_item: ITEM_ID } }]);
  });
});

describe("demo-only features are off by default", () => {
  it("demo wallet and demo KYC refuse requests unless explicitly enabled", async () => {
    const wallet = await import("@/app/api/wallet/demo/route");
    const kyc = await import("@/app/api/kyc/demo/route");
    fake.signIn(RENTER);
    expect((await wallet.POST(post({ action: "topup", amount: 5000 }))).status).toBe(403);
    expect((await kyc.POST(post({}))).status).toBe(403);
    expect(fake.rpcCalls).toHaveLength(0);
  });
});

describe("daily settlement job", () => {
  const run = async (auth?: string) =>
    (await import("@/app/api/cron/settle/route")).GET(new Request("http://localhost", { headers: auth ? { authorization: auth } : {} }));
  afterEach(() => vi.unstubAllEnvs());

  it("runs only with the secret", async () => {
    vi.stubEnv("CRON_SECRET", "");
    expect((await run("Bearer ")).status).toBe(503);
    vi.stubEnv("CRON_SECRET", "s3cret");
    expect((await run()).status).toBe(401);
    expect((await run("Bearer wrong")).status).toBe(401);
    expect(fake.rpcCalls).toHaveLength(0);
    fake.rpcResult("jh_auto_settle", { data: 2, error: null });
    expect(await (await run("Bearer s3cret")).json()).toEqual({ settled: 2 });
  });
});

describe("booking by date", () => {
  const listing = { id: ITEM_ID, title: "DSLR", owner_id: OWNER.id, dailyRent: 50, deposit: 1000, max_days: 10, archived_at: null };

  it("passes the first day to the database and refuses anything that isn't a date", async () => {
    const { POST } = await import("@/app/api/rentals/checkout/route");
    fake.signIn(RENTER);
    fake.rpcResult("jh_checkout", { data: { id: RENTAL_ID, total_amount: 159, total_rent: 50 }, error: null });
    expect((await POST(post({ itemId: ITEM_ID, days: 1, startDate: "2026-12-28", expectedTotal: 159 }))).status).toBe(200);
    expect(fake.rpcCalls[0].args).toMatchObject({ p_start: "2026-12-28" });
    expect((await POST(post({ itemId: ITEM_ID, days: 1, startDate: "2026-02-31", expectedTotal: 159 }))).status).toBe(400);
  });

  it("an offer stores its days and the deposit this renter has to pay", async () => {
    const { POST } = await import("@/app/api/offers/route");
    fake.signIn(RENTER);
    fake.queue("items", { data: listing, error: null });
    fake.queue("rentals", { data: [], error: null }, { data: { id: RENTAL_ID }, error: null });
    fake.rpcResult("jh_check_dates", { data: "2026-12-30", error: null });
    fake.rpcResult("jh_booking_deposit", { data: 2000, error: null });
    expect((await POST(post({ itemId: ITEM_ID, days: 2, startDate: "2026-12-28", offeredPrice: 40 }))).status).toBe(200);
    const insert = fake.calls.flatMap((c) => c.ops).find(([op]) => op === "insert")![1][0];
    expect(insert).toMatchObject({ start_date: "2026-12-28", end_date: "2026-12-30", deposit: 2000, total_amount: 2089 });
  });

  it("takes no online payment when the days are taken or the renter is blocked", async () => {
    vi.stubEnv("RAZORPAY_KEY_ID", "rzp_test_x");
    vi.stubEnv("RAZORPAY_KEY_SECRET", "s");
    const { POST } = await import("@/app/api/payments/razorpay/order/route");
    const razorpay = razorpaySays({});
    fake.signIn(RENTER);
    fake.queue("items", { data: listing, error: null }, { data: listing, error: null });
    fake.rpcResult("jh_check_dates", { data: null, error: { message: "ITEM_UNAVAILABLE" } });
    expect((await POST(post({ kind: "checkout", itemId: ITEM_ID, days: 1, startDate: "2026-12-28" }))).status).toBe(409);
    fake.rpcResult("jh_check_dates", { data: "2026-12-29", error: null });
    fake.rpcResult("jh_booking_deposit", { data: null, error: { message: "TRUST_BLOCKED" } });
    expect((await POST(post({ kind: "checkout", itemId: ITEM_ID, days: 1, startDate: "2026-12-28" }))).status).toBe(403);
    expect(razorpay).not.toHaveBeenCalled();
    vi.unstubAllEnvs();
  });
});

describe("meetings and reviews", () => {
  it("go to the database as the signed-in person", async () => {
    const { POST } = await import("@/app/api/rentals/[id]/actions/route");
    fake.signIn(OWNER);
    const meeting = { action: "meeting", step: "propose", at: "2026-12-28T11:00:00.000Z", place: "Library" };
    expect((await POST(post(meeting), params(RENTAL_ID))).status).toBe(200);
    expect((await POST(post({ action: "review", stars: 4, comment: "Careful", reviewee: STRANGER.id }), params(RENTAL_ID))).status).toBe(200);
    expect(fake.rpcCalls).toEqual([
      { fn: "jh_meeting", args: { p_user: OWNER.id, p_rental: RENTAL_ID, p_action: "propose", p_at: meeting.at, p_place: "Library" } },
      { fn: "jh_add_review", args: { p_user: OWNER.id, p_rental: RENTAL_ID, p_stars: 4, p_comment: "Careful" } },
    ]);
    for (const bad of [{ action: "review", stars: 6 }, { ...meeting, at: "tomorrow" }, { ...meeting, place: " " }]) {
      expect((await POST(post(bad), params(RENTAL_ID))).status).toBe(400);
    }
  });

  it("the public list asks only for visible reviews and never says who wrote them", async () => {
    const { GET } = await import("@/app/api/reviews/route");
    fake.signIn(RENTER);
    const get = (q: string) => GET(new Request(`http://localhost/api/reviews${q}`, { headers: { authorization: "Bearer t" } }));
    expect((await get("?user=nope")).status).toBe(400);
    fake.queue("reviews", { data: [], error: null });
    expect((await get(`?user=${OWNER.id}`)).status).toBe(200);
    const { ops } = fake.calls.find((c) => c.table === "reviews")!;
    expect(ops.find(([op]) => op === "select")![1][0]).not.toMatch(/reviewer|rental/);
    expect(ops).toContainEqual(["eq", ["hidden", false]]);
    expect(ops.some(([op, args]) => op === "lte" && args[0] === "visible_at")).toBe(true);
  });

  it("only the owner can edit a listing's value", async () => {
    const { PATCH } = await import("@/app/api/items/[id]/route");
    fake.signIn(STRANGER);
    const res = await PATCH(post({ itemValue: 9000, deposit: 1800 }), params(ITEM_ID));
    expect(res.status).toBe(404);
    expect(fake.calls[0].ops).toContainEqual(["eq", ["owner_id", STRANGER.id]]);
  });
});

describe("admin actions", () => {
  const resolve = { action: "resolve_dispute", id: RENTAL_ID, depositToOwner: 50, refundRent: false, note: "Lens was scratched" };

  it("refuses everyone who isn't an admin", async () => {
    const { GET, POST } = await import("@/app/api/admin/route");
    fake.signIn(OWNER);
    fake.queue("profiles", { data: { role: "user" }, error: null }, { data: { role: "user" }, error: null });
    expect((await GET(post({}))).status).toBe(403);
    expect((await POST(post(resolve))).status).toBe(403);
    expect(fake.rpcCalls).toHaveLength(0);
  });

  it("passes an admin's decision to the database", async () => {
    const { POST } = await import("@/app/api/admin/route");
    fake.signIn(STRANGER);
    fake.queue("profiles", { data: { role: "admin" }, error: null });
    expect((await POST(post(resolve))).status).toBe(200);
    expect(fake.rpcCalls[0]).toMatchObject({ fn: "jh_resolve_dispute", args: { p_admin: STRANGER.id, p_rental: RENTAL_ID, p_deposit_to_owner: 50 } });
  });
});

describe("withdrawals", () => {
  const withdraw = async () => (await import("@/app/api/wallet/route")).POST(post({ action: "withdraw", amount: 100, upi: "riya@okaxis" }));
  afterEach(() => vi.unstubAllEnvs());

  it("are refused while Razorpay is in test mode, so test money can't become real money", async () => {
    fake.signIn(RENTER);
    expect((await withdraw()).status).toBe(503);
    expect(fake.rpcCalls).toHaveLength(0);
  });

  it("work with live keys", async () => {
    vi.stubEnv("NEXT_PUBLIC_RAZORPAY_KEY_ID", "rzp_live_key");
    fake.signIn(RENTER);
    expect((await withdraw()).status).toBe(200);
    expect(fake.rpcCalls[0]).toMatchObject({ fn: "jh_request_withdrawal", args: { p_user: RENTER.id, p_amount: 100 } });
  });
});
