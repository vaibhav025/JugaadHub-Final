-- ════════════════════════════════════════════════════════════════════════════
-- JugaadHub — rental lifecycle, wallet ledger, disputes and withdrawals
--
-- Apply AFTER 20261015000000_security_hardening.sql, together with the app code
-- from the same commit. Safe to run more than once.
--
-- Rules implemented here:
--   • Rent is held at booking and released to the owner at handover (OTP + photo).
--   • Either side can cancel before handover: the renter gets everything back.
--   • After the return photo the owner has 48 hours to raise a dispute; otherwise
--     the deposit is refunded automatically.
--   • Late returns: 3 hours' grace, then one day's rent per started day (at most 7 days), paid to the
--     owner from the deposit, then the renter's wallet; anything left is a due that blocks new bookings.
--   • The owner can report an item as not returned once it is 3 days late.
--   • An admin who isn't a party to the rental settles disputes.
--
-- Existing data: no rows are deleted. Rentals paid before this migration are
-- marked as "rent already released" (the old code paid owners at booking) and are
-- never auto-refunded: the owner confirms them, or either side raises a dispute.
-- ════════════════════════════════════════════════════════════════════════════

begin;

-- ─── 1. Columns ─────────────────────────────────────────────────────────────
do $$
begin
  if not exists (select 1 from information_schema.columns
                  where table_schema = 'public' and table_name = 'rentals' and column_name = 'rent_released_at') then
    alter table public.rentals add column rent_released_at timestamptz;
    update public.rentals set rent_released_at = coalesce(started_at, created_at, now())
     where status in ('active', 'completed');
  end if;
end $$;

alter table public.rentals add column if not exists handed_over_at timestamptz;
alter table public.rentals add column if not exists returned_at timestamptz;
alter table public.rentals add column if not exists cancelled_at timestamptz;
alter table public.rentals add column if not exists cancelled_by uuid;
alter table public.rentals add column if not exists dispute_status text;
alter table public.rentals add column if not exists dispute_reason text;
alter table public.rentals add column if not exists disputed_at timestamptz;
alter table public.rentals add column if not exists disputed_by uuid;
alter table public.rentals add column if not exists dispute_note text;
alter table public.rentals add column if not exists dispute_resolved_at timestamptz;
alter table public.rentals add column if not exists dispute_resolved_by uuid;
alter table public.rentals add column if not exists deposit_to_owner integer;
alter table public.rentals add column if not exists late_fee integer not null default 0;
-- Extra days: requested by the renter, approved by the owner, then paid by the renter from the wallet.
alter table public.rentals add column if not exists ext_status text;
alter table public.rentals add column if not exists ext_days integer;
-- The renter's answer to "is this the condition you received it in?"
alter table public.rentals add column if not exists condition_ok boolean;
alter table public.rentals add column if not exists condition_note text;
alter table public.rentals add column if not exists condition_at timestamptz;
-- What it would cost to replace the item; costly items need a meaningful deposit.
alter table public.items add column if not exists item_value integer;
-- Listings with rental history can't be deleted (rentals reference them), so they are archived.
alter table public.items add column if not exists archived_at timestamptz;

-- Replace any older check on rentals.status with the full set of states the app uses.
do $$
declare c record;
begin
  for c in select conname from pg_constraint
            where conrelid = 'public.rentals'::regclass and contype = 'c' and pg_get_constraintdef(oid) ~ '\m(status|offer_status)\M'
  loop
    execute format('alter table public.rentals drop constraint %I', c.conname);
  end loop;
end $$;
alter table public.rentals drop constraint if exists rentals_status_known;
alter table public.rentals add constraint rentals_status_known
  check (status in ('pending', 'pending_payment', 'active', 'completed', 'cancelled')) not valid;
alter table public.rentals drop constraint if exists rentals_dispute_status_known;
alter table public.rentals add constraint rentals_dispute_status_known
  check (dispute_status is null or dispute_status in ('open', 'resolved')) not valid;

-- ─── 2. Tables ──────────────────────────────────────────────────────────────
-- Every wallet movement, so any balance can be explained and audited.
create table if not exists public.wallet_transactions (
  id bigint generated always as identity primary key,
  user_id uuid not null,
  amount numeric not null check (amount <> 0),
  balance_after numeric not null,
  kind text not null,
  rental_id uuid,
  ref text,
  created_at timestamptz not null default now()
);
create index if not exists wallet_transactions_user_idx on public.wallet_transactions (user_id, id desc);

insert into public.wallet_transactions (user_id, amount, balance_after, kind)
select p.id, p.wallet_balance, p.wallet_balance, 'opening_balance' from public.profiles p
 where coalesce(p.wallet_balance, 0) <> 0
   and not exists (select 1 from public.wallet_transactions t where t.user_id = p.id);

-- Money leaves the wallet when requested; an admin pays it out or rejects it (which returns it).
create table if not exists public.withdrawals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  amount integer not null check (amount > 0),
  upi_id text not null,
  status text not null default 'pending' check (status in ('pending', 'paid', 'rejected')),
  reference text,
  created_at timestamptz not null default now(),
  processed_at timestamptz,
  processed_by uuid
);
create unique index if not exists withdrawals_one_pending on public.withdrawals (user_id) where status = 'pending';

-- Late fees the deposit and wallet couldn't cover.
create table if not exists public.dues (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  owed_to uuid not null,
  rental_id uuid not null unique,
  amount integer not null check (amount > 0),
  remaining integer not null check (remaining >= 0),
  created_at timestamptz not null default now()
);

