-- Optional, review in staging and back up first. Preserves ledger rows and prior audit history.
begin;
create table if not exists public.ledger_entry_audit (
 audit_id bigint generated always as identity primary key, entry_id bigint not null,
 user_id uuid not null, operation text not null check(operation in ('UPDATE','DELETE')),
 old_record jsonb not null, changed_at timestamptz not null default now());
alter table public.ledger_entry_audit enable row level security;
revoke all on public.ledger_entry_audit from anon, authenticated;
grant select on public.ledger_entry_audit to authenticated;
drop policy if exists "Read own ledger history" on public.ledger_entry_audit;
create policy "Read own ledger history" on public.ledger_entry_audit for select to authenticated using (auth.uid()=user_id);
drop policy if exists "V52 viewer audit read" on public.ledger_entry_audit;
create policy "V52 viewer audit read" on public.ledger_entry_audit for select to authenticated using (exists(select 1 from public.app_users where id=auth.uid() and role='viewer'));
create or replace function public.audit_ledger_changes() returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into public.ledger_entry_audit(entry_id,user_id,operation,old_record) values(old.id,old.user_id,TG_OP,to_jsonb(old));
 if TG_OP='DELETE' then return old; end if;
 return new;
end; $$;
revoke all on function public.audit_ledger_changes() from public,anon,authenticated;
drop trigger if exists audit_ledger_update_delete on public.ledger_entries;
create trigger audit_ledger_update_delete before update or delete on public.ledger_entries for each row execute function public.audit_ledger_changes();
-- Reject invalid new writes, without retroactively changing legacy rows.
create or replace function public.v52_validate_ledger() returns trigger language plpgsql set search_path='' as $$
begin
 if TG_OP='UPDATE' then
  if new.user_id is distinct from old.user_id or new.id is distinct from old.id then raise exception 'Entry identity cannot change'; end if;
 end if;
 if new.description is null or btrim(new.description)='' or new.amount_cents is null or new.amount_cents<=0 then raise exception 'Invalid ledger description or amount'; end if;
 if new.entry_date is null then
  if TG_OP='INSERT' then raise exception 'New entries require a date'; end if;
  if old.entry_date is not null then raise exception 'Existing date cannot be removed'; end if;
 elsif new.entry_date > (now() at time zone 'Asia/Manila')::date or new.entry_date < date '1900-01-01' then raise exception 'Invalid accounting date'; end if;
 if new.kind='work' then
  if new.quantity is null or new.quantity<=0 or new.rate_cents is null or new.rate_cents<=0 or round(new.quantity*new.rate_cents)<>new.amount_cents then raise exception 'Work amount must match quantity and rate'; end if;
 end if;
 return new;
end; $$;
drop trigger if exists v52_validate_ledger on public.ledger_entries;
create trigger v52_validate_ledger before insert or update on public.ledger_entries for each row execute function public.v52_validate_ledger();
commit;
