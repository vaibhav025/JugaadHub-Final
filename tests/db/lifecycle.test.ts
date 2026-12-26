// Applies the migrations to an in-process Postgres and exercises the rental lifecycle rules.
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "fs";
import path from "path";

const read = (f: string) => readFileSync(path.resolve(__dirname, "../..", f), "utf8");
const M1 = read("supabase/migrations/20261015000000_security_hardening.sql");
const M2 = read("supabase/migrations/20261226000000_rental_lifecycle.sql");
const M3 = read("supabase/migrations/20261227000000_bookings_meetings_reviews.sql");
const OWNER = "11111111-1111-4111-8111-111111111111";
const RENTER = "22222222-2222-4222-8222-222222222222";
const ADMIN = "33333333-3333-4333-8333-333333333333";
const ITEM = "55555555-5555-4555-8555-555555555555";
const LEGACY = "66666666-6666-4666-8666-666666666666";

let db: PGlite;
type Row = Record<string, unknown>;
const q = async (sql: string, p: unknown[] = []) => (await db.query<Row>(sql, p)).rows;
const bal = async (id: string) => Number((await q("select wallet_balance b from profiles where id=$1", [id]))[0].b);
const rental = async (id: string) => (await q("select * from rentals where id=$1", [id]))[0];
const available = async () => (await q("select is_available a from items where id=$1", [ITEM]))[0].a;
const as = (role: string, user: string | null, sql: string, p: unknown[] = []) =>
  db.transaction(async (tx) => {
    await tx.query("select set_config('request.jwt.claim.sub',$1,true)", [user ?? ""]);
    await tx.exec(`set local role ${role}`);
    return (await tx.query<Row>(sql, p)).rows;
  });

const users = `
  insert into auth.users (id,email) values ('${OWNER}','o@std.ggsipu.ac.in'),('${RENTER}','r@std.ggsipu.ac.in'),('${ADMIN}','a@std.ggsipu.ac.in');
  insert into profiles (id,email,full_name,wallet_balance,role) values ('${OWNER}','o@std.ggsipu.ac.in','Owner',0,'user'),
    ('${RENTER}','r@std.ggsipu.ac.in','Renter',1000,'user'),('${ADMIN}','a@std.ggsipu.ac.in','Admin',0,'admin');
  insert into items (id,title,category,"dailyRent",deposit,owner,owner_id,max_days) values ('${ITEM}','DSLR','Videography',50,100,'o@std.ggsipu.ac.in','${OWNER}',10);`;

beforeAll(async () => {
  db = new PGlite();
  await db.exec(read("tests/db/schema-stub.sql"));
  await db.exec(M1);
  await db.exec(users);
  await db.exec(`insert into rentals (id,product_id,renter_id,owner_id,rental_days,total_rent,deposit,total_amount,status,offer_status,before_image,after_image,started_at,expected_return_at)
    values ('${LEGACY}','${ITEM}','${RENTER}','${OWNER}',2,100,100,209,'active','none','b','a',now()-interval '60 days',now()-interval '58 days')`);
  await db.exec(M2);
  await db.exec(M3);
}, 60_000);

const reset = () =>
  db.exec(`delete from messages; delete from dues; delete from withdrawals; delete from wallet_transactions; delete from payments;
    delete from item_reports; delete from reviews; delete from trust_overrides; delete from rentals; delete from items; delete from profiles; delete from auth.users; ${users}`);
const book = async (days = 2, total = 50 * days + 109, method = "wallet") =>
  (await q("select id from jh_checkout($1,$2,$3,$4,'4821','R',$5)", [RENTER, ITEM, days, method, total]))[0].id as string;
const handover = async (id: string) => {
  await q("select jh_verify_handover_otp($1,$2,'4821')", [OWNER, id]);
  await q("select jh_record_handover($1,$2,'b')", [OWNER, id]);
};
const late = (id: string, hours: number) =>
  q(`update rentals set expected_return_at = now() - make_interval(hours => $2::int) where id=$1`, [id, hours]);

