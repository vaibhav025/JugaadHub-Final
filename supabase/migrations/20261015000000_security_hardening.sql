-- ════════════════════════════════════════════════════════════════════════════
-- JugaadHub — security hardening migration
--
-- STATUS: NOT APPLIED. Review, then apply to a staging project first.
-- It must be deployed TOGETHER with the application code from the same commit:
-- the app now performs payments/escrow through server routes that call the
-- functions defined here, and the old client-side writes will stop working.
--
-- What it fixes (verified against production on 2026-10-15 with read-only probes):
--   • Anonymous visitors could read every profile (emails, wallet balances),
--     every rental (incl. handover OTPs), every private message and every
--     login record (email, IP, user agent).
--   • Anonymous visitors could execute add_to_wallet (credit any account).
--   • Clients wrote wallet balances, rental amounts/statuses and item
--     availability directly.
--
-- Data safety: no rows are deleted or rewritten. Existing RLS policies on the
-- affected tables are dropped and replaced. New CHECK constraints are NOT VALID
-- (enforced for new writes only). Everything is idempotent.
-- ════════════════════════════════════════════════════════════════════════════

begin;

-- ─── 0. New columns ─────────────────────────────────────────────────────────
alter table public.rentals add column if not exists otp_attempts integer not null default 0;
alter table public.rentals add column if not exists otp_verified_at timestamptz;
alter table public.rentals add column if not exists completed_at timestamptz;

-- Server-verified payments (Razorpay orders). Enables idempotency + reconciliation.
create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  kind text not null check (kind in ('checkout', 'offer', 'topup')),
  order_id text not null unique,
  payment_id text unique,
  amount_paise integer not null check (amount_paise > 0),
  currency text not null default 'INR',
  status text not null default 'created' check (status in ('created', 'paid', 'failed', 'finalize_failed')),
  context jsonb not null default '{}'::jsonb,
  rental_id uuid,
  error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Privacy requests (data export / account deletion) — handled by the grievance officer.
create table if not exists public.data_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  email text,
  kind text not null check (kind in ('deletion', 'correction', 'other')),
  details text,
  status text not null default 'open' check (status in ('open', 'in_progress', 'closed', 'rejected')),
  created_at timestamptz not null default now()
);

-- ─── 1. Integrity constraints (new writes only) ─────────────────────────────
do $$ begin
  alter table public.items add constraint items_rent_positive check ("dailyRent" > 0 and "dailyRent" <= 100000) not valid;
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.items add constraint items_deposit_bounds check (deposit >= 0 and deposit <= "dailyRent" * 20) not valid;
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.items add constraint items_max_days_bounds check (max_days is null or (max_days between 1 and 60)) not valid;
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.items add constraint items_title_len check (char_length(title) between 1 and 120) not valid;
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.items add constraint items_description_len check (description is null or char_length(description) <= 2000) not valid;
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.profiles add constraint profiles_wallet_non_negative check (wallet_balance is null or wallet_balance >= 0) not valid;
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.messages add constraint messages_text_len check (char_length(text) between 1 and 4000) not valid;
exception when duplicate_object then null; end $$;

-- ─── 2. Helpers ─────────────────────────────────────────────────────────────
create or replace function public.jh_allowed_email(p_email text)
returns boolean language sql immutable as $$
  select coalesce(lower(p_email) like '%@std.ggsipu.ac.in', false)
$$;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin')
$$;

-- Campus-only sign-ups, enforced in the database (covers email/password AND OAuth).
create or replace function public.jh_enforce_campus_email()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not public.jh_allowed_email(new.email) then
    raise exception 'Only @std.ggsipu.ac.in accounts can register' using errcode = 'P0001';
  end if;
  return new;
end $$;

drop trigger if exists jh_enforce_campus_email on auth.users;
create trigger jh_enforce_campus_email
  before insert or update of email on auth.users
  for each row execute function public.jh_enforce_campus_email();

