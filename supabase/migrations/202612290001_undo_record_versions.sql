-- Use an opaque token to guard undo operations without sending private row
-- values in REST query parameters. Refresh it on every record write.
create function public.refresh_undo_version()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  new.undo_version := pg_catalog.gen_random_uuid();
  return new;
end;
$$;
revoke all on function public.refresh_undo_version() from public, anon, authenticated;

do $$
declare relation text;
begin
  foreach relation in array array['transactions', 'categories', 'accounts', 'transfers', 'budgets', 'recurring_transactions', 'savings_goals', 'savings_movements'] loop
    execute format('alter table public.%I add column undo_version uuid not null default pg_catalog.gen_random_uuid()', relation);
    execute format('create trigger refresh_undo_version before insert or update on public.%I for each row execute function public.refresh_undo_version()', relation);
  end loop;
end;
$$;