describe("legacy rentals", () => {
  it("are marked as already paid out, never auto-refunded, and closable once by an admin", async () => {
    expect((await rental(LEGACY)).rent_released_at).not.toBeNull();
    await q("select jh_auto_settle()");
    expect((await rental(LEGACY)).status).toBe("active");
    await expect(q("select jh_close_legacy_rental($1,$2,true)", [OWNER, LEGACY])).rejects.toThrow(/FORBIDDEN/);
    await q("select jh_close_legacy_rental($1,$2,true)", [ADMIN, LEGACY]);
    expect(await bal(RENTER)).toBe(1100);
    await expect(q("select jh_close_legacy_rental($1,$2,true)", [ADMIN, LEGACY])).rejects.toThrow(/INVALID_STATE/);
  });
  it("re-applying the migration changes nothing", async () => {
    await db.exec(M2);
    await db.exec(M3);
    expect((await q("select count(*)::int c from pg_proc where proname='jh_checkout'"))[0].c).toBe(1);
  });
});

describe("rental lifecycle", () => {
  beforeEach(reset);

  it("holds rent until handover, then pays the owner and starts the clock", async () => {
    const id = await book();
    expect(await bal(RENTER)).toBe(791);
    expect(await bal(OWNER)).toBe(0);
    expect((await rental(id)).expected_return_at).toBeNull();
    await expect(q("select jh_record_handover($1,$2,'b')", [OWNER, id])).rejects.toThrow(/OTP_REQUIRED/);
    await handover(id);
    expect(await bal(OWNER)).toBe(100);
    expect((await rental(id)).expected_return_at).not.toBeNull();
    await expect(q("select jh_record_handover($1,$2,'b')", [OWNER, id])).rejects.toThrow(/INVALID_STATE/);
  });

  it("refuses to book at a price the renter wasn't shown", async () => {
    await expect(book(2, 10)).rejects.toThrow(/PRICE_CHANGED/);
    expect(await bal(RENTER)).toBe(1000);
  });

  it("cancelling before handover refunds everything; a renter can't cancel after the OTP is used", async () => {
    const id = await book();
    await q("select jh_cancel_booking($1,$2)", [RENTER, id]);
    expect(await bal(RENTER)).toBe(1000);
    expect(await available()).toBe(true);
    await expect(q("select jh_cancel_booking($1,$2)", [RENTER, id])).rejects.toThrow(/INVALID_STATE/);

    const id2 = await book();
    await q("select jh_verify_handover_otp($1,$2,'4821')", [OWNER, id2]);
    await expect(q("select jh_cancel_booking($1,$2)", [RENTER, id2])).rejects.toThrow(/CANCEL_AFTER_OTP/);
    await q("select jh_open_dispute($1,$2,'Owner took my code but kept the item')", [RENTER, id2]);
    await q("select jh_resolve_dispute($1,$2,0,true,'refund')", [ADMIN, id2]);
    expect(await bal(RENTER)).toBe(1000);
    expect(await bal(OWNER)).toBe(0);
  });

  it("a locked OTP no longer traps the money", async () => {
    const id = await book();
    for (let i = 0; i < 5; i++) await q("select jh_verify_handover_otp($1,$2,'0000')", [OWNER, id]);
    await q("select jh_reset_otp_attempts($1,$2)", [ADMIN, id]);
    expect((await q("select jh_verify_handover_otp($1,$2,'4821') v", [OWNER, id]))[0].v).toBe("OK");
  });

  it("owner can close without a return photo; on-time return has no fee", async () => {
    const id = await book();
    await handover(id);
    await q("select jh_settle_rental($1,$2)", [OWNER, id]);
    expect(await bal(RENTER)).toBe(891); // 1000 - rent 100 - fee 9
    expect(await available()).toBe(true);
  });

  it("refunds automatically after 48 hours, not before, and not during a dispute", async () => {
    const id = await book();
    await handover(id);
    await q("select jh_record_return($1,$2,'a')", [RENTER, id]);
    await q("select jh_auto_settle()");
    expect((await rental(id)).status).toBe("active");
    await q("update rentals set returned_at = now() - interval '49 hours' where id=$1", [id]);
    await expect(q("select jh_open_dispute($1,$2,'Too late to complain now')", [OWNER, id])).rejects.toThrow(/DISPUTE_NOT_ALLOWED/);
    await q("select jh_auto_settle($1)", [RENTER]);
    expect((await rental(id)).status).toBe("completed");
    expect(await bal(RENTER)).toBe(891);
  });

  it("admin splits the deposit; parties and non-admins can't decide", async () => {
    const id = await book();
    await handover(id);
    await q("select jh_record_return($1,$2,'a')", [RENTER, id]);
    await q("select jh_open_dispute($1,$2,'Lens came back scratched')", [OWNER, id]);
    await expect(q("select jh_settle_rental($1,$2)", [OWNER, id])).rejects.toThrow(/DISPUTE_OPEN/);
    await q("update rentals set returned_at = now() - interval '9 days' where id=$1", [id]);
    expect((await q("select jh_auto_settle() n"))[0].n).toBe(0);
    await expect(q("select jh_resolve_dispute($1,$2,60,false,'x')", [OWNER, id])).rejects.toThrow(/FORBIDDEN/);
    await expect(q("select jh_resolve_dispute($1,$2,101,false,'x')", [ADMIN, id])).rejects.toThrow(/INVALID_AMOUNT/);
    await q("select jh_resolve_dispute($1,$2,60,false,'scratch')", [ADMIN, id]);
    expect(await bal(OWNER)).toBe(160);
    expect(await bal(RENTER)).toBe(831);
  });
});

