-- Run ONCE, by hand, in the Supabase SQL Editor, right before switching Razorpay to live keys.
--
-- Balances up to that point come from test payments and from the old app, which let browsers change
-- them. Withdrawals open with live keys, so any balance left here could be claimed as real money.
--
-- This sets every wallet to 0 and clears late fees owed. Each change is kept in wallet_transactions.
-- It stops without changing anything if a rental is running or a withdrawal is waiting.
-- It is not in supabase/migrations on purpose: running it after launch would erase real balances.

begin;
lock table public.profiles, public.rentals, public.withdrawals, public.payments in share row exclusive mode;

do $$
declare p record;
begin
  if exists (select 1 from public.rentals where status = 'active') then
    raise exception 'Close or cancel every active rental first.';
  end if;
  if exists (select 1 from public.withdrawals) then
    raise exception 'Withdrawals already exist, so real money may be in use. Nothing was changed.';
  end if;
  for p in select id, wallet_balance from public.profiles where coalesce(wallet_balance, 0) <> 0 loop
    perform public.jh_wallet_apply(p.id, -p.wallet_balance, 'adjustment', null, 'launch reset of test money');
  end loop;
  update public.dues set remaining = 0 where remaining > 0;
  -- Offers and half-finished payments made with test money can't be completed later
  update public.rentals set status = 'cancelled', offer_status = 'expired', updated_at = now()
   where status in ('pending', 'pending_payment');
  delete from public.payments where status = 'created';
end $$;

commit;

select count(*) filter (where coalesce(wallet_balance, 0) <> 0) as wallets_not_zero, coalesce(sum(wallet_balance), 0) as total from public.profiles;
