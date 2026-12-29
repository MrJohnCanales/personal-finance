-- Read-only catalog verification. Run as a database administrator, separately
-- from the public API tests that verify ordinary authenticated user isolation.
begin read only;

do $$
declare
  table_name text;
  table_oid regclass;
  function_signature text;
  function_oid regprocedure;
  private_tables constant text[] := array[
    'profiles', 'categories', 'transactions', 'accounts', 'transfers',
    'budgets', 'recurring_transactions', 'savings_goals', 'savings_movements'
  ];
  client_functions constant text[] := array[
    'public.dashboard_snapshot(uuid,date,date)',
    'public.report_snapshot(uuid,text,date,date,date,date,text)',
    'public.account_balances(uuid,date)',
    'public.savings_snapshot(uuid,date)',
    'public.savings_period_snapshot(uuid,date,date,date,date,text)',
    'public.budget_snapshot(uuid,date)',
    'public.generate_due_transactions(uuid,date,uuid)',
    'public.consolidated_dashboard_snapshot(uuid,date,date)',
    'public.consolidated_report_snapshot(uuid,text,date,date,date,date,text)',
    'public.convert_minor(bigint,text,text,integer)',
    'public.save_currency_preferences(uuid,text,integer)'
  ];
  internal_functions constant text[] := array[
    'public.apply_transaction_exchange_rate()',
    'public.require_financial_account()',
    'public.lock_savings_owner()',
    'public.lock_savings_admin_owner()',
    'public.validate_savings_balances()',
    'public.preserve_legacy_savings_amount()'
  ];
begin
  if exists (
    select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('r', 'p')
      and not (c.relname = any(private_tables))
  ) then
    raise exception 'Unexpected public table requires security review';
  end if;

  foreach table_name in array private_tables loop
    table_oid := to_regclass(format('public.%I', table_name));
    if table_oid is null or not exists (
      select 1 from pg_class where oid = table_oid and relrowsecurity
    ) then
      raise exception 'Missing table or RLS: %', table_name;
    end if;
    if has_table_privilege('anon', table_oid, 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER') then
      raise exception 'Unexpected anonymous table privilege: %', table_name;
    end if;
    if not has_table_privilege('authenticated', table_oid, 'SELECT')
      or not has_table_privilege('authenticated', table_oid, 'INSERT')
      or not has_table_privilege('authenticated', table_oid, 'UPDATE')
      or has_table_privilege('authenticated', table_oid, 'DELETE') <> (table_name <> 'profiles')
      or has_table_privilege('authenticated', table_oid, 'TRUNCATE, REFERENCES, TRIGGER') then
      raise exception 'Unexpected authenticated table privileges: %', table_name;
    end if;
    if not exists (select 1 from pg_policy where polrelid = table_oid)
      or exists (
        select 1 from pg_policy where polrelid = table_oid
          and polroles <> array[(select oid from pg_roles where rolname = 'authenticated')]
      ) then
      raise exception 'Missing policy or unexpected policy role: %', table_name;
    end if;
  end loop;

  table_oid := to_regclass('public.account_activity');
  if table_oid is null or not exists (
    select 1 from pg_class where oid = table_oid and relkind = 'v'
      and 'security_invoker=true' = any(reloptions)
  ) or has_table_privilege('anon', table_oid, 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER')
    or not has_table_privilege('authenticated', table_oid, 'SELECT')
    or has_table_privilege('authenticated', table_oid, 'INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER') then
    raise exception 'Unsafe account activity view or grants';
  end if;

  foreach function_signature in array client_functions loop
    function_oid := to_regprocedure(function_signature);
    if function_oid is null or not exists (
      select 1 from pg_proc where oid = function_oid and not prosecdef
        and 'search_path=""' = any(proconfig)
    ) then
      raise exception 'Missing invoker function or unsafe search path: %', function_signature;
    end if;
    if has_function_privilege('anon', function_oid, 'EXECUTE')
      or not has_function_privilege('authenticated', function_oid, 'EXECUTE') then
      raise exception 'Unexpected function grants: %', function_signature;
    end if;
  end loop;

  function_oid := to_regprocedure('public.create_user_profile()');
  if function_oid is null or not exists (
    select 1 from pg_proc where oid = function_oid and prosecdef
      and 'search_path=""' = any(proconfig)
  ) or has_function_privilege('anon', function_oid, 'EXECUTE')
    or has_function_privilege('authenticated', function_oid, 'EXECUTE') then
    raise exception 'Unsafe profile trigger function';
  end if;

  foreach function_signature in array internal_functions loop
    function_oid := to_regprocedure(function_signature);
    if function_oid is null or not exists (
      select 1 from pg_proc where oid = function_oid and not prosecdef
        and 'search_path=""' = any(proconfig)
    ) or has_function_privilege('anon', function_oid, 'EXECUTE')
      or has_function_privilege('authenticated', function_oid, 'EXECUTE') then
      raise exception 'Unsafe internal trigger function: %', function_signature;
    end if;
  end loop;

  foreach table_name in array array['accounts', 'transactions', 'transfers', 'savings_movements'] loop
    if (select count(*) from pg_trigger where tgrelid = to_regclass(format('public.%I', table_name))
      and tgenabled = 'O' and tgname in ('savings_owner_lock', 'savings_admin_owner_lock',
        'savings_validate_insert', 'savings_validate_update', 'savings_validate_delete')) <> 5 then
      raise exception 'Missing savings balance validation triggers: %', table_name;
    end if;
  end loop;

  raise notice 'RLS, least-privilege grants, the derived activity view and internal savings triggers verified.';
end;
$$;

rollback;
