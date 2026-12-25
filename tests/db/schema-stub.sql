-- Minimal stand-in for the production Supabase schema (tables/columns as reported by the
-- project's REST schema on 2026-10-15), plus the Supabase pieces the migration relies on.
-- Used only by tests/db/migration.test.ts with an in-process Postgres (PGlite).

create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;

create schema auth;
create table auth.users (id uuid primary key, email text);
create function auth.uid() returns uuid language sql stable as
  $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
create function auth.jwt() returns jsonb language sql stable as
  $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;

create schema storage;
create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text);
alter table storage.objects enable row level security;
create policy "Anyone can upload handover proofs" on storage.objects for insert to anon, authenticated
  with check (bucket_id = 'handover_images');
insert into storage.buckets (id, public) values ('handover_images', true), ('item-photos', true);
create policy "Anyone can upload item photos" on storage.objects for insert to anon, authenticated with check (bucket_id = 'item-photos');

grant usage on schema public, auth to anon, authenticated, service_role;

create table public.profiles (
  id uuid primary key, email text not null, full_name text not null, phone text,
  created_at timestamptz default now(), updated_at timestamptz default now(),
  role text default 'user', is_verified boolean default false, wallet_balance numeric default 0
);
create table public.items (
  id uuid primary key default gen_random_uuid(), created_at timestamptz default now(),
  title text, category text, "dailyRent" numeric, deposit numeric, owner text, owner_id text, owner_name text,
  image text, rating numeric, reviews integer, description text, rentals_count integer, max_days integer,
  is_available boolean default true, rented_until timestamp, last_rental_days integer
);
create table public.rentals (
  id uuid primary key default gen_random_uuid(), product_id uuid references public.items(id),
  renter_id uuid, owner_id uuid, rental_days integer, total_rent integer, deposit integer, total_amount integer,
  status text, otp varchar, created_at timestamptz default now(), updated_at timestamptz default now(),
  platform_fee integer, renter_name text, before_image text, after_image text, payment_method text,
  offered_price numeric, offer_status text, started_at timestamptz, expected_return_at timestamptz, product_name text
);
create table public.messages (
  id uuid primary key default gen_random_uuid(), created_at timestamptz default now(),
  text text, sender_id text, receiver_id text, sender_name text, is_read boolean default false
);
create table public.logins (id uuid primary key default gen_random_uuid(), email text, created_at timestamp default now(), ip text, user_agent text);
create table public.notifications (id uuid primary key default gen_random_uuid(), user_id uuid, type text, title text, message text, is_read boolean, data jsonb, created_at timestamptz default now());
create table public.products (id uuid primary key default gen_random_uuid(), owner_id uuid, title text);
create table public.chat_messages (id uuid primary key default gen_random_uuid(), sender_id uuid, message text);

-- Production currently grants broad access (Supabase defaults) and has a permissive policy set.
grant all on all tables in schema public to anon, authenticated, service_role;
create policy "open read" on public.profiles for select using (true);
create policy "open write" on public.profiles for update using (true);

-- Pre-existing RPCs (bodies unknown; stubs with the same signatures)
create function public.add_to_wallet(target_user_id uuid, amount numeric) returns void language sql as
  $$ update public.profiles set wallet_balance = wallet_balance + amount where id = target_user_id $$;
create function public.generate_otp() returns text language sql as $$ select '0000' $$;
create function public.check_deposit_limit(rent numeric, dep numeric) returns boolean language sql as $$ select dep <= rent * 20 $$;
grant execute on all functions in schema public to anon, authenticated;