describe("late returns", () => {
  beforeEach(reset);

  it("grace of 3 hours, then one day's rent per started day, from the deposit", async () => {
    let id = await book();
    await handover(id);
    await late(id, 2);
    await q("select jh_settle_rental($1,$2)", [OWNER, id]);
    expect((await rental(id)).late_fee).toBe(0);

    await reset();
    id = await book();
    await handover(id);
    await late(id, 25);
    await q("select jh_settle_rental($1,$2)", [OWNER, id]);
    expect((await rental(id)).late_fee).toBe(100);
    expect(await bal(OWNER)).toBe(200);
    expect(await bal(RENTER)).toBe(791);
  });

  it("beyond the deposit it uses the wallet, then a due that blocks booking until paid; capped at 7 days", async () => {
    const id = await book();
    await handover(id);
    await q("select jh_wallet_debit($1,691)", [RENTER]); // leaves 100
    await late(id, 24 * 30);
    await expect(q("select jh_assert_can_book($1)", [RENTER])).rejects.toThrow(/OVERDUE_RENTAL/);
    await q("select jh_settle_rental($1,$2)", [OWNER, id]);
    expect((await rental(id)).late_fee).toBe(350);
    expect(await bal(RENTER)).toBe(0);
    expect(await bal(OWNER)).toBe(300);
    await q("select jh_wallet_credit($1,1000)", [RENTER]);
    await expect(book()).rejects.toThrow(/DUES_OUTSTANDING/);
    expect((await q("select jh_pay_dues($1) r", [RENTER]))[0].r).toBe(0);
    expect(await bal(OWNER)).toBe(450); // rent 100 + late fee 350
    await expect(book()).resolves.toBeTruthy();
  });

  it("owner can report 'not returned' only after 3 days", async () => {
    const id = await book();
    await handover(id);
    await late(id, 48);
    await expect(q("select jh_open_dispute($1,$2,'He never gave it back')", [OWNER, id])).rejects.toThrow(/DISPUTE_NOT_ALLOWED/);
    await late(id, 73);
    await q("select jh_open_dispute($1,$2,'He never gave it back')", [OWNER, id]);
    expect(await available()).toBe(false);
  });

  it("extra days: request, approve, pay — not once late", async () => {
    const id = await book();
    await handover(id);
    const before = (await rental(id)).expected_return_at as Date;
    await expect(q("select jh_extension($1,$2,'request',2)", [OWNER, id])).rejects.toThrow(/FORBIDDEN/);
    await q("select jh_extension($1,$2,'request',2)", [RENTER, id]);
    await expect(q("select jh_extension($1,$2,'pay')", [RENTER, id])).rejects.toThrow(/INVALID_STATE/);
    await q("select jh_extension($1,$2,'approve')", [OWNER, id]);
    await q("select jh_extension($1,$2,'pay')", [RENTER, id]);
    const r = await rental(id);
    expect((r.expected_return_at as Date).getTime() - before.getTime()).toBe(2 * 86400_000);
    expect(r).toMatchObject({ rental_days: 4, total_rent: 200, ext_status: null });
    expect(await bal(OWNER)).toBe(200);
    await late(id, 1);
    await expect(q("select jh_extension($1,$2,'request',1)", [RENTER, id])).rejects.toThrow(/ALREADY_LATE/);
  });
});

