-- ════════════════════════════════════════════════════════════════════════════
-- JugaadHub — booking by date, meetings, reviews and rental limits
--
-- Apply AFTER 20261226000000_rental_lifecycle.sql and BEFORE deploying the app code
-- from the same commit (the code already running keeps working). Safe to run again.
--
-- Rules implemented here:
--   • A booking has a first and a last day (India time). 28 to 29 is one paid day, due back by the end
--     of the 29th; the next booking can start on the 30th. Bookings of one item never overlap.
--   • items.is_available now means "not with a renter right now". Booked days come from jh_booked_ranges().
--   • Nobody picked the item up by the last day: the booking is cancelled with a full refund.
--   • The two people agree on a time and place for the handover (jh_meeting).
--   • After a finished rental both can review for 7 days. Reviews appear once both are written, or after the 7 days.
--   • Items worth ₹5,000 or more: renters rated below 3.5 (3 or more reviews) pay double the deposit; below 2.5,
--     or after losing 2 disputes, they can't book. An admin can clear this (trust_overrides).
-- ════════════════════════════════════════════════════════════════════════════

begin;

-- ─── 1. Columns and tables ──────────────────────────────────────────────────
alter table public.rentals add column if not exists start_date date;
alter table public.rentals add column if not exists end_date date;
alter table public.rentals add column if not exists meet_at timestamptz;
alter table public.rentals add column if not exists meet_place text;
alter table public.rentals add column if not exists meet_status text;
alter table public.rentals add column if not exists meet_by uuid;
alter table public.rentals drop constraint if exists rentals_dates_order;
alter table public.rentals add constraint rentals_dates_order check (end_date is null or end_date > start_date) not valid;
alter table public.rentals drop constraint if exists rentals_meet_status_known;
alter table public.rentals add constraint rentals_meet_status_known check (meet_status is null or meet_status in ('proposed', 'agreed')) not valid;

update public.rentals
   set start_date = (coalesce(started_at, created_at, now()) at time zone 'Asia/Kolkata')::date,
       end_date = (coalesce(started_at, created_at, now()) at time zone 'Asia/Kolkata')::date + greatest(coalesce(rental_days, 1), 1)
 where status in ('active', 'completed') and start_date is null;

create index if not exists rentals_item_dates_idx on public.rentals (product_id, start_date) where status = 'active';
grant select (start_date, end_date, meet_at, meet_place, meet_status, meet_by) on public.rentals to authenticated;

create table if not exists public.reviews (
  id uuid primary key default gen_random_uuid(),
  rental_id uuid not null,
  reviewer_id uuid not null,
  reviewee_id uuid not null,
  -- What the reviewed person was in this rental
  role text not null check (role in ('renter', 'owner')),
  stars integer not null check (stars between 1 and 5),
  comment text check (char_length(comment) <= 500),
  -- Set by an admin for abusive reviews; hidden reviews don't count
  hidden boolean not null default false,
  created_at timestamptz not null default now(),
  visible_at timestamptz not null,
  unique (rental_id, reviewer_id)
);
create index if not exists reviews_reviewee_idx on public.reviews (reviewee_id, created_at desc);

-- An admin looked at this person's record: only what happened after created_at counts for the limits.
create table if not exists public.trust_overrides (
  user_id uuid primary key,
  granted_by uuid not null,
  created_at timestamptz not null default now()
);

alter table public.reviews enable row level security;
alter table public.trust_overrides enable row level security;
revoke all on public.reviews, public.trust_overrides from public, anon, authenticated;
grant all on public.reviews, public.trust_overrides to service_role;
-- Browsers can read only the reviews they wrote. Everything else goes through the server, which hides unrevealed ones.
grant select on public.reviews to authenticated;
drop policy if exists reviews_own on public.reviews;
create policy reviews_own on public.reviews for select to authenticated using (reviewer_id = auth.uid());

