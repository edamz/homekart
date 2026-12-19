create table if not exists homekart_entries (
  id uuid default gen_random_uuid() primary key,
  month_key text not null,
  items text not null,
  amount numeric not null,
  created_at timestamptz default now()
);

create index if not exists idx_homekart_entries_month_key on homekart_entries(month_key);

alter table homekart_entries enable row level security;