create table if not exists public.item_reports (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null,
  reporter_id uuid not null,
  reason text not null check (reason in ('fake', 'prohibited', 'wrong_info', 'other')),
  details text,
  status text not null default 'open' check (status in ('open', 'removed', 'dismissed')),
  created_at timestamptz not null default now(),
  unique (item_id, reporter_id)
);

-- "Delete chat" markers. (They used to live in auth metadata, which is copied into every login token.)
create table if not exists public.hidden_chats (
  user_id uuid not null,
  partner_id text not null,
  cleared_at timestamptz not null,
  primary key (user_id, partner_id)
);

-- Request counters shared by all server instances.
create table if not exists public.rate_limits (
  key text not null,
  window_start timestamptz not null,
  count integer not null default 1,
  primary key (key, window_start)
);

create index if not exists rentals_auto_settle_idx on public.rentals (returned_at) where status = 'active';
create index if not exists messages_sender_created_idx on public.messages (sender_id, created_at desc);

-- ─── 3. Access rules ────────────────────────────────────────────────────────
alter table public.wallet_transactions enable row level security;
alter table public.withdrawals enable row level security;
alter table public.dues enable row level security;
alter table public.item_reports enable row level security;
alter table public.hidden_chats enable row level security;
alter table public.rate_limits enable row level security;
revoke all on public.wallet_transactions, public.withdrawals, public.hidden_chats, public.rate_limits, public.dues, public.item_reports from public, anon, authenticated;
grant all on public.wallet_transactions, public.withdrawals, public.hidden_chats, public.rate_limits, public.dues, public.item_reports to service_role;

grant select on public.wallet_transactions to authenticated;
drop policy if exists wallet_transactions_own on public.wallet_transactions;
create policy wallet_transactions_own on public.wallet_transactions for select to authenticated using (user_id = auth.uid());

grant select (id, amount, upi_id, status, reference, created_at, processed_at, user_id) on public.withdrawals to authenticated;
drop policy if exists withdrawals_own on public.withdrawals;
create policy withdrawals_own on public.withdrawals for select to authenticated using (user_id = auth.uid());

grant select on public.dues to authenticated;
drop policy if exists dues_own on public.dues;
create policy dues_own on public.dues for select to authenticated using (user_id = auth.uid());

grant select, insert, update, delete on public.hidden_chats to authenticated;
drop policy if exists hidden_chats_own on public.hidden_chats;
create policy hidden_chats_own on public.hidden_chats for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

grant select (handed_over_at, returned_at, rent_released_at, cancelled_at, cancelled_by, dispute_status, dispute_reason,
              disputed_at, disputed_by, dispute_note, dispute_resolved_at, deposit_to_owner,
              late_fee, ext_status, ext_days, condition_ok, condition_note, condition_at)
  on public.rentals to authenticated;

-- items: read-only for browsers. Listings are created and removed by the server, and the owner's
-- email column is not readable (it still was in production on 2026-12-25).
revoke all on public.items from public, anon, authenticated;
grant select (id, created_at, title, category, "dailyRent", deposit, owner_id, owner_name, image,
              rating, reviews, description, rentals_count, max_days, is_available, rented_until, last_rental_days, item_value)
  on public.items to anon, authenticated;
do $$
declare r record;
begin
  for r in select policyname from pg_policies where schemaname = 'public' and tablename = 'items' loop
    execute format('drop policy %I on public.items', r.policyname);
  end loop;
end $$;
create policy items_read on public.items for select to anon, authenticated using (archived_at is null);

-- Listing limits. The earlier NOT VALID checks also ran on unrelated updates (such as marking an old
-- listing as rented), so the limits now apply only when these fields are written.
alter table public.items drop constraint if exists items_rent_positive;
alter table public.items drop constraint if exists items_deposit_bounds;
alter table public.items drop constraint if exists items_max_days_bounds;
alter table public.items drop constraint if exists items_title_len;
alter table public.items drop constraint if exists items_description_len;

create or replace function public.jh_validate_item()
returns trigger language plpgsql set search_path = public as $$
begin
  if new."dailyRent" is null or new."dailyRent" < 1 or new."dailyRent" > 100000 or new."dailyRent" <> trunc(new."dailyRent")
     or new.deposit is null or new.deposit < 0 or new.deposit > greatest(new."dailyRent" * 20, coalesce(new.item_value, 0)) or new.deposit <> trunc(new.deposit)
     or (new.item_value is not null and (new.item_value < 1 or new.item_value > 1000000))
     or (new.max_days is not null and new.max_days not between 1 and 60)
     or char_length(coalesce(new.title, '')) not between 1 and 120
     or char_length(coalesce(new.description, '')) > 2000 then
    raise exception 'INVALID_LISTING';
  end if;
  -- Items worth ₹5,000 or more need a deposit of at least 20% of their value
  if new.item_value >= 5000 and new.deposit < ceil(new.item_value * 0.2) then raise exception 'DEPOSIT_TOO_LOW'; end if;
  return new;
end $$;
drop trigger if exists jh_validate_item on public.items;
create trigger jh_validate_item before insert or update of "dailyRent", deposit, max_days, title, description, item_value on public.items
  for each row execute function public.jh_validate_item();

-- messages: the browser supplies only text and the two parties; everything else is set here.
revoke insert on public.messages from anon, authenticated;
grant insert (text, sender_id, receiver_id) on public.messages to authenticated;

create or replace function public.jh_prepare_message()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from public.messages where sender_id = new.sender_id and created_at > now() - interval '1 minute') >= 30 then
    raise exception 'RATE_LIMITED';
  end if;
  if not exists (select 1 from public.profiles where id::text = new.receiver_id) then
    raise exception 'RECEIVER_NOT_FOUND';
  end if;
  select coalesce(nullif(full_name, ''), 'Student') into new.sender_name from public.profiles where id::text = new.sender_id;
  new.sender_name := coalesce(new.sender_name, 'Student');
  new.created_at := now();
  new.is_read := false;
  return new;
