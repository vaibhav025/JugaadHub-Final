// Applies supabase/migrations/*security_hardening.sql to an in-process Postgres (PGlite) on top of a
// stub of the production schema, then exercises the money/escrow functions and the RLS rules.
// No network; never touches the real database.
import { beforeAll, describe, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "fs";
import path from "path";

const root = path.resolve(__dirname, "../..");
const stub = readFileSync(path.join(root, "tests/db/schema-stub.sql"), "utf8");
const migration = readFileSync(path.join(root, "supabase/migrations/20261015000000_security_hardening.sql"), "utf8");

const OWNER = "11111111-1111-4111-8111-111111111111";
const RENTER = "22222222-2222-4222-8222-222222222222";
const OTHER = "33333333-3333-4333-8333-333333333333";
const ITEM = "55555555-5555-4555-8555-555555555555";

let db: PGlite;

/** Runs SQL as a Supabase API role with the given user's JWT claims (like PostgREST does). */
async function as<T = Record<string, unknown>>(role: "anon" | "authenticated", userId: string | null, sql: string, params: unknown[] = []) {
  const email = userId === OTHER ? "other@std.ggsipu.ac.in" : userId === OWNER ? "owner@std.ggsipu.ac.in" : "renter@std.ggsipu.ac.in";
  return db.transaction(async (tx) => {
    await tx.query(`select set_config('request.jwt.claim.sub', $1, true), set_config('request.jwt.claims', $2, true)`, [
      userId ?? "",
      userId ? JSON.stringify({ sub: userId, email }) : "",
    ]);
    await tx.exec(`set local role ${role}`);
    return (await tx.query<T>(sql, params)).rows;
  });
}

const balance = async (id: string) =>
  Number((await db.query<{ b: string }>("select wallet_balance as b from profiles where id = $1", [id])).rows[0].b);

beforeAll(async () => {
  db = new PGlite();
  await db.exec(stub);
  await db.exec(migration);
}, 60_000);

async function seed({ renterBalance = 1000, deposit = 100, rent = 50 } = {}) {
  await db.exec(`
    delete from rentals; delete from items; delete from profiles; delete from auth.users;
    insert into auth.users (id, email) values
      ('${OWNER}', 'owner@std.ggsipu.ac.in'), ('${RENTER}', 'renter@std.ggsipu.ac.in'), ('${OTHER}', 'other@std.ggsipu.ac.in');
    insert into profiles (id, email, full_name, wallet_balance) values
      ('${OWNER}', 'owner@std.ggsipu.ac.in', 'Owner', 0),
      ('${RENTER}', 'renter@std.ggsipu.ac.in', 'Renter', ${renterBalance}),
      ('${OTHER}', 'other@std.ggsipu.ac.in', 'Other', 500);
    insert into items (id, title, category, "dailyRent", deposit, owner, owner_id, owner_name, max_days, is_available)
      values ('${ITEM}', 'DSLR', 'Videography', ${rent}, ${deposit}, 'owner@std.ggsipu.ac.in', '${OWNER}', 'Owner', 5, true);
  `);
}

describe("migration", () => {
  it("applies cleanly on the production-shaped schema and is idempotent", async () => {
    await expect(db.exec(migration)).resolves.toBeDefined();
  });
});

describe("jh_checkout (wallet booking)", () => {
  it("debits renter, credits owner the rent, holds the deposit, books the item — atomically", async () => {
    await seed();
    const [r] = (await db.query<{ id: string; total_amount: number; total_rent: number; status: string }>(
      `select * from jh_checkout($1, $2, 2, 'wallet', '4821', 'Renter')`, [RENTER, ITEM])).rows;
    expect(r).toMatchObject({ total_rent: 100, total_amount: 209, status: "active" });
    expect(await balance(RENTER)).toBe(1000 - 209);
    expect(await balance(OWNER)).toBe(100); // rent only; deposit (100) + fee (9) are held
    const item = (await db.query<{ is_available: boolean; rentals_count: number }>(`select is_available, rentals_count from items where id = $1`, [ITEM])).rows[0];
    expect(item).toEqual({ is_available: false, rentals_count: 1 });
  });

  it("refuses to double-book an item", async () => {
    await expect(db.query(`select jh_checkout($1, $2, 1, 'wallet', '1111', 'x')`, [OTHER, ITEM])).rejects.toThrow(/ITEM_UNAVAILABLE/);
  });

  it("insufficient balance rolls everything back", async () => {
    await seed({ renterBalance: 50 });
    await expect(db.query(`select jh_checkout($1, $2, 1, 'wallet', '1111', 'x')`, [RENTER, ITEM])).rejects.toThrow(/INSUFFICIENT_BALANCE/);
    expect(await balance(RENTER)).toBe(50);
    expect(await balance(OWNER)).toBe(0);
    expect((await db.query(`select 1 from rentals`)).rows).toHaveLength(0);
    expect((await db.query<{ a: boolean }>(`select is_available as a from items where id = $1`, [ITEM])).rows[0].a).toBe(true);
  });

  it("rejects renting your own item and out-of-range days", async () => {
    await seed();
    await expect(db.query(`select jh_checkout($1, $2, 1, 'wallet', '1', 'x')`, [OWNER, ITEM])).rejects.toThrow(/OWN_ITEM/);
    await expect(db.query(`select jh_checkout($1, $2, 6, 'wallet', '1', 'x')`, [RENTER, ITEM])).rejects.toThrow(/INVALID_DAYS/);
  });

  it("Razorpay bookings don't touch the renter's wallet", async () => {
    await seed({ renterBalance: 0 });
    await db.query(`select jh_checkout($1, $2, 1, 'razorpay', '1234', 'x')`, [RENTER, ITEM]);
    expect(await balance(RENTER)).toBe(0);
    expect(await balance(OWNER)).toBe(50);
  });
});

describe("handover OTP + settlement", () => {
  let rentalId: string;
  it("locks after 5 wrong OTPs, only for the owner", async () => {
    await seed();
    rentalId = (await db.query<{ id: string }>(`select id from jh_checkout($1, $2, 1, 'wallet', '4821', 'x')`, [RENTER, ITEM])).rows[0].id;
    const verify = async (who: string, otp: string) =>
      (await db.query<{ r: string }>(`select jh_verify_handover_otp($1, $2, $3) as r`, [who, rentalId, otp])).rows[0].r;
    expect(await verify(RENTER, "4821")).toBe("FORBIDDEN");
    for (let i = 0; i < 4; i++) expect(await verify(OWNER, "0000")).toBe("MISMATCH");
    expect(await verify(OWNER, "0000")).toBe("LOCKED");
    expect(await verify(OWNER, "4821")).toBe("LOCKED");
  });

  it("accepts the right OTP and settlement refunds the deposit to the renter's wallet", async () => {
    await seed();
    rentalId = (await db.query<{ id: string }>(`select id from jh_checkout($1, $2, 1, 'wallet', '4821', 'x')`, [RENTER, ITEM])).rows[0].id;
    expect((await db.query<{ r: string }>(`select jh_verify_handover_otp($1, $2, '4821') as r`, [OWNER, rentalId])).rows[0].r).toBe("OK");

    await expect(db.query(`select jh_settle_rental($1, $2)`, [OWNER, rentalId])).rejects.toThrow(/PROOFS_MISSING/);
    await db.query(`update rentals set before_image = 'b', after_image = 'a' where id = $1`, [rentalId]);
    await expect(db.query(`select jh_settle_rental($1, $2)`, [RENTER, rentalId])).rejects.toThrow(/FORBIDDEN/);

    const before = await balance(RENTER);
    await db.query(`select jh_settle_rental($1, $2)`, [OWNER, rentalId]);
    expect(await balance(RENTER)).toBe(before + 100);
    expect((await db.query<{ a: boolean }>(`select is_available as a from items where id = $1`, [ITEM])).rows[0].a).toBe(true);
    await expect(db.query(`select jh_settle_rental($1, $2)`, [OWNER, rentalId])).rejects.toThrow(/INVALID_STATE/); // no double refund
  });
});

describe("jh_pay_offer", () => {
  it("charges the agreed price only after acceptance", async () => {
    await seed();
    const id = (await db.query<{ id: string }>(
      `insert into rentals (product_id, renter_id, owner_id, rental_days, offered_price, deposit, status, offer_status)
       values ($1, $2, $3, 2, 40, 100, 'pending', 'pending') returning id`, [ITEM, RENTER, OWNER])).rows[0].id;
    await expect(db.query(`select jh_pay_offer($1, $2, 'wallet', '1')`, [RENTER, id])).rejects.toThrow(/INVALID_STATE/);
    await db.query(`update rentals set offer_status = 'accepted', status = 'pending_payment' where id = $1`, [id]);
    await expect(db.query(`select jh_pay_offer($1, $2, 'wallet', '1')`, [OTHER, id])).rejects.toThrow(/FORBIDDEN/);
    await db.query(`select jh_pay_offer($1, $2, 'wallet', '7777')`, [RENTER, id]);
    expect(await balance(RENTER)).toBe(1000 - (80 + 100 + 9));
    expect(await balance(OWNER)).toBe(80);
  });
});

describe("row level security & grants (as the browser would run)", () => {
  it("anonymous visitors can't read profiles, rentals, messages or login logs", async () => {
    await seed();
    for (const t of ["profiles", "rentals", "messages", "logins"]) {
      await expect(as("anon", null, `select id from ${t} limit 1`)).rejects.toThrow(/permission denied/);
    }
  });

  it("anonymous visitors can browse listings but never see owner emails", async () => {
    const rows = await as("anon", null, `select id, title, "dailyRent" from items`);
    expect(rows.length).toBe(1);
    await expect(as("anon", null, `select owner from items`)).rejects.toThrow(/permission denied/);
  });

  it("nobody but the server can execute wallet functions", async () => {
    await expect(as("anon", null, `select add_to_wallet($1, 1000)`, [RENTER])).rejects.toThrow(/permission denied/);
    await expect(as("authenticated", RENTER, `select add_to_wallet($1, 1000)`, [RENTER])).rejects.toThrow(/permission denied/);
    await expect(as("authenticated", RENTER, `select jh_wallet_credit($1, 1000)`, [RENTER])).rejects.toThrow(/permission denied/);
    await expect(as("authenticated", RENTER, `select jh_checkout($1, $2, 1, 'wallet', '1', 'x')`, [RENTER, ITEM])).rejects.toThrow(/permission denied/);
  });

  it("users can't change their own balance, role or verified badge", async () => {
    await expect(as("authenticated", RENTER, `update profiles set wallet_balance = 99999 where id = $1`, [RENTER])).rejects.toThrow(/permission denied/);
    await expect(as("authenticated", RENTER, `update profiles set role = 'admin' where id = $1`, [RENTER])).rejects.toThrow(/permission denied/);
    await expect(as("authenticated", RENTER, `update profiles set is_verified = true where id = $1`, [RENTER])).rejects.toThrow(/permission denied/);
    expect(await balance(RENTER)).toBe(1000);
  });

  it("users read their own balance only through jh_my_wallet_balance", async () => {
    await expect(as("authenticated", RENTER, `select wallet_balance from profiles`)).rejects.toThrow(/permission denied/);
    const [r] = await as<{ b: string }>("authenticated", RENTER, `select jh_my_wallet_balance() as b`);
    expect(Number(r.b)).toBe(1000);
  });

  it("rentals are visible to the two parties only, and the OTP column never", async () => {
    await db.query(`select jh_checkout($1, $2, 1, 'wallet', '4821', 'x')`, [RENTER, ITEM]);
    expect(await as("authenticated", RENTER, `select id from rentals`)).toHaveLength(1);
    expect(await as("authenticated", OWNER, `select id from rentals`)).toHaveLength(1);
    expect(await as("authenticated", OTHER, `select id from rentals`)).toHaveLength(0);
    await expect(as("authenticated", OWNER, `select otp from rentals`)).rejects.toThrow(/permission denied/);
    await expect(as("authenticated", RENTER, `update rentals set status = 'completed'`)).rejects.toThrow(/permission denied/);
    await expect(as("authenticated", RENTER, `insert into rentals (product_id, renter_id, status) values ($1, $2, 'active')`, [ITEM, RENTER])).rejects.toThrow(/permission denied/);
  });

  it("only the renter can re-read their OTP", async () => {
    const id = (await db.query<{ id: string }>(`select id from rentals limit 1`)).rows[0].id;
    expect((await as<{ o: string }>("authenticated", RENTER, `select jh_my_rental_otp($1) as o`, [id]))[0].o).toBe("4821");
    expect((await as<{ o: string | null }>("authenticated", OWNER, `select jh_my_rental_otp($1) as o`, [id]))[0].o).toBeNull();
  });

  it("listing owners can't flip availability or rental counters themselves", async () => {
    await expect(as("authenticated", OWNER, `update items set is_available = true where id = $1`, [ITEM])).rejects.toThrow(/permission denied/);
    await as("authenticated", OWNER, `update items set title = 'DSLR Kit' where id = $1`, [ITEM]);
    expect((await db.query<{ t: string }>(`select title as t from items`)).rows[0].t).toBe("DSLR Kit");
    // Someone else's listing: silently no rows
    await as("authenticated", OTHER, `update items set title = 'hacked' where id = $1`, [ITEM]);
    expect((await db.query<{ t: string }>(`select title as t from items`)).rows[0].t).toBe("DSLR Kit");
  });

  it("listings can't be deleted while rented, and never by non-owners", async () => {
    await as("authenticated", OWNER, `delete from items where id = $1`, [ITEM]);
    expect((await db.query(`select 1 from items`)).rows).toHaveLength(1);
  });

  it("messages: send as yourself only, read only your own conversations", async () => {
    await as("authenticated", RENTER, `insert into messages (text, sender_id, receiver_id, sender_name) values ('hi', $1, $2, 'R')`, [RENTER, OWNER]);
    await expect(
      as("authenticated", RENTER, `insert into messages (text, sender_id, receiver_id, sender_name) values ('spoof', $1, $2, 'O')`, [OWNER, RENTER])
    ).rejects.toThrow(/row-level security/);
    expect(await as("authenticated", OWNER, `select id from messages`)).toHaveLength(1);
    expect(await as("authenticated", OTHER, `select id from messages`)).toHaveLength(0);
  });

  it("only campus emails can be created in auth.users", async () => {
    await expect(db.query(`insert into auth.users (id, email) values (gen_random_uuid(), 'someone@gmail.com')`)).rejects.toThrow(/std\.ggsipu\.ac\.in/);
    await db.query(`insert into auth.users (id, email) values (gen_random_uuid(), 'new.student@std.ggsipu.ac.in')`);
  });

  it("public catalogue badges reveal state only, not parties", async () => {
    const rows = await as<Record<string, unknown>>("anon", null, `select * from jh_active_rental_states()`);
    expect(rows.length).toBe(1);
    expect(Object.keys(rows[0]).sort()).toEqual(["handed_over", "item_id", "overdue"]);
  });

  it("storage: the old open upload policy for proof photos is removed", async () => {
    const rows = (await db.query(`select policyname from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname ilike '%handover%'`)).rows;
    expect(rows).toHaveLength(0);
    const b = (await db.query<{ l: string }>(`select file_size_limit as l from storage.buckets where id = 'handover_images'`)).rows[0];
    expect(Number(b.l)).toBe(5242880);
  });
});
