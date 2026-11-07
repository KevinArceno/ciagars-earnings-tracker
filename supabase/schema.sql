-- Run in your Supabase project's SQL editor.
create table if not exists public.ledger_entries (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('opening','work','advance')),
  description text not null,
  category text,
  quantity numeric(12,2),
  rate_cents integer,
  amount_cents integer not null check (amount_cents > 0),
  entry_date date,
  period_label text,
  source_code text,
  created_at timestamptz not null default now(),
  constraint work_math check (
    kind <> 'work' or
    (quantity is not null and quantity > 0 and rate_cents is not null and rate_cents >= 0)
  )
);

create index if not exists ledger_entries_user_id_idx on public.ledger_entries(user_id, id);
alter table public.ledger_entries enable row level security;

create policy "Read own ledger" on public.ledger_entries
for select to authenticated using ((select auth.uid()) = user_id);
create policy "Insert own ledger" on public.ledger_entries
for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Delete own ledger" on public.ledger_entries
for delete to authenticated using ((select auth.uid()) = user_id);
-- No UPDATE policy yet: correction is delete + new entry, keeping MVP simple.