end $$;
drop trigger if exists jh_prepare_message on public.messages;
create trigger jh_prepare_message before insert on public.messages
  for each row execute function public.jh_prepare_message();

-- ─── 4. Wallet ──────────────────────────────────────────────────────────────
-- The only place balances change: updates the balance and writes the ledger row together.
create or replace function public.jh_wallet_apply(p_user uuid, p_amount numeric, p_kind text, p_rental uuid default null, p_ref text default null)
returns void language plpgsql security definer set search_path = public as $$
declare v_balance numeric;
begin
  if p_amount is null then raise exception 'INVALID_AMOUNT'; end if;
  if p_amount = 0 then return; end if;
  update public.profiles set wallet_balance = coalesce(wallet_balance, 0) + p_amount
   where id = p_user and coalesce(wallet_balance, 0) + p_amount >= 0
  returning wallet_balance into v_balance;
  if not found then
    if p_amount < 0 then raise exception 'INSUFFICIENT_BALANCE'; end if;
    insert into public.profiles (id, email, full_name, wallet_balance)
    select u.id, u.email, split_part(u.email, '@', 1), p_amount from auth.users u where u.id = p_user;
    if not found then raise exception 'PROFILE_NOT_FOUND'; end if;
    v_balance := p_amount;
  end if;
  insert into public.wallet_transactions (user_id, amount, balance_after, kind, rental_id, ref)
  values (p_user, p_amount, v_balance, p_kind, p_rental, p_ref);
end $$;

create or replace function public.jh_wallet_credit(p_user uuid, p_amount numeric)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_amount is null or p_amount < 0 then raise exception 'INVALID_AMOUNT'; end if;
  perform public.jh_wallet_apply(p_user, p_amount, 'adjustment');
end $$;

create or replace function public.jh_wallet_debit(p_user uuid, p_amount numeric)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_amount is null or p_amount <= 0 then raise exception 'INVALID_AMOUNT'; end if;
  perform public.jh_wallet_apply(p_user, -p_amount, 'adjustment');
end $$;

-- Nobody books again while they owe late fees or are holding an overdue item.
create or replace function public.jh_assert_can_book(p_user uuid)
returns void language plpgsql stable security definer set search_path = public as $$
begin
  if exists (select 1 from public.dues where user_id = p_user and remaining > 0) then raise exception 'DUES_OUTSTANDING'; end if;
  if exists (select 1 from public.rentals where renter_id = p_user and status = 'active' and handed_over_at is not null
              and returned_at is null and expected_return_at < now() - interval '3 hours') then
    raise exception 'OVERDUE_RENTAL';
  end if;
end $$;

-- An item is available again only when no rental of it is still open.
create or replace function public.jh_free_item(p_item uuid)
returns void language sql security definer set search_path = public as $$
  update public.items set is_available = true
   where id = p_item and archived_at is null
     and not exists (select 1 from public.rentals where product_id = p_item and status = 'active')
$$;

-- ─── 5. Booking ─────────────────────────────────────────────────────────────
-- p_expected_total is what the renter was shown (wallet) or actually paid (Razorpay). If the listing
-- changed in between, the booking is refused, so nobody can pay an old price and be booked at a new one.
drop function if exists public.jh_checkout(uuid, uuid, integer, text, text, text);
create or replace function public.jh_checkout(p_renter uuid, p_item uuid, p_days integer, p_method text, p_otp text,
                                              p_renter_name text, p_expected_total numeric)
returns public.rentals language plpgsql security definer set search_path = public as $$
declare
  v_item public.items; v_rent integer; v_deposit integer; v_total integer; v_fee integer := 9; v_rental public.rentals;
begin
  if p_method not in ('wallet', 'razorpay') then raise exception 'INVALID_METHOD'; end if;
  perform public.jh_assert_can_book(p_renter);
  select * into v_item from public.items where id = p_item for update;
  if not found or v_item.archived_at is not null then raise exception 'ITEM_NOT_FOUND'; end if;
  if v_item.owner_id = p_renter::text then raise exception 'OWN_ITEM'; end if;
  if v_item.is_available is false then raise exception 'ITEM_UNAVAILABLE'; end if;
  if p_days is null or p_days < 1 or p_days > coalesce(v_item.max_days, 10) then raise exception 'INVALID_DAYS'; end if;

  v_rent := round(v_item."dailyRent" * p_days);
  v_deposit := round(coalesce(v_item.deposit, 0));
  v_total := v_rent + v_deposit + v_fee;
  if p_expected_total is distinct from v_total then raise exception 'PRICE_CHANGED'; end if;

  insert into public.rentals (product_id, renter_id, owner_id, renter_name, product_name, rental_days,
    total_rent, deposit, total_amount, platform_fee, otp, payment_method, status, offer_status, started_at, expected_return_at)
  values (v_item.id, p_renter, v_item.owner_id::uuid, p_renter_name, v_item.title, p_days,
    v_rent, v_deposit, v_total, v_fee, p_otp, p_method, 'active', 'paid', null, null)
  returning * into v_rental;

  if p_method = 'wallet' then perform public.jh_wallet_apply(p_renter, -v_total, 'booking', v_rental.id); end if;

  update public.items set is_available = false, rentals_count = coalesce(rentals_count, 0) + 1, last_rental_days = p_days
   where id = v_item.id;
  return v_rental;
end $$;

drop function if exists public.jh_pay_offer(uuid, uuid, text, text);
create or replace function public.jh_pay_offer(p_renter uuid, p_rental uuid, p_method text, p_otp text, p_expected_total numeric default null)
returns public.rentals language plpgsql security definer set search_path = public as $$
declare
  v_r public.rentals; v_item public.items; v_rent integer; v_total integer; v_fee integer := 9;