-- ─── 3. Row Level Security ──────────────────────────────────────────────────
-- Drop every existing policy on the tables we manage, then recreate a known set.
do $$
declare r record;
begin
  for r in
    select schemaname, tablename, policyname from pg_policies
    where schemaname = 'public'
      and tablename in ('profiles','items','rentals','messages','logins','notifications','products','chat_messages','payments','data_requests')
  loop
    execute format('drop policy if exists %I on %I.%I', r.policyname, r.schemaname, r.tablename);
  end loop;
end $$;

alter table public.profiles      enable row level security;
alter table public.items         enable row level security;
alter table public.rentals       enable row level security;
alter table public.messages      enable row level security;
alter table public.logins        enable row level security;
alter table public.notifications enable row level security;
alter table public.products      enable row level security;
alter table public.chat_messages enable row level security;
alter table public.payments      enable row level security;
alter table public.data_requests enable row level security;

-- Column-level privileges: start from nothing, grant only what the app needs.
revoke all on public.profiles, public.items, public.rentals, public.messages, public.logins,
              public.notifications, public.products, public.chat_messages,
              public.payments, public.data_requests
  from anon, authenticated;

-- profiles: signed-in users see public fields of everyone; private fields via RPC only.
grant select (id, full_name, is_verified, role, created_at) on public.profiles to authenticated;
grant update (full_name, phone) on public.profiles to authenticated;
create policy profiles_read on public.profiles for select to authenticated using (true);
create policy profiles_update_own on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- items: public catalogue (owner email column NOT exposed); owners manage their listings.
grant select (id, created_at, title, category, "dailyRent", deposit, owner_id, owner_name, image,
              rating, reviews, description, rentals_count, max_days, is_available, rented_until,
              last_rental_days)
  on public.items to anon, authenticated;
grant insert (title, category, "dailyRent", deposit, owner, owner_id, owner_name, image, description, max_days)
  on public.items to authenticated;
grant update (title, category, "dailyRent", deposit, image, description, max_days) on public.items to authenticated;
grant delete on public.items to authenticated;
create policy items_read on public.items for select to anon, authenticated using (true);
create policy items_insert_own on public.items for insert to authenticated
  with check (owner_id = auth.uid()::text and public.jh_allowed_email(auth.jwt() ->> 'email'));
create policy items_update_own on public.items for update to authenticated
  using (owner_id = auth.uid()::text) with check (owner_id = auth.uid()::text);
create policy items_delete_own on public.items for delete to authenticated
  using (
    (owner_id = auth.uid()::text or public.is_admin())
    and not exists (select 1 from public.rentals r where r.product_id = items.id and r.status in ('active', 'pending_payment'))
  );

-- rentals: only the two parties (and admins) can read; OTP column is never readable.
-- All writes go through server routes using the service role.
grant select (id, product_id, renter_id, owner_id, rental_days, total_rent, deposit, total_amount, status,
              created_at, updated_at, platform_fee, renter_name, before_image, after_image, payment_method,
              offered_price, offer_status, started_at, expected_return_at, product_name,
              otp_verified_at, completed_at)
  on public.rentals to authenticated;
create policy rentals_read_parties on public.rentals for select to authenticated
  using (renter_id = auth.uid() or owner_id = auth.uid() or public.is_admin());

-- messages: private between sender and receiver.
grant select, insert on public.messages to authenticated;
grant update (is_read) on public.messages to authenticated;
create policy messages_read_own on public.messages for select to authenticated
  using (sender_id = auth.uid()::text or receiver_id = auth.uid()::text);
create policy messages_insert_as_self on public.messages for insert to authenticated
  with check (sender_id = auth.uid()::text and receiver_id <> auth.uid()::text);
create policy messages_mark_read on public.messages for update to authenticated
  using (receiver_id = auth.uid()::text) with check (receiver_id = auth.uid()::text);

