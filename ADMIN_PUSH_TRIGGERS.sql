-- Wajiha Fusion Admin PWA server-side Web Push triggers.
-- Before running, create a Supabase Vault secret named wf_admin_push_webhook_secret.
-- Its value must exactly match PUSH_WEBHOOK_SECRET on Cloudflare Worker wajihafusion-admin-push.
-- Sends push for new customer_orders, product_reviews and customer messages in wf_help_messages.

-- pg_net is already installed; its http_post function is available in schema net.

create or replace function public.wf_notify_admin_push()
returns trigger language plpgsql security definer
set search_path = public, extensions, net, vault
as $$
declare
  v_secret text;
  v_payload jsonb;
  v_title text;
  v_body text;
  v_tag text;
begin
  select decrypted_secret into v_secret
  from vault.decrypted_secrets
  where name = 'wf_admin_push_webhook_secret'
  limit 1;

  if v_secret is null or length(v_secret) = 0 then
    raise warning 'Admin push skipped: Vault secret wf_admin_push_webhook_secret is missing.';
    return new;
  end if;

  if tg_table_name = 'customer_orders' then
    v_title := 'নতুন অর্ডার এসেছে';
    v_body := coalesce(nullif(to_jsonb(new)->>'order_number',''), nullif(to_jsonb(new)->>'customer_name',''), 'নতুন অর্ডার');
    v_tag := 'wf-order-' || coalesce(to_jsonb(new)->>'id', gen_random_uuid()::text);
  elsif tg_table_name = 'product_reviews' then
    v_title := 'নতুন Product Review';
    v_body := left(coalesce(nullif(to_jsonb(new)->>'reviewer_name',''), 'Customer') || ' · ' || coalesce(nullif(to_jsonb(new)->>'review',''), 'নতুন রিভিউ'), 140);
    v_tag := 'wf-review-' || coalesce(to_jsonb(new)->>'id', gen_random_uuid()::text);
  elsif tg_table_name = 'wf_help_messages' then
    if coalesce(to_jsonb(new)->>'sender','') <> 'customer' then return new; end if;
    v_title := 'FAQ-তে নতুন Customer Message';
    v_body := left(coalesce(nullif(to_jsonb(new)->>'message',''), 'নতুন মেসেজ'), 140);
    v_tag := 'wf-message-' || coalesce(to_jsonb(new)->>'id', gen_random_uuid()::text);
  else
    return new;
  end if;

  v_payload := jsonb_build_object(
    'title', v_title, 'body', v_body, 'tag', v_tag,
    'url', 'https://wajihafusion-admin.wajiha-fusion.workers.dev/'
  );

  perform net.http_post(
    url := 'https://wajihafusion-admin-push.wajiha-fusion.workers.dev/api/push/send',
    headers := jsonb_build_object('Content-Type','application/json','x-wf-push-secret',v_secret),
    body := v_payload,
    timeout_milliseconds := 10000
  );
  return new;
exception when others then
  raise warning 'Wajiha Fusion admin push failed: %', sqlerrm;
  return new;
end;
$$;

drop trigger if exists wf_admin_push_new_order on public.customer_orders;
create trigger wf_admin_push_new_order after insert on public.customer_orders
for each row execute function public.wf_notify_admin_push();

drop trigger if exists wf_admin_push_new_review on public.product_reviews;
create trigger wf_admin_push_new_review after insert on public.product_reviews
for each row execute function public.wf_notify_admin_push();

drop trigger if exists wf_admin_push_new_customer_message on public.wf_help_messages;
create trigger wf_admin_push_new_customer_message after insert on public.wf_help_messages
for each row execute function public.wf_notify_admin_push();
