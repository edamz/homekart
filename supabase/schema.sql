-- Tables HomeKart uses, based on what the app code reads and writes.
-- Safe to run on an existing database: it only adds what is missing.

create table if not exists homekart_entries (
  id uuid default gen_random_uuid() primary key,
  env_key text not null default 'mine',
  month_key text not null,
  items text not null,
  amount numeric not null,
  entry_date date,
  deleted_at timestamptz,
  created_at timestamptz default now()
);

alter table homekart_entries add column if not exists env_key text not null default 'mine';

-- The live table once allowed only 'mine' and 'spouse'. People and separate budgets added in the
-- app have their own keys, which the app checks before saving.
alter table homekart_entries drop constraint if exists homekart_entries_env_key_check;
alter table homekart_entries add column if not exists entry_date date;
alter table homekart_entries add column if not exists deleted_at timestamptz;

create index if not exists idx_homekart_entries_month_key on homekart_entries(month_key);
create index if not exists idx_homekart_entries_env_month on homekart_entries(env_key, month_key);

-- Budgets, sharing, Adam's PIN and unlock attempt counters.
create table if not exists homekart_settings (
  key text primary key,
  value text not null,
  updated_at timestamptz default now()
);

-- No policies on purpose: only the server's service role key may read or write.
alter table homekart_entries enable row level security;
alter table homekart_settings enable row level security;