-- notifications: own rows only.
grant select on public.notifications to authenticated;
grant update (is_read) on public.notifications to authenticated;
create policy notifications_own on public.notifications for select to authenticated using (user_id = auth.uid());
create policy notifications_mark_read on public.notifications for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- payments: users may read their own payment records.
grant select (id, kind, order_id, payment_id, amount_paise, currency, status, rental_id, created_at) on public.payments to authenticated;
create policy payments_own on public.payments for select to authenticated using (user_id = auth.uid());

-- data_requests: users may read their own requests (created via server route).
grant select (id, kind, status, created_at) on public.data_requests to authenticated;
create policy data_requests_own on public.data_requests for select to authenticated using (user_id = auth.uid());

-- logins, products, chat_messages: RLS on, no policies → server (service role) only.

-- ─── 4. Lock down pre-existing RPCs ─────────────────────────────────────────
do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname in ('add_to_wallet', 'generate_otp', 'check_deposit_limit')
  loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.sig);
    execute format('grant execute on function %s to service_role', f.sig);
  end loop;
end $$;

-- ─── 5. Money & escrow functions (service role only) ────────────────────────
-- All run in one transaction each, lock the rows they touch, and compute every
-- amount from database values — never from client input.

create or replace function public.jh_wallet_credit(p_user uuid, p_amount numeric)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_amount is null or p_amount < 0 then raise exception 'INVALID_AMOUNT'; end if;
  update public.profiles set wallet_balance = coalesce(wallet_balance, 0) + p_amount where id = p_user;
  if not found then
    -- Some accounts have no profile row yet: create it from auth.users.
    insert into public.profiles (id, email, wallet_balance)
    select u.id, u.email, p_amount from auth.users u where u.id = p_user;
    if not found then raise exception 'PROFILE_NOT_FOUND'; end if;
  end if;
end $$;

create or replace function public.jh_wallet_debit(p_user uuid, p_amount numeric)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_amount is null or p_amount <= 0 then raise exception 'INVALID_AMOUNT'; end if;
  update public.profiles set wallet_balance = wallet_balance - p_amount
   where id = p_user and coalesce(wallet_balance, 0) >= p_amount;
  if not found then raise exception 'INSUFFICIENT_BALANCE'; end if;
end $$;

-- Direct booking at the listed price.
create or replace function public.jh_checkout(p_renter uuid, p_item uuid, p_days integer, p_method text, p_otp text, p_renter_name text)
returns public.rentals language plpgsql security definer set search_path = public as $$
declare
  v_item public.items;
  v_rent numeric; v_total numeric; v_fee integer := 9;
  v_rental public.rentals;
begin
  if p_method not in ('wallet', 'razorpay') then raise exception 'INVALID_METHOD'; end if;
  select * into v_item from public.items where id = p_item for update;
  if not found then raise exception 'ITEM_NOT_FOUND'; end if;
  if v_item.owner_id = p_renter::text then raise exception 'OWN_ITEM'; end if;
  if v_item.is_available is false then raise exception 'ITEM_UNAVAILABLE'; end if;
  if p_days < 1 or p_days > coalesce(v_item.max_days, 10) then raise exception 'INVALID_DAYS'; end if;

  v_rent := v_item."dailyRent" * p_days;
  v_total := v_rent + coalesce(v_item.deposit, 0) + v_fee;

  if p_method = 'wallet' then perform public.jh_wallet_debit(p_renter, v_total); end if;
  perform public.jh_wallet_credit(v_item.owner_id::uuid, v_rent);

  insert into public.rentals (product_id, renter_id, owner_id, renter_name, product_name, rental_days,
    total_rent, deposit, total_amount, platform_fee, otp, payment_method, status, offer_status,
    started_at, expected_return_at)
  values (v_item.id, p_renter, v_item.owner_id::uuid, p_renter_name, v_item.title, p_days,
    v_rent, coalesce(v_item.deposit, 0), v_total, v_fee, p_otp, p_method, 'active', 'paid',
    now(), now() + make_interval(days => p_days))
  returning * into v_rental;

  update public.items
     set is_available = false, rentals_count = coalesce(rentals_count, 0) + 1, last_rental_days = p_days
   where id = v_item.id;

  return v_rental;
