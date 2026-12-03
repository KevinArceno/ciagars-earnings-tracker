-- Only run if the Lesson 3 audit migration is installed and updates are not persisting.
-- The old BEFORE UPDATE trigger returned OLD, silently discarding modifications.
-- Review existing trigger/function and back up records before applying.
create or replace function public.audit_ledger_changes()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.ledger_entry_audit (entry_id, user_id, operation, old_record)
  values (old.id, old.user_id, TG_OP, to_jsonb(old));
  if TG_OP = 'DELETE' then return old; end if;
  return new;
end;
$$;
revoke all on function public.audit_ledger_changes() from public;
