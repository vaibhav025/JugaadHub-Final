// The standalone campus-only migration must work on its own (before the larger hardening migration).
import { describe, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "fs";
import path from "path";

const root = path.resolve(__dirname, "../..");
const read = (p: string) => readFileSync(path.join(root, p), "utf8");

describe("campus-only sign-ups migration", () => {
  it("blocks new personal accounts (incl. Google), allows campus ones, leaves existing rows alone", async () => {
    const db = new PGlite();
    await db.exec(read("tests/db/schema-stub.sql"));
    // A personal account that already exists before the rule
    await db.query(`insert into auth.users (id, email) values (gen_random_uuid(), 'old.personal@gmail.com')`);

    await db.exec(read("supabase/migrations/20261014235900_campus_only_signups.sql"));

    await expect(db.query(`insert into auth.users (id, email) values (gen_random_uuid(), 'someone@gmail.com')`)).rejects.toThrow(/std\.ggsipu\.ac\.in/);
    await expect(db.query(`insert into auth.users (id, email) values (gen_random_uuid(), 'x@std.ggsipu.ac.in.evil.com')`)).rejects.toThrow();
    await db.query(`insert into auth.users (id, email) values (gen_random_uuid(), 'New.Student@STD.GGSIPU.AC.IN')`);
    // Switching a campus account to a personal email is blocked too
    await expect(db.query(`update auth.users set email = 'me@gmail.com' where email ilike 'new.student%'`)).rejects.toThrow();
    // Existing personal account untouched (it's banned separately, by choice)
    expect((await db.query(`select 1 from auth.users where email = 'old.personal@gmail.com'`)).rows).toHaveLength(1);

    // Applying the big migration afterwards still works (idempotent with this one)
    await db.exec(read("supabase/migrations/20261015000000_security_hardening.sql"));
    await expect(db.query(`insert into auth.users (id, email) values (gen_random_uuid(), 'again@gmail.com')`)).rejects.toThrow();
  }, 60_000);
});
