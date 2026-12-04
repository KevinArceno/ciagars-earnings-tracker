-- Optional V5 migration. Run once in the existing Supabase project, after backup.
-- Receipts survive ledger edits/deletes, so retrying a completed request never recreates it.
begin;
create table if not exists public.ledger_sync_receipts (
 user_id uuid not null references auth.users(id) on delete cascade,
 request_id uuid not null,
 created_at timestamptz not null default now(),
 primary key(user_id, request_id)
);
alter table public.ledger_sync_receipts enable row level security;
revoke all on public.ledger_sync_receipts from anon, authenticated;
-- SECURITY DEFINER uses a fixed search_path, explicit identity and role checks.
create or replace function public.sync_ledger_entry(p_request_id uuid,p_row jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); inserted integer;
begin
 if uid is null or not exists(select 1 from public.app_users where id=uid and role='worker') then
  raise exception 'Worker authentication required' using errcode='42501';
 end if;
 if p_request_id is null or (p_row->>'user_id')::uuid is distinct from uid then raise exception 'Invalid request owner'; end if;
 insert into public.ledger_sync_receipts(user_id,request_id) values(uid,p_request_id) on conflict do nothing;
 get diagnostics inserted = row_count;
 if inserted=0 then return; end if;
 insert into public.ledger_entries(user_id,kind,description,category,quantity,rate_cents,amount_cents,entry_date,period_label,source_code)
 values(uid,p_row->>'kind',p_row->>'description',p_row->>'category',(p_row->>'quantity')::numeric,(p_row->>'rate_cents')::integer,(p_row->>'amount_cents')::integer,(p_row->>'entry_date')::date,null,p_row->>'source_code');
end; $$;
revoke all on function public.sync_ledger_entry(uuid,jsonb) from public, anon;
grant execute on function public.sync_ledger_entry(uuid,jsonb) to authenticated;
commit;