describe("booking by date", () => {
  beforeEach(reset);
  // Days from today, India time, as YYYY-MM-DD
  const day = async (n: number) => (await q("select (jh_today() + $1::int)::text d", [n]))[0].d as string;
  const bookFrom = async (n: number, days = 1, renter = RENTER) =>
    (await q("select id from jh_checkout($1,$2,$3,'wallet','4821','R',$4,$5::date)", [renter, ITEM, days, 50 * days + 109, await day(n)]))[0].id as string;
  const dates = async (id: string) => (await q("select (start_date - jh_today()) s, (end_date - jh_today()) e from rentals where id=$1", [id]))[0];
  /** Moves a booking so its first day is n days from today. */
  const shift = (id: string, n: number) =>
    q("update rentals set start_date = jh_today() + $2::int, end_date = jh_today() + $2::int + rental_days where id=$1", [id, n]);

  it("28 to 29 is one paid day; the days around it stay free", async () => {
    const id = await bookFrom(2);
    expect(await dates(id)).toEqual({ s: 2, e: 3 });
    expect(await available()).toBe(true); // still on the shelf until the handover
    await expect(bookFrom(3)).rejects.toThrow(/ITEM_UNAVAILABLE/);
    await expect(bookFrom(1)).rejects.toThrow(/ITEM_UNAVAILABLE/); // would come back on the 28th
    await bookFrom(0);
    await bookFrom(4);
    expect(await as("anon", null, "select (start_date - jh.t) s from jh_booked_ranges(), (select current_date t) jh")).toHaveLength(3);
  });

  it("refuses past days and days too far ahead", async () => {
    await expect(bookFrom(-1)).rejects.toThrow(/DATES_PASSED/);
    await expect(bookFrom(91)).rejects.toThrow(/INVALID_DATES/);
  });

  it("the code works only on the booked days, and the item is due at the end of the last one", async () => {
    const id = await bookFrom(2);
    expect((await q("select jh_verify_handover_otp($1,$2,'4821') v", [OWNER, id]))[0].v).toBe("TOO_EARLY");
    await shift(id, 0);
    await handover(id);
    expect(await available()).toBe(false);
    const [r] = await q("select to_char(expected_return_at at time zone 'Asia/Kolkata','HH24:MI') t, (expected_return_at at time zone 'Asia/Kolkata')::date - jh_today() d from rentals where id=$1", [id]);
    expect(r).toEqual({ t: "23:59", d: 1 });
    await q("select jh_record_return($1,$2,'a')", [RENTER, id]);
    expect(await available()).toBe(true);
  });

  it("a late item can't be handed to the next renter, who can still cancel for a full refund", async () => {
    const first = await book();
    await handover(first);
    const next = await bookFrom(4);
    await shift(first, -3);
    await shift(next, 0);
    await q("select jh_verify_handover_otp($1,$2,'4821')", [OWNER, next]);
    await expect(q("select jh_record_handover($1,$2,'b')", [OWNER, next])).rejects.toThrow(/ITEM_NOT_BACK/);
    await q("update rentals set otp_verified_at = null where id=$1", [next]);
    const before = await bal(RENTER);
    await q("select jh_cancel_booking($1,$2)", [RENTER, next]);
    expect(await bal(RENTER)).toBe(before + 159);
    expect(await available()).toBe(false);
  });

  it("nobody picked it up: full refund after the last day, once", async () => {
    const id = await bookFrom(0);
    await q("select jh_auto_settle()");
    expect((await rental(id)).status).toBe("active");
    await shift(id, -2);
    await q("select jh_auto_settle()");
    await q("select jh_auto_settle()");
    expect(await rental(id)).toMatchObject({ status: "cancelled", cancelled_by: null });
    expect(await bal(RENTER)).toBe(1000);
  });

  it("extra days can't run into the next booking", async () => {
    const id = await book();
    await handover(id);
    await bookFrom(4);
    await expect(q("select jh_extension($1,$2,'request',2)", [RENTER, id])).rejects.toThrow(/DAYS_TAKEN/);
    await q("select jh_extension($1,$2,'request',1)", [RENTER, id]);
    await q("select jh_extension($1,$2,'approve')", [OWNER, id]);
    await q("select jh_extension($1,$2,'pay')", [RENTER, id]);
    expect(await dates(id)).toEqual({ s: 0, e: 3 });
  });

  it("an offer keeps its dates, and lapses once they pass", async () => {
    const offer = async (n: number) => (await q(`insert into rentals (product_id,renter_id,owner_id,rental_days,offered_price,deposit,total_rent,total_amount,status,offer_status,start_date,end_date)
      values ($1,$2,$3,1,40,100,40,149,'pending_payment','accepted',jh_today()+$4::int,jh_today()+$4::int+1) returning id`, [ITEM, RENTER, OWNER, n]))[0].id as string;
    const id = await offer(5);
    await q("select jh_pay_offer($1,$2,'wallet','1',149)", [RENTER, id]);
    expect(await dates(id)).toEqual({ s: 5, e: 6 });
    const taken = await offer(6);
    await expect(q("select jh_pay_offer($1,$2,'wallet','1',149)", [RENTER, taken])).rejects.toThrow(/ITEM_UNAVAILABLE/);
    const past = await offer(-1);
    await expect(q("select jh_pay_offer($1,$2,'wallet','1',149)", [RENTER, past])).rejects.toThrow(/DATES_PASSED/);
    await q("select jh_auto_settle()");
    expect((await rental(past)).offer_status).toBe("expired");
    expect((await rental(taken)).offer_status).toBe("accepted");
  });

  it("the live app's call without a date still books from today", async () => {
    expect(await dates(await book())).toEqual({ s: 0, e: 2 });
  });
});