begin
  if p_method not in ('wallet', 'razorpay') then raise exception 'INVALID_METHOD'; end if;
  select * into v_r from public.rentals where id = p_rental for update;
  if not found then raise exception 'RENTAL_NOT_FOUND'; end if;
  if v_r.renter_id <> p_renter then raise exception 'FORBIDDEN'; end if;
  if v_r.offer_status is distinct from 'accepted' or v_r.status <> 'pending_payment' then raise exception 'INVALID_STATE'; end if;
  if v_r.updated_at < now() - interval '24 hours' then raise exception 'OFFER_EXPIRED'; end if;
  perform public.jh_assert_can_book(p_renter);

  select * into v_item from public.items where id = v_r.product_id for update;
  if not found or v_item.archived_at is not null then raise exception 'ITEM_NOT_FOUND'; end if;
  if v_item.is_available is false then raise exception 'ITEM_UNAVAILABLE'; end if;

  v_rent := round(v_r.offered_price * v_r.rental_days);
  v_total := v_rent + coalesce(v_r.deposit, 0) + v_fee;
  if p_expected_total is not null and p_expected_total <> v_total then raise exception 'PRICE_CHANGED'; end if;
  if p_method = 'wallet' then perform public.jh_wallet_apply(p_renter, -v_total, 'booking', p_rental); end if;

  update public.rentals
     set status = 'active', offer_status = 'paid', total_rent = v_rent, total_amount = v_total, platform_fee = v_fee,
         otp = p_otp, payment_method = p_method, started_at = null, expected_return_at = null, updated_at = now()
   where id = p_rental returning * into v_r;
  update public.items set is_available = false, rentals_count = coalesce(rentals_count, 0) + 1, last_rental_days = v_r.rental_days
   where id = v_item.id;
  return v_r;
end $$;

