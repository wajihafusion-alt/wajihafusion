-- Wallet Dashboard referral progress summary (safe, read-only RPC)
create or replace function public.wf_my_referral_progress()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_invited integer;
  v_delivered integer;
  v_earned numeric(12,2);
begin
  if v_user is null then raise exception 'লগইন প্রয়োজন।'; end if;
  select count(*)::integer into v_invited
  from public.customer_referrals where referrer_user_id = v_user;
  select count(*)::integer into v_delivered
  from public.customer_referrals where referrer_user_id = v_user and status = 'rewarded';
  select coalesce(sum(amount),0) into v_earned
  from public.customer_wallet_transactions
  where user_id = v_user and transaction_type = 'referral_bonus';
  return jsonb_build_object(
    'invited_count', coalesce(v_invited,0),
    'delivered_count', coalesce(v_delivered,0),
    'referral_bonus_earned', coalesce(v_earned,0)
  );
end;
$$;
revoke all on function public.wf_my_referral_progress() from public;
grant execute on function public.wf_my_referral_progress() to authenticated;