describe("handover meeting", () => {
  beforeEach(reset);
  const propose = (user: string, id: string, hours: number, place = "USICT library gate") =>
    q("select jh_meeting($1,$2,'propose',now() + make_interval(hours => $3::int),$4)", [user, id, hours, place]);
  const accept = (user: string, id: string) =>
    q("select jh_meeting($1,$2,'accept',(select meet_at from rentals where id=$2),(select meet_place from rentals where id=$2))", [user, id]);

  it("one suggests, only the other accepts, and a new suggestion needs a new yes", async () => {
    const id = await book(3, 259);
    await propose(RENTER, id, 24);
    await expect(accept(RENTER, id)).rejects.toThrow(/INVALID_STATE/);
    await expect(accept(ADMIN, id)).rejects.toThrow(/FORBIDDEN/);
    await expect(q("select jh_meeting($1,$2,'accept',now(),'Somewhere else')", [OWNER, id])).rejects.toThrow(/MEETING_CHANGED/);
    await accept(OWNER, id);
    expect((await rental(id)).meet_status).toBe("agreed");
    await propose(OWNER, id, 25, "Block C canteen");
    expect(await rental(id)).toMatchObject({ meet_status: "proposed", meet_by: OWNER, meet_place: "Block C canteen" });
  });

  it("must be a real place, in the future and on a booked day", async () => {
    const id = await book(3, 259);
    await expect(propose(RENTER, id, 24, " x ")).rejects.toThrow(/INVALID_PLACE/);
    await expect(propose(RENTER, id, -1)).rejects.toThrow(/INVALID_MEETING/);
    await expect(propose(RENTER, id, 24 * 6)).rejects.toThrow(/INVALID_MEETING/);
    await handover(id);
    await expect(propose(RENTER, id, 24)).rejects.toThrow(/INVALID_STATE/);
  });
});

