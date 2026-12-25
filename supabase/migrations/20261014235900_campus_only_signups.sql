-- ════════════════════════════════════════════════════════════════════════════
-- Campus-only accounts: block sign-ups (email/password AND Google) from any
-- address that isn't @std.ggsipu.ac.in.
--
-- Safe to apply on its own, before the larger security_hardening migration
-- (which re-creates the same function/trigger idempotently). Does not change
-- or delete any existing data.
-- ════════════════════════════════════════════════════════════════════════════

begin;

create or replace function public.jh_allowed_email(p_email text)
returns boolean language sql immutable as $$
  select coalesce(lower(p_email) like '%@std.ggsipu.ac.in', false)
$$;

create or replace function public.jh_enforce_campus_email()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not public.jh_allowed_email(new.email) then
    raise exception 'Only @std.ggsipu.ac.in accounts can register' using errcode = 'P0001';
  end if;
  return new;
end $$;

revoke execute on function public.jh_enforce_campus_email() from public, anon, authenticated;

-- Runs when Supabase Auth creates a user (first Google sign-in or email sign-up) or changes an email.
drop trigger if exists jh_enforce_campus_email on auth.users;
create trigger jh_enforce_campus_email
  before insert or update of email on auth.users
  for each row execute function public.jh_enforce_campus_email();

commit;

-- ── Existing non-campus accounts (NOT run automatically) ──────────────────────
-- The trigger only stops NEW accounts. To also block personal accounts that already exist
-- (reversible — set banned_until back to null to undo):
--
--   update auth.users set banned_until = 'infinity'
--    where not public.jh_allowed_email(email);
--
-- To review them first:
--   select id, email, created_at, raw_app_meta_data ->> 'provider' as provider
--     from auth.users where not public.jh_allowed_email(email);