-- ─── 2. Dates ───────────────────────────────────────────────────────────────
create or replace function public.jh_today()
returns date language sql stable set search_path = public as $$ select (now() at time zone 'Asia/Kolkata')::date $$;

-- Last day an active booking keeps the item busy: longer if it's late, shorter if it came back early.
create or replace function public.jh_busy_until(p public.rentals)
returns date language sql stable set search_path = public as $$
  select case
    when p.after_image is not null then least(p.end_date, coalesce((p.returned_at at time zone 'Asia/Kolkata')::date, p.end_date))
    when p.before_image is not null then greatest(p.end_date, public.jh_today())
    else p.end_date
  end
$$;

create or replace function public.jh_item_busy(p_item uuid, p_start date, p_end date, p_exclude uuid default null)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.rentals r
                  where r.product_id = p_item and r.status = 'active' and r.id is distinct from p_exclude
                    and r.start_date <= p_end and public.jh_busy_until(r) >= p_start)
$$;

-- Checks a requested period and returns its last day. No start date means today.
create or replace function public.jh_check_dates(p_item uuid, p_start date, p_days integer, p_exclude uuid default null)
returns date language plpgsql stable security definer set search_path = public as $$
declare v_start date := coalesce(p_start, public.jh_today());
begin
  if p_days is null or p_days < 1 then raise exception 'INVALID_DAYS'; end if;
  if v_start < public.jh_today() then raise exception 'DATES_PASSED'; end if;
  if v_start > public.jh_today() + 90 then raise exception 'INVALID_DATES'; end if;
  if public.jh_item_busy(p_item, v_start, v_start + p_days, p_exclude) then raise exception 'ITEM_UNAVAILABLE'; end if;
  return v_start + p_days;
end $$;

-- Days on which each item is taken. Public, so it never says who booked.
create or replace function public.jh_booked_ranges()
returns table (item_id uuid, start_date date, end_date date)
language sql stable security definer set search_path = public as $$
  select r.product_id, r.start_date, public.jh_busy_until(r) from public.rentals r
   where r.status = 'active' and r.start_date is not null and public.jh_busy_until(r) >= public.jh_today()
   order by r.start_date
$$;

-- The item is back on the shelf when no renter is holding it.
create or replace function public.jh_free_item(p_item uuid)
returns void language sql security definer set search_path = public as $$
  update public.items set is_available = true
   where id = p_item and archived_at is null
     and not exists (select 1 from public.rentals where product_id = p_item and status = 'active'
                       and before_image is not null and after_image is null)
$$;
select public.jh_free_item(product_id) from public.rentals where status = 'active' group by product_id;

create or replace function public.jh_active_rental_states()
returns table (item_id uuid, handed_over boolean, overdue boolean, due_at timestamptz)
language sql stable security definer set search_path = public as $$
  select r.product_id,
         bool_or(r.before_image is not null and r.after_image is null),
         coalesce(bool_or(r.before_image is not null and r.expected_return_at < now() and r.after_image is null), false),
         max(r.expected_return_at) filter (where r.before_image is not null and r.after_image is null)
    from public.rentals r where r.status = 'active' group by r.product_id
$$;