describe("reviews and limits", () => {
  beforeEach(reset);
  const finish = async () => {
    const id = await book();
    await handover(id);
    await q("select jh_settle_rental($1,$2)", [OWNER, id]);
    return id;
  };
  const review = (user: string, id: string, stars: number, text = "") => q("select jh_add_review($1,$2,$3,$4)", [user, id, stars, text]);
  const ratings = async (id: string) => (await q("select * from jh_ratings(array[$1::uuid])", [id]))[0];
  /** Past renter reviews that are already visible. */
  const seed = (stars: number[]) => Promise.all(stars.map((s) =>
    q("insert into reviews (rental_id,reviewer_id,reviewee_id,role,stars,visible_at) values (gen_random_uuid(),$1,$2,'renter',$3,now())", [OWNER, RENTER, s])));
  const costly = () => q("update items set item_value=5000, deposit=1000 where id=$1", [ITEM]);
  const deposit = async () => (await q("select jh_booking_deposit($1,$2) d", [RENTER, ITEM]))[0].d;

  it("stay hidden until both are written", async () => {
    const id = await finish();
    await review(OWNER, id, 2, "Came back dirty");
    expect((await ratings(RENTER)).renter_reviews).toBe(0);
    expect(await as("authenticated", RENTER, "select id from reviews")).toHaveLength(0);
    expect(await as("authenticated", OWNER, "select id from reviews")).toHaveLength(1);
    await expect(review(OWNER, id, 5)).rejects.toThrow(/ALREADY_REVIEWED/);
    await review(RENTER, id, 5);
    expect(await ratings(RENTER)).toMatchObject({ renter_reviews: 1, renter_stars: "2.0" });
    expect(await ratings(OWNER)).toMatchObject({ owner_reviews: 1, owner_stars: "5.0" });
  });

  it("appear after 7 days if only one was written, and can't be written any more", async () => {
    const id = await finish();
    await q("update rentals set completed_at = now() - interval '6 days 23 hours' where id=$1", [id]);
    await review(OWNER, id, 4);
    await q("update reviews set visible_at = visible_at - interval '2 hours'");
    await q("update rentals set completed_at = now() - interval '8 days' where id=$1", [id]);
    expect((await ratings(RENTER)).renter_reviews).toBe(1);
    await expect(review(RENTER, id, 1)).rejects.toThrow(/REVIEW_CLOSED/);
  });

  it("only the two people of a finished rental can review", async () => {
    const id = await book();
    await expect(review(RENTER, id, 5)).rejects.toThrow(/INVALID_STATE/);
    await expect(review(ADMIN, id, 5)).rejects.toThrow(/FORBIDDEN/);
    await q("select jh_cancel_booking($1,$2)", [RENTER, id]);
    await expect(review(RENTER, id, 5)).rejects.toThrow(/INVALID_STATE/);
    await expect(review(RENTER, await finish(), 6)).rejects.toThrow(/INVALID_STARS/);
  });

  it("costly items: new renters pay the normal deposit, low-rated ones double, very low ones are refused", async () => {
    await costly();
    expect(await deposit()).toBe(1000);
    await seed([1, 1]);
    expect(await deposit()).toBe(1000); // fewer than 3 reviews
    await seed([5]);
    await expect(deposit()).rejects.toThrow(/TRUST_BLOCKED/); // 2.33
    await seed([5]);
    expect(await deposit()).toBe(2000); // 3.0
    await q("select jh_wallet_credit($1,2000)", [RENTER]);
    await expect(book(1, 1059)).rejects.toThrow(/PRICE_CHANGED/);
    await book(1, 2059);
    await seed([5, 5, 5]);
    expect(await deposit()).toBe(1000);
  });

  it("limits don't touch cheap items, hidden reviews don't count, and an admin can clear them", async () => {
    await seed([1, 1, 1]);
    expect(await deposit()).toBe(100);
    await costly();
    await expect(deposit()).rejects.toThrow(/TRUST_BLOCKED/);
    await q("update reviews set hidden = true");
    expect(await deposit()).toBe(1000);
    await q("update reviews set hidden = false");
    await expect(q("select jh_clear_limits($1,$2)", [OWNER, RENTER])).rejects.toThrow(/FORBIDDEN/);
    await q("select jh_clear_limits($1,$2)", [ADMIN, RENTER]);
    expect(await deposit()).toBe(1000);
  });

  it("two lost damage disputes block costly items and show on the record", async () => {
    for (let i = 0; i < 2; i++) {
      const id = await book(1, 159);
      await handover(id);
      await q("select jh_record_return($1,$2,'a')", [RENTER, id]);
      await q("select jh_open_dispute($1,$2,'Lens came back scratched')", [OWNER, id]);
      await q("select jh_resolve_dispute($1,$2,10,false,'scratch')", [ADMIN, id]);
    }
    await costly();
    await expect(deposit()).rejects.toThrow(/TRUST_BLOCKED/);
    expect(await ratings(RENTER)).toMatchObject({ lost_disputes: 2, late_returns: 0, unpaid_fees: false });
  });

  it("browsers can't write reviews or call the review functions", async () => {
    await expect(as("authenticated", RENTER, "delete from reviews")).rejects.toThrow(/permission denied/);
    await expect(as("authenticated", RENTER, "select jh_trust_level($1)", [OWNER])).rejects.toThrow(/permission denied/);
    await expect(as("authenticated", RENTER, "select user_id from trust_overrides")).rejects.toThrow(/permission denied/);
  });
});

