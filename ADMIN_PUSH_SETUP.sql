-- Wajiha Fusion Admin PWA Web Push subscriptions
-- Run this once in Supabase SQL Editor. No customer website tables or policies are changed.

create table if not exists public.admin_push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  admin_user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  expiration_time bigint,
  user_agent text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists admin_push_subscriptions_admin_user_id_idx
  on public.admin_push_subscriptions (admin_user_id);

alter table public.admin_push_subscriptions enable row level security;

-- Intentionally create no anon/authenticated policies.
-- Only the Admin Worker, using the Supabase service-role key, should read/write subscriptions.