-- ─── 3. Ratings and limits ──────────────────────────────────────────────────
-- 'ok', 'double' (pays double the deposit on costly items) or 'blocked' (can't book them).
create or replace function public.jh_trust_level(p_user uuid)
returns text language plpgsql stable security definer set search_path = public as $$
declare v_since timestamptz; v_n integer; v_avg numeric; v_lost integer;
begin
  select created_at into v_since from public.trust_overrides where user_id = p_user;
  v_since := coalesce(v_since, '-infinity');
  select count(*), avg(stars) into v_n, v_avg from public.reviews
   where reviewee_id = p_user and role = 'renter' and not hidden and visible_at <= now() and created_at > v_since;
  select count(*) into v_lost from public.rentals
   where renter_id = p_user and dispute_status = 'resolved' and disputed_by = owner_id and deposit_to_owner > 0
     and dispute_resolved_at > v_since;
  if v_lost >= 2 or (v_n >= 3 and v_avg < 2.5) then return 'blocked'; end if;
  if v_n >= 3 and v_avg < 3.5 then return 'double'; end if;
  return 'ok';
end $$;

-- The deposit this person pays for this item. Limits apply only to items worth ₹5,000 or more.
create or replace function public.jh_booking_deposit(p_user uuid, p_item uuid)
returns integer language plpgsql stable security definer set search_path = public as $$
declare v_item public.items; v_level text;
begin
  select * into v_item from public.items where id = p_item;
  if not found then raise exception 'ITEM_NOT_FOUND'; end if;
  if coalesce(v_item.item_value, 0) < 5000 then return round(coalesce(v_item.deposit, 0)); end if;
  v_level := public.jh_trust_level(p_user);
  if v_level = 'blocked' then raise exception 'TRUST_BLOCKED'; end if;
  return round(coalesce(v_item.deposit, 0)) * case when v_level = 'double' then 2 else 1 end;
end $$;

-- What other students see about a person: average stars in each role, and what is on record.
create or replace function public.jh_ratings(p_ids uuid[])
returns table (user_id uuid, renter_stars numeric, renter_reviews integer, owner_stars numeric, owner_reviews integer,
               late_returns integer, lost_disputes integer, unpaid_fees boolean)
language sql stable security definer set search_path = public as $$
  select u.id, v.rs, v.rn, v.os, v.own_n, r.late, r.lost,
         exists (select 1 from public.dues d where d.user_id = u.id and d.remaining > 0)
    from unnest(p_ids) as u(id)
    cross join lateral (
      select round(avg(stars) filter (where role = 'renter'), 1) as rs, (count(*) filter (where role = 'renter'))::integer as rn,
             round(avg(stars) filter (where role = 'owner'), 1) as os, (count(*) filter (where role = 'owner'))::integer as own_n
        from public.reviews where reviewee_id = u.id and not hidden and visible_at <= now()) v
    cross join lateral (
      select (count(*) filter (where handed_over_at is not null
                and coalesce(returned_at, case when status = 'active' then now() end) > expected_return_at + interval '3 hours'))::integer as late,
             (count(*) filter (where dispute_status = 'resolved' and disputed_by = owner_id and deposit_to_owner > 0))::integer as lost
        from public.rentals where renter_id = u.id) r
$$;

-- One review per person per finished rental, within 7 days.
create or replace function public.jh_add_review(p_user uuid, p_rental uuid, p_stars integer, p_comment text)
returns void language plpgsql security definer set search_path = public as $$
declare v_r public.rentals; v_both boolean;
begin
  select * into v_r from public.rentals where id = p_rental for update;
  if not found then raise exception 'RENTAL_NOT_FOUND'; end if;
  if p_user not in (v_r.owner_id, v_r.renter_id) then raise exception 'FORBIDDEN'; end if;
  if v_r.status <> 'completed' or v_r.handed_over_at is null or v_r.completed_at is null then raise exception 'INVALID_STATE'; end if;
  if v_r.completed_at < now() - interval '7 days' then raise exception 'REVIEW_CLOSED'; end if;
  if p_stars is null or p_stars not between 1 and 5 then raise exception 'INVALID_STARS'; end if;
  begin
    insert into public.reviews (rental_id, reviewer_id, reviewee_id, role, stars, comment, visible_at)
    values (p_rental, p_user, case when p_user = v_r.owner_id then v_r.renter_id else v_r.owner_id end,
            case when p_user = v_r.owner_id then 'renter' else 'owner' end, p_stars,
            nullif(left(btrim(coalesce(p_comment, '')), 500), ''), v_r.completed_at + interval '7 days');
  exception when unique_violation then raise exception 'ALREADY_REVIEWED';
  end;
  select count(*) = 2 into v_both from public.reviews where rental_id = p_rental;
  if v_both then update public.reviews set visible_at = now() where rental_id = p_rental; end if;
end $$;

create or replace function public.jh_clear_limits(p_admin uuid, p_user uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.profiles where id = p_admin and role = 'admin') then raise exception 'FORBIDDEN'; end if;
  if p_admin = p_user then raise exception 'ADMIN_IS_PARTY'; end if;
  insert into public.trust_overrides (user_id, granted_by) values (p_user, p_admin)
  on conflict (user_id) do update set granted_by = excluded.granted_by, created_at = now();
end $$;

-- ─── 4. Handover meeting ────────────────────────────────────────────────────
-- Either person suggests a time and place; the other accepts, or suggests something else.
create or replace function public.jh_meeting(p_user uuid, p_rental uuid, p_action text, p_at timestamptz default null, p_place text default null)
returns public.rentals language plpgsql security definer set search_path = public as $$
declare v_r public.rentals; v_place text := btrim(coalesce(p_place, ''));
begin
  select * into v_r from public.rentals where id = p_rental for update;
  if not found then raise exception 'RENTAL_NOT_FOUND'; end if;
  if p_user not in (v_r.owner_id, v_r.renter_id) then raise exception 'FORBIDDEN'; end if;
  if v_r.status <> 'active' or v_r.before_image is not null then raise exception 'INVALID_STATE'; end if;
  if p_action = 'propose' then
    if char_length(v_place) not between 3 and 120 then raise exception 'INVALID_PLACE'; end if;
    if p_at is null or p_at <= now() or (p_at at time zone 'Asia/Kolkata')::date not between v_r.start_date and v_r.end_date then
      raise exception 'INVALID_MEETING';
    end if;
    update public.rentals set meet_at = p_at, meet_place = v_place, meet_status = 'proposed', meet_by = p_user, updated_at = now()
     where id = p_rental returning * into v_r;
  elsif p_action = 'accept' then
    if v_r.meet_status is distinct from 'proposed' or v_r.meet_by = p_user then raise exception 'INVALID_STATE'; end if;
    if v_r.meet_at <= now() then raise exception 'INVALID_MEETING'; end if;
    -- The person accepting saw one exact suggestion; refuse if it changed meanwhile
    if p_at is distinct from v_r.meet_at or v_place <> v_r.meet_place then raise exception 'MEETING_CHANGED'; end if;
    update public.rentals set meet_status = 'agreed', updated_at = now() where id = p_rental returning * into v_r;
  else
    raise exception 'INVALID_STATE';
  end if;
  return v_r;
end $$;

-- ─── 5. Booking ─────────────────────────────────────────────────────────────
drop function if exists public.jh_checkout(uuid, uuid, integer, text, text, text, numeric);
create or replace function public.jh_checkout(p_renter uuid, p_item uuid, p_days integer, p_method text, p_otp text,
                                              p_renter_name text, p_expected_total numeric, p_start date default null)
returns public.rentals language plpgsql security definer set search_path = public as $$
declare
  v_item public.items; v_rent integer; v_deposit integer; v_total integer; v_fee integer := 9; v_end date; v_rental public.rentals;
begin
  if p_method not in ('wallet', 'razorpay') then raise exception 'INVALID_METHOD'; end if;
  perform public.jh_assert_can_book(p_renter);
  select * into v_item from public.items where id = p_item for update;
  if not found or v_item.archived_at is not null then raise exception 'ITEM_NOT_FOUND'; end if;
  if v_item.owner_id = p_renter::text then raise exception 'OWN_ITEM'; end if;
  if p_days is null or p_days < 1 or p_days > coalesce(v_item.max_days, 10) then raise exception 'INVALID_DAYS'; end if;
  v_end := public.jh_check_dates(p_item, p_start, p_days);

  v_rent := round(v_item."dailyRent" * p_days);
  v_deposit := public.jh_booking_deposit(p_renter, p_item);
  v_total := v_rent + v_deposit + v_fee;
  if p_expected_total is distinct from v_total then raise exception 'PRICE_CHANGED'; end if;

  insert into public.rentals (product_id, renter_id, owner_id, renter_name, product_name, rental_days,
    total_rent, deposit, total_amount, platform_fee, otp, payment_method, status, offer_status, started_at, expected_return_at, start_date, end_date)
  values (v_item.id, p_renter, v_item.owner_id::uuid, p_renter_name, v_item.title, p_days,
    v_rent, v_deposit, v_total, v_fee, p_otp, p_method, 'active', 'paid', null, null, v_end - p_days, v_end)
  returning * into v_rental;

  if p_method = 'wallet' then perform public.jh_wallet_apply(p_renter, -v_total, 'booking', v_rental.id); end if;

  update public.items set rentals_count = coalesce(rentals_count, 0) + 1, last_rental_days = p_days
   where id = v_item.id;
  return v_rental;
end $$;

create or replace function public.jh_pay_offer(p_renter uuid, p_rental uuid, p_method text, p_otp text, p_expected_total numeric default null)
returns public.rentals language plpgsql security definer set search_path = public as $$
declare
  v_r public.rentals; v_item public.items; v_rent integer; v_total integer; v_fee integer := 9; v_end date;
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
  v_end := public.jh_check_dates(v_r.product_id, v_r.start_date, v_r.rental_days, p_rental);
  perform public.jh_booking_deposit(p_renter, v_r.product_id); -- refuses blocked renters; the agreed deposit stays

  v_rent := round(v_r.offered_price * v_r.rental_days);
  v_total := v_rent + coalesce(v_r.deposit, 0) + v_fee;
  if p_expected_total is not null and p_expected_total <> v_total then raise exception 'PRICE_CHANGED'; end if;
  if p_method = 'wallet' then perform public.jh_wallet_apply(p_renter, -v_total, 'booking', p_rental); end if;

  update public.rentals
     set status = 'active', offer_status = 'paid', total_rent = v_rent, total_amount = v_total, platform_fee = v_fee,
         otp = p_otp, payment_method = p_method, started_at = null, expected_return_at = null,
         start_date = v_end - rental_days, end_date = v_end, updated_at = now()
   where id = p_rental returning * into v_r;
  update public.items set rentals_count = coalesce(rentals_count, 0) + 1, last_rental_days = v_r.rental_days
   where id = v_item.id;
  return v_r;
end $$;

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
                                p_otp, v_p.context ->> 'renterName', v_rupees, (v_p.context ->> 'startDate')::date);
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