describe("payments", () => {
  beforeEach(reset);
  const pay = (paise: number, ctx: object) =>
    q("insert into payments (user_id,kind,order_id,amount_paise,context) values ($1,'checkout','o1',$2,$3)", [RENTER, paise, JSON.stringify(ctx)]);
  const fin = async (paise: number) => (await q("select jh_finalize_payment('o1','p1',$1,'4821') r", [paise]))[0].r as Row;

  it("raising the price after payment starts refunds the payer instead of creating money", async () => {
    await pay(15900, { itemId: ITEM, days: 1 });
    await q(`update items set "dailyRent"=100000, deposit=100 where id=$1`, [ITEM]);
    expect(await fin(15900)).toMatchObject({ status: "finalize_failed", errorCode: "PRICE_CHANGED" });
    expect(await bal(RENTER)).toBe(1159);
    expect(await bal(OWNER)).toBe(0);
  });

  it("books once, rejects a wrong amount, and is idempotent", async () => {
    await pay(15900, { itemId: ITEM, days: 1 });
    await expect(fin(100)).rejects.toThrow(/PAYMENT_MISMATCH/);
    expect(await fin(15900)).toMatchObject({ status: "paid" });
    expect(await fin(15900)).toMatchObject({ alreadyProcessed: true });
    expect((await q("select count(*)::int c from rentals"))[0].c).toBe(1);
  });

  it("an online payment books the chosen day", async () => {
    const [{ d }] = await q("select (jh_today()+5)::text d");
    await pay(15900, { itemId: ITEM, days: 1, startDate: d });
    expect(await fin(15900)).toMatchObject({ status: "paid" });
    expect((await q("select start_date::text s from rentals"))[0].s).toBe(d);
  });

  it("the ledger always explains the balance", async () => {
    const id = await book();
    await handover(id);
    await q("select jh_settle_rental($1,$2)", [OWNER, id]);
    const [r] = await q("select sum(amount)::int s from wallet_transactions where user_id=$1", [RENTER]);
    expect(1000 + Number(r.s)).toBe(await bal(RENTER));
  });

  it("withdrawals hold the money once and return it if rejected", async () => {
    await q("select jh_request_withdrawal($1,300,'renter@okicici')", [RENTER]);
    expect(await bal(RENTER)).toBe(700);
    await expect(q("select jh_request_withdrawal($1,300,'renter@okicici')", [RENTER])).rejects.toThrow(/WITHDRAWAL_PENDING/);
    const id = (await q("select id from withdrawals"))[0].id;
    await expect(q("select jh_process_withdrawal($1,$2,true,'')", [ADMIN, id])).rejects.toThrow(/REFERENCE_REQUIRED/);
    await q("select jh_process_withdrawal($1,$2,false,'wrong UPI')", [ADMIN, id]);
    expect(await bal(RENTER)).toBe(1000);
  });
});