-- Applies a captured payment exactly once, in one transaction: either everything below is saved or
-- nothing is, and then the payment stays 'created' so the webhook retry can finish it.
create or replace function public.jh_finalize_payment(p_order text, p_payment text, p_amount_paise integer, p_otp text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_p public.payments; v_r public.rentals; v_rupees numeric; v_code text;
begin
  select * into v_p from public.payments where order_id = p_order for update;
  if not found then raise exception 'PAYMENT_NOT_FOUND'; end if;
  if v_p.status <> 'created' then
    if v_p.payment_id is distinct from p_payment then raise exception 'PAYMENT_MISMATCH'; end if;
    return jsonb_build_object('status', v_p.status, 'kind', v_p.kind, 'rentalId', v_p.rental_id, 'alreadyProcessed', true,
      'creditedToWallet', case when v_p.status = 'finalize_failed' then v_p.amount_paise / 100.0 end);
  end if;
  if v_p.amount_paise <> p_amount_paise then raise exception 'PAYMENT_MISMATCH'; end if;
  v_rupees := v_p.amount_paise / 100.0;

  if v_p.kind = 'topup' then
    perform public.jh_wallet_apply(v_p.user_id, v_rupees, 'topup', null, p_payment);
    update public.payments set status = 'paid', payment_id = p_payment, error = null, updated_at = now() where id = v_p.id;
    return jsonb_build_object('status', 'paid', 'kind', 'topup');
  end if;

  begin
    if v_p.kind = 'checkout' then
      v_r := public.jh_checkout(v_p.user_id, (v_p.context ->> 'itemId')::uuid, (v_p.context ->> 'days')::integer, 'razorpay',
                                p_otp, v_p.context ->> 'renterName', v_rupees);
    else
      v_r := public.jh_pay_offer(v_p.user_id, (v_p.context ->> 'rentalId')::uuid, 'razorpay', p_otp, v_rupees);
    end if;
  exception when raise_exception or integrity_constraint_violation or data_exception then
    -- Paid, but the booking isn't possible (e.g. someone was faster): give the money back.
    v_code := left(sqlerrm, 200);
    perform public.jh_wallet_apply(v_p.user_id, v_rupees, 'payment_refund', null, p_payment);
    update public.payments set status = 'finalize_failed', payment_id = p_payment, error = v_code, updated_at = now() where id = v_p.id;
    return jsonb_build_object('status', 'finalize_failed', 'kind', v_p.kind, 'creditedToWallet', v_rupees, 'errorCode', v_code);
  end;

  update public.payments set status = 'paid', payment_id = p_payment, rental_id = v_r.id, error = null, updated_at = now() where id = v_p.id;
  return jsonb_build_object('status', 'paid', 'kind', v_p.kind, 'rentalId', v_r.id, 'otp', p_otp);
end $$;

-- ─── 6. Handover, return, settlement ────────────────────────────────────────
-- Owner's handover photo: the rental clock starts and the held rent is released to the owner.
create or replace function public.jh_record_handover(p_owner uuid, p_rental uuid, p_image text)
returns public.rentals language plpgsql security definer set search_path = public as $$
declare v_r public.rentals;
begin
  select * into v_r from public.rentals where id = p_rental for update;
  if not found then raise exception 'RENTAL_NOT_FOUND'; end if;
  if v_r.owner_id <> p_owner then raise exception 'FORBIDDEN'; end if;
  if v_r.status <> 'active' or v_r.before_image is not null then raise exception 'INVALID_STATE'; end if;
  if v_r.dispute_status = 'open' then raise exception 'DISPUTE_OPEN'; end if;
  if v_r.otp is not null and v_r.otp_verified_at is null then raise exception 'OTP_REQUIRED'; end if;

  if v_r.rent_released_at is null then
    perform public.jh_wallet_apply(v_r.owner_id, v_r.total_rent, 'rent_earned', p_rental);
  end if;
  update public.rentals
     set before_image = p_image, handed_over_at = now(), started_at = now(),
         expected_return_at = now() + make_interval(days => v_r.rental_days),
         rent_released_at = coalesce(rent_released_at, now()), updated_at = now()
   where id = p_rental returning * into v_r;
  return v_r;
end $$;

-- Renter's return photo: starts the owner's 48-hour window.
create or replace function public.jh_record_return(p_renter uuid, p_rental uuid, p_image text)
returns public.rentals language plpgsql security definer set search_path = public as $$
declare v_r public.rentals;
begin
  select * into v_r from public.rentals where id = p_rental for update;
  if not found then raise exception 'RENTAL_NOT_FOUND'; end if;
  if v_r.renter_id <> p_renter then raise exception 'FORBIDDEN'; end if;
  if v_r.status <> 'active' or v_r.before_image is null or v_r.after_image is not null then raise exception 'INVALID_STATE'; end if;
  update public.rentals set after_image = p_image, returned_at = now(), updated_at = now() where id = p_rental returning * into v_r;
  return v_r;
end $$;

-- Late fee so far (or final, once returned). Rentals from before this migration have no handover time and are never charged.
create or replace function public.jh_late_fee(p public.rentals)
returns integer language sql stable set search_path = public as $$
  select case
    when p.handed_over_at is null or p.expected_return_at is null
      or coalesce(p.returned_at, now()) <= p.expected_return_at + interval '3 hours' then 0
    else least(ceil(extract(epoch from coalesce(p.returned_at, now()) - p.expected_return_at) / 86400), 7)::integer
         * round(p.total_rent::numeric / greatest(p.rental_days, 1))::integer
  end
$$;

-- Closes a rental: late fee to the owner (deposit first, then wallet, then a due), rest of the deposit to the renter.
-- Callers must hold the row lock and have checked that closing is allowed.
create or replace function public.jh_close_rental(p_rental uuid)
returns public.rentals language plpgsql security definer set search_path = public as $$
declare v_r public.rentals; v_fee integer; v_dep integer; v_from_dep integer; v_rest integer; v_wallet integer;
begin
  update public.rentals set returned_at = coalesce(returned_at, case when handed_over_at is not null then now() end)
   where id = p_rental returning * into v_r;
  v_fee := public.jh_late_fee(v_r);
  v_dep := coalesce(v_r.deposit, 0);
  v_from_dep := least(v_fee, v_dep);
  v_rest := v_fee - v_from_dep;

  perform public.jh_wallet_apply(v_r.owner_id, v_from_dep, 'late_fee_earned', p_rental);
  perform public.jh_wallet_apply(v_r.renter_id, v_dep - v_from_dep, 'deposit_refund', p_rental);
  if v_rest > 0 then
    select least(v_rest, floor(greatest(coalesce(wallet_balance, 0), 0)))::integer into v_wallet
      from public.profiles where id = v_r.renter_id for update;
    v_wallet := coalesce(v_wallet, 0);
    perform public.jh_wallet_apply(v_r.renter_id, -v_wallet, 'late_fee', p_rental);
    perform public.jh_wallet_apply(v_r.owner_id, v_wallet, 'late_fee_earned', p_rental);
    if v_rest > v_wallet then
      insert into public.dues (user_id, owed_to, rental_id, amount, remaining)
      values (v_r.renter_id, v_r.owner_id, p_rental, v_rest - v_wallet, v_rest - v_wallet);
    end if;
  end if;

  update public.rentals set status = 'completed', completed_at = now(), late_fee = v_fee, ext_status = null, updated_at = now()
   where id = p_rental returning * into v_r;
  perform public.jh_free_item(v_r.product_id);
  return v_r;
end $$;

-- Owner confirms the item is back. Works without a return photo, so a renter who forgets it can't block closing.
create or replace function public.jh_settle_rental(p_owner uuid, p_rental uuid)
returns public.rentals language plpgsql security definer set search_path = public as $$
declare v_r public.rentals;
begin
  select * into v_r from public.rentals where id = p_rental for update;
  if not found then raise exception 'RENTAL_NOT_FOUND'; end if;
  if v_r.owner_id <> p_owner then raise exception 'FORBIDDEN'; end if;
  if v_r.status <> 'active' then raise exception 'INVALID_STATE'; end if;
  if v_r.dispute_status = 'open' then raise exception 'DISPUTE_OPEN'; end if;
  if v_r.before_image is null and v_r.after_image is null then raise exception 'NOT_HANDED_OVER'; end if;
  return public.jh_close_rental(p_rental);
end $$;

-- Closes rentals 48 hours after the return photo if the owner did nothing, and expires accepted offers
-- left unpaid for 24 hours. p_user limits it to one person's rentals.
create or replace function public.jh_auto_settle(p_user uuid default null)
returns integer language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_n integer := 0;
begin
  for v_id in
    select id from public.rentals
     where status = 'active' and returned_at < now() - interval '48 hours' and dispute_status is distinct from 'open'
       and (p_user is null or owner_id = p_user or renter_id = p_user)
     order by returned_at limit 200 for update skip locked
  loop
    perform public.jh_close_rental(v_id);
    v_n := v_n + 1;
  end loop;
  update public.rentals set status = 'cancelled', offer_status = 'expired', updated_at = now()
   where status = 'pending_payment' and offer_status = 'accepted' and updated_at < now() - interval '24 hours'
     and (p_user is null or owner_id = p_user or renter_id = p_user);
  if p_user is null then delete from public.rate_limits where window_start < now() - interval '1 day'; end if;
  return v_n;
end $$;

-- Pays outstanding late fees from the wallet (as much as the balance allows). Returns what is still owed.
create or replace function public.jh_pay_dues(p_user uuid)
returns integer language plpgsql security definer set search_path = public as $$
declare v_d public.dues; v_wallet integer; v_pay integer;
begin
  for v_d in select * from public.dues where user_id = p_user and remaining > 0 order by created_at for update loop
    select floor(coalesce(wallet_balance, 0))::integer into v_wallet from public.profiles where id = p_user for update;
    v_pay := least(v_d.remaining, coalesce(v_wallet, 0));
    exit when v_pay <= 0;
    perform public.jh_wallet_apply(p_user, -v_pay, 'late_fee', v_d.rental_id);
    perform public.jh_wallet_apply(v_d.owed_to, v_pay, 'late_fee_earned', v_d.rental_id);
    update public.dues set remaining = remaining - v_pay where id = v_d.id;
  end loop;
  return (select coalesce(sum(remaining), 0)::integer from public.dues where user_id = p_user);
end $$;

-- ─── Extra days ─────────────────────────────────────────────────────────────
-- p_action: 'request' / 'pay' by the renter, 'approve' / 'decline' by the owner. Only before the due time.
create or replace function public.jh_extension(p_user uuid, p_rental uuid, p_action text, p_days integer default null)
returns public.rentals language plpgsql security definer set search_path = public as $$
declare v_r public.rentals; v_cost integer;
begin
  select * into v_r from public.rentals where id = p_rental for update;
  if not found then raise exception 'RENTAL_NOT_FOUND'; end if;
  if p_user not in (v_r.owner_id, v_r.renter_id) then raise exception 'FORBIDDEN'; end if;
  if (p_action in ('request', 'pay')) <> (p_user = v_r.renter_id) then raise exception 'FORBIDDEN'; end if;
  if v_r.status <> 'active' or v_r.handed_over_at is null or v_r.returned_at is not null or v_r.dispute_status = 'open' then
    raise exception 'INVALID_STATE';
  end if;
  if p_action <> 'decline' and v_r.expected_return_at < now() then raise exception 'ALREADY_LATE'; end if;

  if p_action = 'request' then
    if v_r.ext_status is not null then raise exception 'INVALID_STATE'; end if;
    if p_days is null or p_days < 1 or v_r.rental_days + p_days > 60 then raise exception 'INVALID_DAYS'; end if;
    update public.rentals set ext_status = 'requested', ext_days = p_days, updated_at = now() where id = p_rental returning * into v_r;
  elsif p_action = 'approve' then
    if v_r.ext_status is distinct from 'requested' then raise exception 'INVALID_STATE'; end if;
    update public.rentals set ext_status = 'approved', updated_at = now() where id = p_rental returning * into v_r;
  elsif p_action = 'decline' then
    if v_r.ext_status is null then raise exception 'INVALID_STATE'; end if;
    update public.rentals set ext_status = null, ext_days = null, updated_at = now() where id = p_rental returning * into v_r;
  elsif p_action = 'pay' then
    if v_r.ext_status is distinct from 'approved' then raise exception 'INVALID_STATE'; end if;
    v_cost := round(v_r.total_rent::numeric / greatest(v_r.rental_days, 1))::integer * v_r.ext_days;
    perform public.jh_wallet_apply(v_r.renter_id, -v_cost, 'extension', p_rental);
    perform public.jh_wallet_apply(v_r.owner_id, v_cost, 'rent_earned', p_rental);
    update public.rentals
       set rental_days = rental_days + ext_days, total_rent = total_rent + v_cost, total_amount = total_amount + v_cost,
           expected_return_at = expected_return_at + make_interval(days => ext_days), ext_status = null, ext_days = null, updated_at = now()
     where id = p_rental returning * into v_r;
  else
    raise exception 'INVALID_STATE';
  end if;
  return v_r;
end $$;

-- Renter confirms (or notes a problem with) the item's condition within 24 hours of handover: evidence for disputes.
create or replace function public.jh_confirm_condition(p_renter uuid, p_rental uuid, p_ok boolean, p_note text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_ok is null or (not p_ok and char_length(btrim(coalesce(p_note, ''))) < 5) then raise exception 'INVALID_REASON'; end if;
  update public.rentals set condition_ok = p_ok, condition_note = left(btrim(p_note), 1000), condition_at = now(), updated_at = now()
   where id = p_rental and renter_id = p_renter and status = 'active' and condition_at is null and handed_over_at > now() - interval '24 hours';
  if not found then raise exception 'INVALID_STATE'; end if;
end $$;

-- Full refund before handover. Once the OTP is verified the item may already be in the renter's hands,
-- so from then on only the owner can cancel (the renter can raise a dispute instead).
create or replace function public.jh_cancel_booking(p_user uuid, p_rental uuid)
returns public.rentals language plpgsql security definer set search_path = public as $$
declare v_r public.rentals;
begin
  select * into v_r from public.rentals where id = p_rental for update;
  if not found then raise exception 'RENTAL_NOT_FOUND'; end if;
  if p_user not in (v_r.owner_id, v_r.renter_id) then raise exception 'FORBIDDEN'; end if;
  if v_r.status <> 'active' or v_r.before_image is not null or v_r.after_image is not null then raise exception 'INVALID_STATE'; end if;
  if v_r.dispute_status = 'open' then raise exception 'DISPUTE_OPEN'; end if;
  if p_user = v_r.renter_id and v_r.otp_verified_at is not null then raise exception 'CANCEL_AFTER_OTP'; end if;

  -- Older bookings paid the owner up front: take that rent back first.
  if v_r.rent_released_at is not null then
    begin
      perform public.jh_wallet_apply(v_r.owner_id, -v_r.total_rent, 'rent_reversed', p_rental);
    exception when raise_exception then raise exception 'OWNER_FUNDS';
    end;
  end if;
  perform public.jh_wallet_apply(v_r.renter_id, v_r.total_amount, 'booking_refund', p_rental);
  update public.rentals set status = 'cancelled', cancelled_at = now(), cancelled_by = p_user, rent_released_at = null, updated_at = now()
   where id = p_rental returning * into v_r;
  perform public.jh_free_item(v_r.product_id);
  return v_r;
end $$;

-- ─── 7. Disputes ────────────────────────────────────────────────────────────
create or replace function public.jh_open_dispute(p_user uuid, p_rental uuid, p_reason text)
returns public.rentals language plpgsql security definer set search_path = public as $$
declare v_r public.rentals; v_ok boolean;
begin
  if char_length(btrim(coalesce(p_reason, ''))) not between 10 and 1000 then raise exception 'INVALID_REASON'; end if;
  select * into v_r from public.rentals where id = p_rental for update;
  if not found then raise exception 'RENTAL_NOT_FOUND'; end if;
  if p_user not in (v_r.owner_id, v_r.renter_id) then raise exception 'FORBIDDEN'; end if;
  if v_r.status <> 'active' then raise exception 'INVALID_STATE'; end if;
  if v_r.dispute_status is not null then raise exception 'DISPUTE_OPEN'; end if;

  if p_user = v_r.owner_id then
    v_ok := v_r.returned_at > now() - interval '48 hours'                                   -- damaged or incomplete
         or (v_r.after_image is not null and v_r.returned_at is null)                       -- rentals from before this migration
         or (v_r.before_image is not null and v_r.after_image is null and v_r.expected_return_at < now() - interval '3 days'); -- not returned
  else
    v_ok := (v_r.otp_verified_at is not null and v_r.before_image is null)                  -- owner took the code, no handover
         or (v_r.after_image is not null and v_r.returned_at is null);                      -- old rental, owner never confirmed
  end if;
  if v_ok is not true then raise exception 'DISPUTE_NOT_ALLOWED'; end if;

  update public.rentals set dispute_status = 'open', dispute_reason = btrim(p_reason), disputed_at = now(), disputed_by = p_user, updated_at = now()
   where id = p_rental returning * into v_r;
  return v_r;
end $$;

-- Admin decision: split the deposit, and (only if the rent is still held) refund it or pay it to the owner.
create or replace function public.jh_resolve_dispute(p_admin uuid, p_rental uuid, p_deposit_to_owner integer, p_refund_rent boolean, p_note text)
returns public.rentals language plpgsql security definer set search_path = public as $$
declare v_r public.rentals; v_deposit integer;
begin
  if not exists (select 1 from public.profiles where id = p_admin and role = 'admin') then raise exception 'FORBIDDEN'; end if;
  select * into v_r from public.rentals where id = p_rental for update;
  if not found then raise exception 'RENTAL_NOT_FOUND'; end if;
  if p_admin in (v_r.owner_id, v_r.renter_id) then raise exception 'ADMIN_IS_PARTY'; end if;
  if v_r.status <> 'active' or v_r.dispute_status is distinct from 'open' then raise exception 'INVALID_STATE'; end if;
  v_deposit := coalesce(v_r.deposit, 0);
  if p_deposit_to_owner is null or p_deposit_to_owner < 0 or p_deposit_to_owner > v_deposit then raise exception 'INVALID_AMOUNT'; end if;

  -- The admin's split already covers any late fee, so none is added here.
  perform public.jh_wallet_apply(v_r.owner_id, p_deposit_to_owner, 'dispute_award', p_rental);
  perform public.jh_wallet_apply(v_r.renter_id, v_deposit - p_deposit_to_owner, 'deposit_refund', p_rental);
  if v_r.rent_released_at is null then
    if p_refund_rent then
      perform public.jh_wallet_apply(v_r.renter_id, v_r.total_rent + coalesce(v_r.platform_fee, 0), 'booking_refund', p_rental);
    else
      perform public.jh_wallet_apply(v_r.owner_id, v_r.total_rent, 'rent_earned', p_rental);
    end if;
  elsif p_refund_rent then
    raise exception 'RENT_ALREADY_RELEASED';
  end if;

  update public.rentals
     set status = case when p_refund_rent then 'cancelled' else 'completed' end,
         completed_at = now(), rent_released_at = case when p_refund_rent then null else coalesce(rent_released_at, now()) end,
         dispute_status = 'resolved', dispute_note = left(p_note, 1000), dispute_resolved_at = now(), dispute_resolved_by = p_admin,
         deposit_to_owner = p_deposit_to_owner, ext_status = null, updated_at = now()
   where id = p_rental returning * into v_r;
  perform public.jh_free_item(v_r.product_id);
  return v_r;
end $$;

-- ─── 8. Listings and withdrawals ────────────────────────────────────────────
create or replace function public.jh_archive_item(p_user uuid, p_item uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_item public.items;
begin
  select * into v_item from public.items where id = p_item for update;
  if not found or v_item.archived_at is not null then raise exception 'ITEM_NOT_FOUND'; end if;
  if v_item.owner_id <> p_user::text and not exists (select 1 from public.profiles where id = p_user and role = 'admin') then
    raise exception 'FORBIDDEN';
  end if;
  if exists (select 1 from public.rentals where product_id = p_item and status = 'active') then raise exception 'ITEM_RENTED'; end if;
  update public.rentals set status = 'cancelled', offer_status = 'rejected', updated_at = now()
   where product_id = p_item and status in ('pending', 'pending_payment');
  update public.items set archived_at = now(), is_available = false where id = p_item;
end $$;

create or replace function public.jh_request_withdrawal(p_user uuid, p_amount integer, p_upi text)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if p_amount is null or p_amount < 50 then raise exception 'INVALID_AMOUNT'; end if;
  perform public.jh_assert_can_book(p_user); -- not while late fees are owed or an item is overdue
  if p_upi !~ '^[A-Za-z0-9._-]{2,64}@[A-Za-z]{2,32}$' then raise exception 'INVALID_UPI'; end if;
  begin
    insert into public.withdrawals (user_id, amount, upi_id) values (p_user, p_amount, lower(p_upi)) returning id into v_id;
  exception when unique_violation then raise exception 'WITHDRAWAL_PENDING';
  end;
  perform public.jh_wallet_apply(p_user, -p_amount, 'withdrawal', null, v_id::text);
  return v_id;
end $$;

create or replace function public.jh_process_withdrawal(p_admin uuid, p_id uuid, p_paid boolean, p_reference text)
returns void language plpgsql security definer set search_path = public as $$
declare v_w public.withdrawals;
begin
  if not exists (select 1 from public.profiles where id = p_admin and role = 'admin') then raise exception 'FORBIDDEN'; end if;
  select * into v_w from public.withdrawals where id = p_id for update;
  if not found or v_w.status <> 'pending' then raise exception 'INVALID_STATE'; end if;
  if p_paid and char_length(btrim(coalesce(p_reference, ''))) < 4 then raise exception 'REFERENCE_REQUIRED'; end if;
  update public.withdrawals set status = case when p_paid then 'paid' else 'rejected' end, reference = left(btrim(p_reference), 200),
         processed_at = now(), processed_by = p_admin where id = p_id;
  if not p_paid then perform public.jh_wallet_apply(v_w.user_id, v_w.amount, 'withdrawal_returned', null, p_id::text); end if;
end $$;

create or replace function public.jh_reset_otp_attempts(p_admin uuid, p_rental uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.profiles where id = p_admin and role = 'admin') then raise exception 'FORBIDDEN'; end if;
  update public.rentals set otp_attempts = 0, updated_at = now() where id = p_rental and status = 'active' and otp_verified_at is null;
  if not found then raise exception 'INVALID_STATE'; end if;
end $$;

-- One-time cleanup of rentals left open by the old code (they have no handover time).
create or replace function public.jh_close_legacy_rental(p_admin uuid, p_rental uuid, p_refund_deposit boolean)
returns void language plpgsql security definer set search_path = public as $$
declare v_r public.rentals;
begin
  if not exists (select 1 from public.profiles where id = p_admin and role = 'admin') then raise exception 'FORBIDDEN'; end if;
  select * into v_r from public.rentals where id = p_rental for update;
  if not found or v_r.status <> 'active' or v_r.handed_over_at is not null or v_r.rent_released_at is null
     or v_r.dispute_status = 'open' then raise exception 'INVALID_STATE'; end if;
  if p_refund_deposit then perform public.jh_wallet_apply(v_r.renter_id, coalesce(v_r.deposit, 0), 'deposit_refund', p_rental); end if;
  update public.rentals set status = 'completed', completed_at = now(), updated_at = now() where id = p_rental;
  perform public.jh_free_item(v_r.product_id);
end $$;

-- ─── 9. Shared helpers ──────────────────────────────────────────────────────
create or replace function public.jh_rate_limit(p_key text, p_limit integer, p_window_seconds integer)
returns boolean language plpgsql security definer set search_path = public as $$
declare v_count integer;
begin
  insert into public.rate_limits as r (key, window_start)
  values (left(p_key, 200), to_timestamp(floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds))
  on conflict (key, window_start) do update set count = r.count + 1
  returning count into v_count;
  return v_count <= p_limit;
end $$;

drop function if exists public.jh_active_rental_states();
create or replace function public.jh_active_rental_states()
returns table (item_id uuid, handed_over boolean, overdue boolean, due_at timestamptz)
language sql stable security definer set search_path = public as $$
  select r.product_id,
         bool_or(r.before_image is not null),
         coalesce(bool_or(r.before_image is not null and r.expected_return_at < now() and r.after_image is null), false),
         max(r.expected_return_at) filter (where r.before_image is not null and r.after_image is null)
    from public.rentals r where r.status = 'active' group by r.product_id
$$;

-- Only the server may run our functions, except the few listed here.
do $$
declare f record;
begin
  for f in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'public' and p.proname like 'jh\_%'
  loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.sig);
    execute format('grant execute on function %s to service_role', f.sig);
  end loop;
end $$;
grant execute on function public.jh_active_rental_states() to anon, authenticated;
grant execute on function public.jh_my_wallet_balance() to authenticated;
grant execute on function public.jh_my_rental_otp(uuid) to authenticated;

-- ─── 10. Storage ────────────────────────────────────────────────────────────
-- Handover photos become private (served through signed links to the two parties and admins).
update storage.buckets set public = false where id = 'handover_images';
-- Listing photos are uploaded by the server only.
insert into storage.buckets (id, name, public) values ('item-photos', 'item-photos', true) on conflict (id) do nothing;
update storage.buckets set public = true, file_size_limit = 4194304, allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp']
 where id = 'item-photos';
do $$
declare r record;
begin
  for r in select policyname from pg_policies where schemaname = 'storage' and tablename = 'objects'
            and (coalesce(qual, '') || coalesce(with_check, '')) ~ '(handover_images|item-photos)'
  loop
    execute format('drop policy %I on storage.objects', r.policyname);
  end loop;
end $$;

notify pgrst, 'reload schema';
commit;
