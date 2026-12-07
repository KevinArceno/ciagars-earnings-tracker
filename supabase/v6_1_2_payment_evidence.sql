-- Staging first. Pause payroll during migration and upgrade old clients.
begin;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values
 ('worker-gcash-qr','worker-gcash-qr',false,5242880,array['image/png','image/jpeg','image/webp']),
 ('payroll-payment-evidence','payroll-payment-evidence',false,5242880,array['image/png','image/jpeg','image/webp'])
 on conflict(id) do update set public=false,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;
alter table public.v611_gcash_profiles add column if not exists qr_path text;
alter table public.v611_gcash_profiles add column if not exists approved_at timestamptz;
alter table public.v611_gcash_profiles add column if not exists approved_by uuid references auth.users(id);
create table if not exists public.v612_revisions(
 revision uuid primary key, worker_id uuid not null references auth.users(id), account_name text not null, mobile text not null, qr_path text, approved_at timestamptz, approved_by uuid references auth.users(id));
-- Legacy approvals have unknown approval metadata; do not invent it.
insert into public.v612_revisions select revision,worker_id,account_name,mobile,qr_path,approved_at,approved_by from public.v611_gcash_profiles where approved on conflict do nothing;
create table if not exists public.v612_preparations(
 request_id uuid primary key, actor_id uuid not null references auth.users(id), worker_id uuid not null references auth.users(id), revision uuid not null references public.v612_revisions(revision), amount_cents integer not null check(amount_cents>0), prepared_at timestamptz not null default now());
create table if not exists public.v612_receipt_details(
 ledger_id bigint primary key references public.v6_payroll_receipts(ledger_id), worker_id uuid not null references auth.users(id), revision uuid references public.v612_revisions(revision), masked_mobile text, evidence_path text unique, remarks text, recorded_by uuid references auth.users(id), recorded_at timestamptz not null default now());
insert into public.v612_receipt_details(ledger_id,worker_id,recorded_by,recorded_at) select ledger_id,worker_id,actor_id,created_at from public.v6_payroll_receipts on conflict do nothing;
alter table public.v612_revisions enable row level security;
alter table public.v612_preparations enable row level security;
alter table public.v612_receipt_details enable row level security;
revoke all on public.v612_revisions,public.v612_preparations,public.v612_receipt_details from public,anon,authenticated;
grant select on public.v612_receipt_details to authenticated;
drop policy if exists v612_receipt_read on public.v612_receipt_details;
create policy v612_receipt_read on public.v612_receipt_details for select to authenticated using(worker_id=auth.uid() or public.v6_can_payroll());
-- Restrictive guards protect these buckets even if another permissive policy exists.
drop policy if exists v612_private_read_guard on storage.objects;
create policy v612_private_read_guard on storage.objects as restrictive for select to public using (
 bucket_id not in ('worker-gcash-qr','payroll-payment-evidence') or (auth.uid() is not null and (
 (bucket_id='worker-gcash-qr' and ((storage.foldername(name))[1]=auth.uid()::text or (public.v6_can_payroll() and exists(select 1 from public.v611_gcash_profiles p where p.qr_path=storage.objects.name)))) or
 (bucket_id='payroll-payment-evidence' and (public.v6_can_payroll() or exists(select 1 from public.v612_receipt_details d where d.evidence_path=storage.objects.name and d.worker_id=auth.uid()))))));
drop policy if exists v612_private_read on storage.objects;
create policy v612_private_read on storage.objects for select to authenticated using(bucket_id in ('worker-gcash-qr','payroll-payment-evidence'));
drop policy if exists v612_private_insert_guard on storage.objects;
create policy v612_private_insert_guard on storage.objects as restrictive for insert to public with check (
 bucket_id not in ('worker-gcash-qr','payroll-payment-evidence') or (auth.uid() is not null and name ~ '^[0-9a-f-]+/[0-9a-f-]+\.(png|jpg|webp)$' and (
 (bucket_id='worker-gcash-qr' and (storage.foldername(name))[1]=auth.uid()::text and exists(select 1 from public.app_users where id=auth.uid() and role='worker')) or
 (bucket_id='payroll-payment-evidence' and public.v6_can_payroll() and exists(select 1 from public.v612_receipt_details d where d.ledger_id::text=(storage.foldername(name))[1] and d.evidence_path is null)))));
