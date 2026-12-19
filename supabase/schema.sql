-- Run once in Supabase: SQL Editor -> New query -> paste -> Run.

-- Written ONLY by the Stripe webhook (service role). Members can read their own row.
create table if not exists public.subscriptions (
  user_id uuid primary key references auth.users on delete cascade,
  stripe_customer_id text unique,
  stripe_subscription_id text unique,
  status text not null,
  current_period_end timestamptz,
  updated_at timestamptz not null default now()
);
alter table public.subscriptions enable row level security;
create policy "read own subscription" on public.subscriptions
  for select using (auth.uid() = user_id);
-- Deliberately no insert/update/delete policies: browsers can never edit this table.

-- Saved analysis results (aggregates only: counts, percentages, dates, names/labels).
-- Raw chat text is never sent to the server.
create table if not exists public.analyses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  title text not null,
  unlocked boolean not null default false,
  result jsonb not null,
  created_at timestamptz not null default now()
);
alter table public.analyses enable row level security;
create policy "read own analyses" on public.analyses
  for select using (auth.uid() = user_id);
create policy "save own analyses" on public.analyses
  for insert with check (auth.uid() = user_id);
create policy "delete own analyses" on public.analyses
  for delete using (auth.uid() = user_id);
