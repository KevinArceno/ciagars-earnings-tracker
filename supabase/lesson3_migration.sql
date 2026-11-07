-- LESSON 3: Run ONCE in Supabase SQL Editor AFTER exporting a CSV backup.
-- Preserves existing ledger_entries and all 14 imported history rows.
-- Audit snapshots are private per user; audit table is readable but NOT writable from client.

create table if not exists public.ledger_entry_audit (
  audit_id bigint generated always as identity primary key,
  entry_id bigint not null,
  user_id uuid not null,
  operation text not null check (operation in ('UPDATE', 'DELETE')),
  old_record jsonb not null,
  changed_at timestamptz not null default now()
);

alter table public.ledger_entry_audit enable row level security;

drop policy if exists "Read own ledger history" on public.ledger_entry_audit;
create policy "Read own ledger history" on public.ledger_entry_audit
for select to authenticated using ((select auth.uid()) = user_id);

create or replace function public.audit_ledger_changes()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.ledger_entry_audit (entry_id, user_id, operation, old_record)
  values (old.id, old.user_id, TG_OP, to_jsonb(old));
  return old;
end;
$$;

revoke all on function public.audit_ledger_changes() from public;

-- Rerunnable without duplicate triggers.
drop trigger if exists audit_ledger_update_delete on public.ledger_entries;
create trigger audit_ledger_update_delete
before update or delete on public.ledger_entries
for each row execute function public.audit_ledger_changes();

-- Clients can edit only their own entries (other users' entries remain protected).
drop policy if exists "Update own ledger" on public.ledger_entries;
create policy "Update own ledger" on public.ledger_entries
for update to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

-- Prevent changes to ID/owner outside authenticated ownership rules.
-- UPDATE policy also requires existing SELECT policy, which schema.sql provides.
