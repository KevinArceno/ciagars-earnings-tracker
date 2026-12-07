-- Requires V6 and V6.1. Run in staging first. No historical ledger changes.
begin;
create table if not exists public.v611_gcash_profiles (
 worker_id uuid primary key references auth.users(id) on delete restrict,
 mobile text not null check (mobile ~ '^09[0-9]{9}$'),
 account_name text not null check (length(btrim(account_name)) between 2 and 100),
 revision uuid not null default gen_random_uuid(),
 approved boolean not null default false,
 updated_at timestamptz not null default now()
);
alter table public.v611_gcash_profiles enable row level security;
revoke all on public.v611_gcash_profiles from public, anon, authenticated;
grant select on public.v611_gcash_profiles to authenticated;
drop policy if exists v611_profile_read on public.v611_gcash_profiles;
create policy v611_profile_read on public.v611_gcash_profiles for select to authenticated using (worker_id=auth.uid() or public.v6_can_payroll());
create or replace function public.v611_submit_profile(p_mobile text,p_name text) returns void language plpgsql security definer set search_path='' as $$
begin
 if not exists(select 1 from public.app_users where id=auth.uid() and role='worker') then raise exception 'Worker account required' using errcode='42501'; end if;
 insert into public.v611_gcash_profiles(worker_id,mobile,account_name) values(auth.uid(),p_mobile,btrim(p_name))
 on conflict(worker_id) do update set mobile=excluded.mobile,account_name=excluded.account_name,revision=gen_random_uuid(),approved=false,updated_at=now();
end; $$;
create or replace function public.v611_approve_profile(p_worker uuid,p_revision uuid) returns void language plpgsql security definer set search_path='' as $$
declare recipient text;
begin
 if not public.v6_can_payroll() then raise exception 'Payroll administrator required' using errcode='42501'; end if;
 update public.v611_gcash_profiles set approved=true where worker_id=p_worker and revision=p_revision and exists(select 1 from public.app_users where id=p_worker and role='worker') returning mobile into recipient;
 if not found then raise exception 'Profile changed or unavailable; reload before approval'; end if;
 insert into public.v61_gcash_recipients(worker_id,mobile) values(p_worker,recipient) on conflict(worker_id) do update set mobile=excluded.mobile;
end; $$;
revoke all on function public.v611_submit_profile(text,text),public.v611_approve_profile(uuid,uuid) from public,anon;
grant execute on function public.v611_submit_profile(text,text),public.v611_approve_profile(uuid,uuid) to authenticated;
-- Retire direct owner edits; worker submissions must go through review.
revoke insert,update on public.v61_gcash_recipients from authenticated;
-- Existing receipts and retries are unaffected. New GCash receipts require approval.
create or replace function public.v611_require_approval() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if upper(btrim(new.reference)) like 'GCASH:%' then
  perform 1 from public.v611_gcash_profiles where worker_id=new.worker_id and approved for update;
  if not found then raise exception 'Approved worker GCash profile required'; end if;
 end if;
 return new;
end; $$;
revoke all on function public.v611_require_approval() from public,anon,authenticated;
drop trigger if exists v611_require_approval on public.v6_payroll_receipts;
create trigger v611_require_approval before insert on public.v6_payroll_receipts for each row execute function public.v611_require_approval();
-- Minimal private audit metadata (no historical wallet numbers retained).
create table if not exists public.v611_profile_events (
 id bigint generated always as identity primary key,
 worker_id uuid not null references auth.users(id) on delete restrict,
 actor_id uuid not null references auth.users(id) on delete restrict,
 revision uuid not null,
 event text not null check(event in ('submitted','approved')),
 created_at timestamptz not null default now()
);
alter table public.v611_profile_events enable row level security;
revoke all on public.v611_profile_events from public,anon,authenticated;
grant select on public.v611_profile_events to authenticated;
drop policy if exists v611_event_read on public.v611_profile_events;
create policy v611_event_read on public.v611_profile_events for select to authenticated using(worker_id=auth.uid() or public.v6_can_payroll());
create or replace function public.v611_log_profile() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if TG_OP='INSERT' or old.revision is distinct from new.revision or old.approved is distinct from new.approved then
  insert into public.v611_profile_events(worker_id,actor_id,revision,event) values(new.worker_id,auth.uid(),new.revision,case when new.approved then 'approved' else 'submitted' end);
 end if;
 return new;
end; $$;
revoke all on function public.v611_log_profile() from public,anon,authenticated;
drop trigger if exists v611_log_profile on public.v611_gcash_profiles;
create trigger v611_log_profile after insert or update on public.v611_gcash_profiles for each row execute function public.v611_log_profile();
create table if not exists public.v611_payment_ack (
 ledger_id bigint primary key references public.v6_payroll_receipts(ledger_id) on delete restrict,
 worker_id uuid not null references auth.users(id) on delete restrict,
 acknowledged_at timestamptz not null default now()
);
alter table public.v611_payment_ack enable row level security;
revoke all on public.v611_payment_ack from public,anon,authenticated;
grant select on public.v611_payment_ack to authenticated;
drop policy if exists v611_ack_read on public.v611_payment_ack;
create policy v611_ack_read on public.v611_payment_ack for select to authenticated using(worker_id=auth.uid() or public.v6_can_payroll());
create or replace function public.v611_ack_payment(p_ledger bigint) returns void language plpgsql security definer set search_path='' as $$
begin
 if not exists(select 1 from public.app_users where id=auth.uid() and role='worker') or not exists(select 1 from public.v6_payroll_receipts where ledger_id=p_ledger and worker_id=auth.uid()) then raise exception 'Own payroll receipt required' using errcode='42501'; end if;
 insert into public.v611_payment_ack(ledger_id,worker_id) values(p_ledger,auth.uid()) on conflict do nothing;
end; $$;
revoke all on function public.v611_ack_payment(bigint) from public,anon;
grant execute on function public.v611_ack_payment(bigint) to authenticated;
commit;
