-- Wajiha Fusion: background Android Push + Admin Bell customer registration events
-- Run this once in Supabase Dashboard > SQL Editor.
-- Before running, create a Supabase Vault secret named:
--   wf_admin_push_webhook_secret
-- Its value MUST exactly match the Cloudflare Worker secret PUSH_WEBHOOK_SECRET
-- on the wajihafusion-admin-push Worker. Do not commit either secret to Git.

create extension if not exists pg_net with schema extensions;

create table if not exists public.wf_customer_signup_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  created_at timestamptz not null default now()
);

alter table public.wf_customer_signup_events enable row level security;
grant select on public.wf_customer_signup_events to authenticated;

drop policy if exists "Admins can read customer signup events" on public.wf_customer_signup_events;
create policy "Admins can read customer signup events"
on public.wf_customer_signup_events
for select to authenticated
using (coalesce(public.is_admin(), false));

create or replace function public.wf_send_admin_push_event()
returns trigger
language plpgsql
security definer
set search_path = public, extensions, vault
as $$
declare
  v_secret text;
  v_title text;
  v_body text;
  v_tag text;
begin
  select decrypted_secret into v_secret
  from vault.decrypted_secrets
  where name = 'wf_admin_push_webhook_secret'
  limit 1;

  if v_secret is null or length(v_secret) < 32 then
    raise warning 'Wajiha Fusion push secret is not configured in Supabase Vault';
    return new;
  end if;

  if tg_table_schema = 'auth' and tg_table_name = 'users' then
    insert into public.wf_customer_signup_events(user_id)
    values (new.id);

    v_title := 'নতুন Customer Registration';
    v_body := 'নতুন Customer account তৈরি হয়েছে';
    v_tag := 'wf-registration-' || new.id::text;
  elsif tg_table_schema = 'public' and tg_table_name = 'customer_orders' then
    v_title := 'নতুন অর্ডার এসেছে';
    v_body := coalesce(to_jsonb(new)->>'order_number', 'নতুন Order')
      || ' · ' || coalesce(to_jsonb(new)->>'customer_name', 'Customer');
    v_tag := 'wf-order-' || coalesce(to_jsonb(new)->>'id', gen_random_uuid()::text);
  else
    return new;
  end if;

  perform net.http_post(
    url := 'https://wajihafusion-admin-push.wajiha-fusion.workers.dev/api/push/send',
    headers := jsonb_build_object(
      'content-type', 'application/json',
      'x-wf-push-secret', v_secret
    ),
    body := jsonb_build_object(
      'title', v_title,
      'body', v_body,
      'tag', v_tag
    )
  );

  return new;
end;
$$;

drop trigger if exists wf_push_new_customer_order on public.customer_orders;
create trigger wf_push_new_customer_order
after insert on public.customer_orders
for each row execute function public.wf_send_admin_push_event();

drop trigger if exists wf_push_new_customer_signup on auth.users;
create trigger wf_push_new_customer_signup
after insert on auth.users
for each row execute function public.wf_send_admin_push_event();