drop policy if exists v612_private_insert on storage.objects;
create policy v612_private_insert on storage.objects for insert to authenticated with check(bucket_id in ('worker-gcash-qr','payroll-payment-evidence'));
drop policy if exists v612_private_update_guard on storage.objects;
create policy v612_private_update_guard on storage.objects as restrictive for update to public using(bucket_id not in ('worker-gcash-qr','payroll-payment-evidence')) with check(bucket_id not in ('worker-gcash-qr','payroll-payment-evidence'));
-- No direct deletion: prevents attachment/deletion races. Orphans are reviewed by a privileged operator.
drop policy if exists v612_private_delete_guard on storage.objects;
create policy v612_private_delete_guard on storage.objects as restrictive for delete to public using(bucket_id not in ('worker-gcash-qr','payroll-payment-evidence'));
create or replace function public.v612_submit_profile(p_mobile text,p_name text,p_qr text) returns void language plpgsql security definer set search_path='' as $$
begin
 if not exists(select 1 from public.app_users where id=auth.uid() and role='worker') then raise exception 'Worker required'; end if;
 if p_qr is not null and (split_part(p_qr,'/',1)<>auth.uid()::text or not exists(select 1 from storage.objects where bucket_id='worker-gcash-qr' and name=p_qr)) then raise exception 'Invalid QR object'; end if;
 perform public.v611_submit_profile(p_mobile,p_name);
 update public.v611_gcash_profiles set qr_path=p_qr,approved_at=null,approved_by=null where worker_id=auth.uid();
end; $$;
revoke execute on function public.v611_submit_profile(text,text) from authenticated;
create or replace function public.v612_snapshot_approval() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.approved and (not old.approved or new.revision<>old.revision) then
 new.approved_at=now(); new.approved_by=auth.uid();
 insert into public.v612_revisions values(new.revision,new.worker_id,new.account_name,new.mobile,new.qr_path,new.approved_at,new.approved_by);
 end if; return new;
end; $$;
drop trigger if exists v612_snapshot_approval on public.v611_gcash_profiles;
create trigger v612_snapshot_approval before update on public.v611_gcash_profiles for each row execute function public.v612_snapshot_approval();
create or replace function public.v612_prepare(p_request uuid,p_worker uuid,p_revision uuid,p_amount integer) returns void language plpgsql security definer set search_path='' as $$
begin
 if not public.v6_can_payroll() or p_amount is null or p_amount<=0 then raise exception 'Invalid preparation'; end if;
 perform 1 from public.v611_gcash_profiles where worker_id=p_worker and revision=p_revision and approved for update;
 if not found then raise exception 'Recipient changed; reload before sending'; end if;
 insert into public.v612_preparations(request_id,actor_id,worker_id,revision,amount_cents) values(p_request,auth.uid(),p_worker,p_revision,p_amount);
end; $$;
-- Replace the old approval trigger: a previously prepared revision remains recordable after changes.
create or replace function public.v611_require_approval() returns trigger language plpgsql security definer set search_path='' as $$
declare prep public.v612_preparations%rowtype;
begin
 if upper(btrim(new.reference)) like 'GCASH:%' then
 select * into prep from public.v612_preparations where request_id=new.request_id and actor_id=new.actor_id and worker_id=new.worker_id and amount_cents=new.amount_cents;
 if not found then raise exception 'Prepared approved recipient required'; end if;
 end if; return new;
end; $$;
create or replace function public.v612_record(p_request uuid,p_worker uuid,p_amount integer,p_date date,p_reference text,p_remarks text default null) returns bigint language plpgsql security definer set search_path='' as $$
declare lid bigint; prep public.v612_preparations%rowtype; rev public.v612_revisions%rowtype;
begin
 if not public.v6_can_payroll() or length(coalesce(p_remarks,''))>500 then raise exception 'Invalid payment'; end if;
 lid=public.v6_record_payroll(p_request,p_worker,p_amount,p_date,p_reference);
 if upper(btrim(p_reference)) like 'GCASH:%' then
 select * into prep from public.v612_preparations where request_id=p_request;
 if found then select * into rev from public.v612_revisions where revision=prep.revision; end if;
 end if;
 insert into public.v612_receipt_details(ledger_id,worker_id,revision,masked_mobile,remarks,recorded_by) values(lid,p_worker,rev.revision,case when rev.mobile is not null then '09•••••'||right(rev.mobile,4) end,p_remarks,auth.uid()) on conflict(ledger_id) do nothing;
 return lid;
end; $$;
revoke execute on function public.v6_record_payroll(uuid,uuid,integer,date,text) from authenticated;
create or replace function public.v612_attach(p_ledger bigint,p_path text) returns void language plpgsql security definer set search_path='' as $$
begin
 if not public.v6_can_payroll() then raise exception 'Payroll administrator required'; end if;
 if split_part(p_path,'/',1)<>p_ledger::text or not exists(select 1 from storage.objects where bucket_id='payroll-payment-evidence' and name=p_path) then raise exception 'Invalid evidence object'; end if;
 update public.v612_receipt_details set evidence_path=p_path where ledger_id=p_ledger and (evidence_path is null or evidence_path=p_path);
 if not found then raise exception 'Receipt unavailable or evidence already attached'; end if;
end; $$;
revoke all on function public.v612_submit_profile(text,text,text),public.v612_prepare(uuid,uuid,uuid,integer),public.v612_record(uuid,uuid,integer,date,text,text),public.v612_attach(bigint,text),public.v612_snapshot_approval() from public,anon,authenticated;
grant execute on function public.v612_submit_profile(text,text,text),public.v612_prepare(uuid,uuid,uuid,integer),public.v612_record(uuid,uuid,integer,date,text,text),public.v612_attach(bigint,text) to authenticated;
commit;
