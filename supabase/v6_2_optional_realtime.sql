-- Optional staging-only setup. Existing RLS and grants are not changed.
-- Enable only after verifying ledger_entries SELECT RLS for worker and viewer roles.
-- Client subscribes to INSERT/UPDATE notifications and re-fetches via authenticated SELECT.
-- DELETE changes are picked up via polling rather than subscribing to DELETE payloads.
begin;
do $$ begin
 if not exists(select 1 from pg_publication where pubname='supabase_realtime') then
   raise exception 'Supabase Realtime publication missing; use dashboard setup or polling fallback';
 end if;
 if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='ledger_entries') then
   alter publication supabase_realtime add table public.ledger_entries;
 end if;
end $$;
commit;