-- ─── 6. Handover, return, extra days, automatic closing ─────────────────────
create or replace function public.jh_verify_handover_otp(p_owner uuid, p_rental uuid, p_otp text)
returns text language plpgsql security definer set search_path = public as $$
declare v_r public.rentals;
begin
  select * into v_r from public.rentals where id = p_rental for update;
  if not found then return 'NOT_FOUND'; end if;
  if v_r.owner_id <> p_owner then return 'FORBIDDEN'; end if;
  if v_r.status <> 'active' then return 'INVALID_STATE'; end if;
  if v_r.otp_verified_at is not null then return 'OK'; end if;
  if v_r.before_image is null and v_r.start_date > public.jh_today() then return 'TOO_EARLY'; end if;
  if v_r.before_image is null and v_r.end_date < public.jh_today() then return 'EXPIRED'; end if;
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

-- Owner's handover photo: only on the booked days, and only if the previous renter has brought the item back.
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
  if v_r.start_date > public.jh_today() then raise exception 'TOO_EARLY'; end if;
  -- A code checked just before midnight on the last day still allows the photo
  if v_r.end_date < public.jh_today() and coalesce(v_r.otp_verified_at, '-infinity') < now() - interval '3 hours' then raise exception 'DATES_PASSED'; end if;
  perform 1 from public.items where id = v_r.product_id for update;
  if exists (select 1 from public.rentals where product_id = v_r.product_id and id <> p_rental and status = 'active'
               and before_image is not null and after_image is null) then
    raise exception 'ITEM_NOT_BACK';
  end if;

  if v_r.rent_released_at is null then
    perform public.jh_wallet_apply(v_r.owner_id, v_r.total_rent, 'rent_earned', p_rental);
  end if;
  update public.rentals
     set before_image = p_image, handed_over_at = now(), started_at = now(),
         -- Due at 11:59 pm on the last day
         expected_return_at = greatest(((coalesce(end_date, public.jh_today() + rental_days) + 1)::timestamp at time zone 'Asia/Kolkata') - interval '1 minute', now() + interval '3 hours'),
         rent_released_at = coalesce(rent_released_at, now()), updated_at = now()
   where id = p_rental returning * into v_r;
  update public.items set is_available = false where id = v_r.product_id;
  return v_r;
