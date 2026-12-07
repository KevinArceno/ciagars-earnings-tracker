-- V6 payroll foundation. Run in staging after V5.2, before production activation.
-- Existing clients MUST be upgraded before any payroll records are created.
begin;
create table if not exists public.v6_payroll_admins (
 user_id uuid primary key references auth.users(id) on delete restrict
);
alter table public.v6_payroll_admins enable row level security;
revoke all on public.v6_payroll_admins from public, anon, authenticated;
create table if not exists public.v6_payroll_receipts (
 request_id uuid primary key,
 actor_id uuid not null references auth.users(id) on delete restrict,
 worker_id uuid not null references auth.users(id) on delete restrict,
 ledger_id bigint not null unique references public.ledger_entries(id) on delete restrict,
 amount_cents integer not null check(amount_cents>0),
 payment_date date not null,
 reference text not null,
 created_at timestamptz not null default now()
);
alter table public.v6_payroll_receipts enable row level security;
revoke all on public.v6_payroll_receipts from public, anon, authenticated;
create or replace function public.v6_can_payroll() returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.v6_payroll_admins a join public.app_users u on u.id=a.user_id where a.user_id=auth.uid() and u.role='viewer');
$$;
revoke all on function public.v6_can_payroll() from public,anon;
grant execute on function public.v6_can_payroll() to authenticated;
alter table public.ledger_entries drop constraint if exists ledger_entries_kind_check;
alter table public.ledger_entries add constraint ledger_entries_kind_check check(kind in ('opening','work','advance','payroll'));
-- RPC is the only authenticated path for payroll insert; rows are append-only.
create or replace function public.v6_guard_payroll() returns trigger language plpgsql set search_path='' as $$
begin
 if TG_OP in ('UPDATE','DELETE') then
  if old.kind='payroll' then raise exception 'Payroll records cannot be edited or deleted'; end if;
 end if;
 if TG_OP='DELETE' then return old; end if;
 if new.kind='payroll' then
  if TG_OP<>'INSERT' or not public.v6_can_payroll() or current_user <> (select pg_get_userbyid(proowner) from pg_proc where oid='public.v6_record_payroll(uuid,uuid,integer,date,text)'::regprocedure) then
   raise exception 'Payroll requires authorized settlement RPC' using errcode='42501';
  end if;
 end if;
 return new;
end; $$;
create or replace function public.v6_record_payroll(p_request uuid,p_worker uuid,p_amount integer,p_date date,p_reference text)
returns bigint language plpgsql security definer set search_path='' as $$
declare existing public.v6_payroll_receipts%rowtype; balance bigint; entry_id bigint; actor uuid:=auth.uid(); ref text:=btrim(p_reference);
begin
 if not public.v6_can_payroll() then raise exception 'Payroll administrator required' using errcode='42501'; end if;
 if p_request is null or p_worker is null or p_amount is null or p_amount<=0 or p_date is null or ref is null or length(ref)<1 or length(ref)>120 then raise exception 'Invalid payment details'; end if;
 -- Serialize settlements and ordinary ledger writes while checking the confirmed balance.
 lock table public.ledger_entries in share row exclusive mode;
 select * into existing from public.v6_payroll_receipts where request_id=p_request;
 if found then
  if existing.actor_id<>actor or existing.worker_id<>p_worker or existing.amount_cents<>p_amount or existing.payment_date<>p_date or existing.reference<>ref then raise exception 'Request ID already used for different payment'; end if;
  return existing.ledger_id;
 end if;
 if p_date<>(now() at time zone 'Asia/Manila')::date then raise exception 'New payroll must use today in Philippine time'; end if;
 if not exists(select 1 from public.app_users where id=p_worker and role='worker') then raise exception 'Worker not found'; end if;
 select coalesce(sum(case when kind in ('advance','payroll') then -amount_cents::bigint else amount_cents::bigint end),0) into balance from public.ledger_entries where user_id=p_worker and (entry_date is null or entry_date<=p_date);
 if p_amount>balance then raise exception 'Payment exceeds confirmed outstanding balance'; end if;
 insert into public.ledger_entries(user_id,kind,description,amount_cents,entry_date,source_code) values(p_worker,'payroll','Payroll payment',p_amount,p_date,ref) returning id into entry_id;
 insert into public.v6_payroll_receipts(request_id,actor_id,worker_id,ledger_id,amount_cents,payment_date,reference) values(p_request,actor,p_worker,entry_id,p_amount,p_date,ref);
 return entry_id;
end; $$;
revoke all on function public.v6_record_payroll(uuid,uuid,integer,date,text) from public,anon;
grant execute on function public.v6_record_payroll(uuid,uuid,integer,date,text) to authenticated;
drop trigger if exists v6_guard_payroll on public.ledger_entries;
create trigger v6_guard_payroll before insert or update or delete on public.ledger_entries for each row execute function public.v6_guard_payroll();
commit;
-- No admins are automatically granted. After all clients upgraded, grant explicitly via SQL Editor:
-- insert into public.v6_payroll_admins(user_id) select id from public.app_users where role='viewer' and email='YOUR_VERIFIED_OWNER_EMAIL' on conflict do nothing;
