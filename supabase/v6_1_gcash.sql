-- Requires v6_payroll.sql. Run in staging first. No existing ledger rows changed.
begin;
create table if not exists public.v61_gcash_recipients (
 worker_id uuid primary key references auth.users(id) on delete restrict,
 mobile text not null check(mobile ~ '^09[0-9]{9}$')
);
alter table public.v61_gcash_recipients enable row level security;
revoke all on public.v61_gcash_recipients from public,anon,authenticated;
grant select,insert,update on public.v61_gcash_recipients to authenticated;
drop policy if exists v61_owner_recipients on public.v61_gcash_recipients;
create policy v61_owner_recipients on public.v61_gcash_recipients for all to authenticated
using (public.v6_can_payroll())
with check (public.v6_can_payroll() and exists(select 1 from public.app_users u where u.id=worker_id and u.role='worker'));
-- Prefix distinguishes new GCash payments from unstructured historical references.
-- A unique index, not a UI check, protects concurrent submissions. Existing duplicates
-- cause the migration to fail and roll back; do not delete financial history to resolve them.
create unique index if not exists v61_unique_gcash_reference on public.v6_payroll_receipts ((regexp_replace(reference,'[^0-9]','','g'))) where upper(btrim(reference)) like 'GCASH:%';
create or replace function public.v61_validate_gcash_reference() returns trigger language plpgsql set search_path='' as $$
begin
 if upper(btrim(new.reference)) like 'GCASH:%' and new.reference !~ '^GCASH:[0-9]{6,30}$' then
  raise exception 'Invalid GCash reference format';
 end if;
 return new;
end; $$;
drop trigger if exists v61_validate_gcash_reference on public.v6_payroll_receipts;
create trigger v61_validate_gcash_reference before insert on public.v6_payroll_receipts for each row execute function public.v61_validate_gcash_reference();
commit;