end $$;

-- Pay for an accepted negotiated offer.
create or replace function public.jh_pay_offer(p_renter uuid, p_rental uuid, p_method text, p_otp text)
returns public.rentals language plpgsql security definer set search_path = public as $$
declare
  v_r public.rentals; v_item public.items;
  v_rent numeric; v_total numeric; v_fee integer := 9;
begin
  if p_method not in ('wallet', 'razorpay') then raise exception 'INVALID_METHOD'; end if;
  select * into v_r from public.rentals where id = p_rental for update;
  if not found then raise exception 'RENTAL_NOT_FOUND'; end if;
  if v_r.renter_id <> p_renter then raise exception 'FORBIDDEN'; end if;
  if v_r.offer_status <> 'accepted' or v_r.status <> 'pending_payment' then raise exception 'INVALID_STATE'; end if;

  select * into v_item from public.items where id = v_r.product_id for update;
  if not found then raise exception 'ITEM_NOT_FOUND'; end if;
  if v_item.is_available is false then raise exception 'ITEM_UNAVAILABLE'; end if;

  v_rent := v_r.offered_price * v_r.rental_days;
  v_total := v_rent + coalesce(v_r.deposit, 0) + v_fee;

  if p_method = 'wallet' then perform public.jh_wallet_debit(p_renter, v_total); end if;
  perform public.jh_wallet_credit(v_r.owner_id, v_rent);

  update public.rentals
     set status = 'active', offer_status = 'paid', total_rent = v_rent, total_amount = v_total,
         platform_fee = v_fee, otp = p_otp, payment_method = p_method, started_at = now(),
         expected_return_at = now() + make_interval(days => v_r.rental_days), updated_at = now()
   where id = p_rental
  returning * into v_r;

  update public.items
     set is_available = false, rentals_count = coalesce(rentals_count, 0) + 1, last_rental_days = v_r.rental_days
   where id = v_item.id;

  return v_r;
end $$;

-- Owner checks the renter's handover OTP. 5 wrong attempts lock verification.
create or replace function public.jh_verify_handover_otp(p_owner uuid, p_rental uuid, p_otp text)
returns text language plpgsql security definer set search_path = public as $$
declare v_r public.rentals;
begin
  select * into v_r from public.rentals where id = p_rental for update;
  if not found then return 'NOT_FOUND'; end if;
  if v_r.owner_id <> p_owner then return 'FORBIDDEN'; end if;
  if v_r.status <> 'active' then return 'INVALID_STATE'; end if;
  if v_r.otp_verified_at is not null then return 'OK'; end if;
  if v_r.otp is null then
    -- Legacy rentals created before OTPs existed: nothing to check.
    update public.rentals set otp_verified_at = now(), updated_at = now() where id = p_rental;
    return 'OK';
  end if;
  if v_r.otp_attempts >= 5 then return 'LOCKED'; end if;
  if v_r.otp is not null and v_r.otp = p_otp then
    update public.rentals set otp_verified_at = now(), updated_at = now() where id = p_rental;
    return 'OK';
  end if;
  update public.rentals set otp_attempts = otp_attempts + 1, updated_at = now() where id = p_rental;
  return case when v_r.otp_attempts + 1 >= 5 then 'LOCKED' else 'MISMATCH' end;
end $$;

