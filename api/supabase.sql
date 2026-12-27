create table if not exists public.focusiq_accounts (
 account_id text primary key,
 state text not null
);
alter table public.focusiq_accounts enable row level security;
revoke all on public.focusiq_accounts from anon, authenticated;