describe("offers and listings", () => {
  beforeEach(reset);
  it("accepted offers expire after 24 hours", async () => {
    const id = (await q(`insert into rentals (product_id,renter_id,owner_id,rental_days,offered_price,deposit,total_rent,total_amount,status,offer_status,updated_at)
      values ($1,$2,$3,2,40,100,80,189,'pending_payment','accepted',now()-interval '25 hours') returning id`, [ITEM, RENTER, OWNER]))[0].id;
    await expect(q("select jh_pay_offer($1,$2,'wallet','1')", [RENTER, id])).rejects.toThrow(/OFFER_EXPIRED/);
    await q("select jh_auto_settle()");
    expect(await rental(id as string)).toMatchObject({ status: "cancelled", offer_status: "expired" });
  });
  it("listings with history can be removed, but not while rented", async () => {
    const id = await book();
    await expect(q("select jh_archive_item($1,$2)", [OWNER, ITEM])).rejects.toThrow(/ITEM_RENTED/);
    await q("select jh_cancel_booking($1,$2)", [OWNER, id]);
    await expect(q("select jh_archive_item($1,$2)", [RENTER, ITEM])).rejects.toThrow(/FORBIDDEN/);
    await q("select jh_archive_item($1,$2)", [OWNER, ITEM]);
    expect(await as("anon", null, "select id from items")).toHaveLength(0);
  });
  it("costly items need a real deposit", async () => {
    await expect(q("update items set item_value=20000 where id=$1", [ITEM])).rejects.toThrow(/DEPOSIT_TOO_LOW/);
    await q("update items set item_value=20000, deposit=4000 where id=$1", [ITEM]);
  });
});

describe("browser access", () => {
  beforeEach(reset);
  it("owner email stays private and listings are read-only", async () => {
    await expect(as("anon", null, "select owner from items")).rejects.toThrow(/permission denied/);
    await expect(as("authenticated", OWNER, `update items set "dailyRent"=1`)).rejects.toThrow(/permission denied/);
  });
  it("messages can't be spoofed or flooded", async () => {
    const send = "insert into messages (text,sender_id,receiver_id) ";
    await expect(as("authenticated", RENTER, `insert into messages (text,sender_id,receiver_id,sender_name) values ('x',$1,$2,'Support')`, [RENTER, OWNER])).rejects.toThrow(/permission denied/);
    await as("authenticated", RENTER, `${send} values ('hi',$1,$2)`, [RENTER, OWNER]);
    expect((await q("select sender_name from messages"))[0].sender_name).toBe("Renter");
    await expect(as("authenticated", RENTER, `${send} select 's',$1,$2 from generate_series(1,100)`, [RENTER, OWNER])).rejects.toThrow(/RATE_LIMITED/);
  });
  it("money functions and other people's records are out of reach", async () => {
    await expect(as("authenticated", RENTER, "select jh_wallet_apply($1,1000,'x')", [RENTER])).rejects.toThrow(/permission denied/);
    await expect(as("authenticated", RENTER, "select jh_resolve_dispute($1,$1,0,true,'x')", [ADMIN])).rejects.toThrow(/permission denied/);
    await q("select jh_request_withdrawal($1,300,'renter@okicici')", [RENTER]);
    expect(await as("authenticated", OWNER, "select id from withdrawals")).toHaveLength(0);
    expect(await as("authenticated", OWNER, "select id from wallet_transactions")).toHaveLength(0);
  });
  it("shared rate limit counts across calls", async () => {
    const hit = async () => (await q("select jh_rate_limit('k',2,3600) ok"))[0].ok;
    expect([await hit(), await hit(), await hit()]).toEqual([true, true, false]);
  });
});

describe("launch reset of test money", () => {
  const RESET = read("supabase/launch/reset_test_money.sql");
  const run = () => db.exec(RESET).catch(async (e) => { await db.exec("rollback"); throw e; });
  beforeEach(reset);

  it("refuses while a rental is running, and changes nothing", async () => {
    await book();
    const before = await bal(RENTER);
    await expect(run()).rejects.toThrow(/active rental/);
    expect(await bal(RENTER)).toBe(before);
  });

  it("refuses once anyone has withdrawn money", async () => {
    await q("select jh_request_withdrawal($1,100,'riya@okaxis')", [RENTER]);
    await expect(run()).rejects.toThrow(/real money/);
    expect(await bal(RENTER)).toBe(900);
  });

  it("empties every wallet and records it", async () => {
    await run();
    expect((await q("select count(*)::int c from profiles where wallet_balance <> 0"))[0].c).toBe(0);
    expect(await q("select amount::int a, kind from wallet_transactions where user_id=$1", [RENTER])).toEqual([{ a: -1000, kind: "adjustment" }]);
  });
});