end $$;

create or replace function public.jh_record_return(p_renter uuid, p_rental uuid, p_image text)
returns public.rentals language plpgsql security definer set search_path = public as $$
declare v_r public.rentals;
begin
  select * into v_r from public.rentals where id = p_rental for update;
  if not found then raise exception 'RENTAL_NOT_FOUND'; end if;
  if v_r.renter_id <> p_renter then raise exception 'FORBIDDEN'; end if;
  if v_r.status <> 'active' or v_r.before_image is null or v_r.after_image is not null then raise exception 'INVALID_STATE'; end if;
  update public.rentals set after_image = p_image, returned_at = now(), updated_at = now() where id = p_rental returning * into v_r;
  perform public.jh_free_item(v_r.product_id);
  return v_r;
end $$;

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
  if p_action in ('request', 'approve', 'pay') then
    perform 1 from public.items where id = v_r.product_id for update;
    if public.jh_item_busy(v_r.product_id, v_r.end_date + 1, v_r.end_date + coalesce(case when p_action = 'request' then p_days else v_r.ext_days end, 1), p_rental) then
      raise exception 'DAYS_TAKEN';
    end if;
  end if;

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
           expected_return_at = expected_return_at + make_interval(days => ext_days), end_date = end_date + ext_days, ext_status = null, ext_days = null, updated_at = now()
     where id = p_rental returning * into v_r;
  else
    raise exception 'INVALID_STATE';
  end if;
  return v_r;