-- Owner confirms the item came back: complete rental, free the item, refund the deposit to the renter's wallet.
create or replace function public.jh_settle_rental(p_owner uuid, p_rental uuid)
returns public.rentals language plpgsql security definer set search_path = public as $$
declare v_r public.rentals;
begin
  select * into v_r from public.rentals where id = p_rental for update;
  if not found then raise exception 'RENTAL_NOT_FOUND'; end if;
  if v_r.owner_id <> p_owner then raise exception 'FORBIDDEN'; end if;
  if v_r.status <> 'active' then raise exception 'INVALID_STATE'; end if;
  if v_r.before_image is null or v_r.after_image is null then raise exception 'PROOFS_MISSING'; end if;

  update public.rentals set status = 'completed', completed_at = now(), updated_at = now()
   where id = p_rental returning * into v_r;
  update public.items set is_available = true where id = v_r.product_id;
  if coalesce(v_r.deposit, 0) > 0 then perform public.jh_wallet_credit(v_r.renter_id, v_r.deposit); end if;
  return v_r;
end $$;

-- Public, minimal rental state per listing (no parties, amounts or OTPs) for catalogue badges.
create or replace function public.jh_active_rental_states()
returns table (item_id uuid, handed_over boolean, overdue boolean)
language sql stable security definer set search_path = public as $$
  select r.product_id,
         bool_or(r.before_image is not null),
         bool_or(r.expected_return_at < now() and r.after_image is null)
    from public.rentals r
   where r.status = 'active'
   group by r.product_id
$$;
revoke execute on function public.jh_active_rental_states() from public;
grant execute on function public.jh_active_rental_states() to anon, authenticated;

-- Signed-in user reads their own private values.
create or replace function public.jh_my_wallet_balance()
returns numeric language sql stable security definer set search_path = public as $$
  select coalesce(wallet_balance, 0) from public.profiles where id = auth.uid()
$$;

create or replace function public.jh_my_rental_otp(p_rental uuid)
returns text language sql stable security definer set search_path = public as $$
  select otp from public.rentals where id = p_rental and renter_id = auth.uid() and status = 'active' and otp_verified_at is null
$$;

-- Execute grants
revoke execute on function public.jh_wallet_credit(uuid, numeric) from public, anon, authenticated;
revoke execute on function public.jh_wallet_debit(uuid, numeric) from public, anon, authenticated;
revoke execute on function public.jh_checkout(uuid, uuid, integer, text, text, text) from public, anon, authenticated;
revoke execute on function public.jh_pay_offer(uuid, uuid, text, text) from public, anon, authenticated;
revoke execute on function public.jh_verify_handover_otp(uuid, uuid, text) from public, anon, authenticated;
revoke execute on function public.jh_settle_rental(uuid, uuid) from public, anon, authenticated;
revoke execute on function public.jh_enforce_campus_email() from public, anon, authenticated;
grant execute on function public.jh_wallet_credit(uuid, numeric) to service_role;
grant execute on function public.jh_wallet_debit(uuid, numeric) to service_role;
grant execute on function public.jh_checkout(uuid, uuid, integer, text, text, text) to service_role;
grant execute on function public.jh_pay_offer(uuid, uuid, text, text) to service_role;
grant execute on function public.jh_verify_handover_otp(uuid, uuid, text) to service_role;
grant execute on function public.jh_settle_rental(uuid, uuid) to service_role;

revoke execute on function public.jh_my_wallet_balance() from public, anon;
revoke execute on function public.jh_my_rental_otp(uuid) from public, anon;
revoke execute on function public.is_admin() from public, anon;
grant execute on function public.jh_my_wallet_balance() to authenticated;
grant execute on function public.jh_my_rental_otp(uuid) to authenticated;
grant execute on function public.is_admin() to authenticated;

-- ─── 6. Storage: handover proofs are written by the server only ─────────────
update storage.buckets
   set file_size_limit = 5242880, allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp']
 where id = 'handover_images';

do $$
declare r record;
begin
  for r in select policyname from pg_policies where schemaname = 'storage' and tablename = 'objects'
           and (qual ilike '%handover_images%' or with_check ilike '%handover_images%')
  loop
    execute format('drop policy if exists %I on storage.objects', r.policyname);
  end loop;
end $$;
-- Bucket stays public-read (existing proof links keep working); no client insert/update/delete policies.

commit;