end $$;

-- Runs daily and whenever someone opens their wallet.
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
  -- Nobody picked it up by the last day (the code was never used): everything goes back to the renter
  for v_id in
    select id from public.rentals
     where status = 'active' and end_date < public.jh_today() and before_image is null and after_image is null
       and otp_verified_at is null and rent_released_at is null and dispute_status is distinct from 'open'
       and (p_user is null or owner_id = p_user or renter_id = p_user)
     order by end_date limit 200 for update skip locked
  loop
    perform public.jh_wallet_apply(renter_id, total_amount, 'booking_refund', id) from public.rentals where id = v_id;
    update public.rentals set status = 'cancelled', cancelled_at = now(), cancelled_by = null, updated_at = now() where id = v_id;
    v_n := v_n + 1;
  end loop;
  update public.rentals set status = 'cancelled', offer_status = 'expired', updated_at = now()
   where ((status = 'pending_payment' and offer_status = 'accepted' and updated_at < now() - interval '24 hours')
       or (status in ('pending', 'pending_payment') and start_date < public.jh_today()))
     and (p_user is null or owner_id = p_user or renter_id = p_user);
  if p_user is null then delete from public.rate_limits where window_start < now() - interval '1 day'; end if;
  return v_n;
end $$;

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
grant execute on function public.jh_booked_ranges() to anon, authenticated;
grant execute on function public.jh_my_wallet_balance() to authenticated;
grant execute on function public.jh_my_rental_otp(uuid) to authenticated;

notify pgrst, 'reload schema';
commit;
