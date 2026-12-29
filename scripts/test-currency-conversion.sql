-- Run on the local database as administrator. All synthetic records are rolled back.
begin;
insert into auth.users (id, email) values ('6ab2277c-518e-4105-b518-af99ff3a358b', 'currency-test@example.invalid');
set local role authenticated;
select set_config('request.jwt.claim.sub', '6ab2277c-518e-4105-b518-af99ff3a358b', true);

do $$
declare
  owner uuid := auth.uid();
  income_category uuid;
  expense_category uuid;
  expense_id uuid;
  report jsonb;
  dashboard jsonb;
  generated_id uuid;
  usd_account uuid;
  nio_account uuid;
begin
  insert into public.categories (name, kind) values ('Salary', 'income') returning id into income_category;
  insert into public.categories (name, kind) values ('Groceries', 'expense') returning id into expense_category;
  insert into public.accounts (name, kind, currency) values ('USD account', 'bank', 'USD') returning id into usd_account;
  insert into public.accounts (name, kind, currency) values ('NIO account', 'bank', 'NIO') returning id into nio_account;
  insert into public.transactions (category_id, account_id, kind, currency, amount_minor, transaction_date)
    values (income_category, usd_account, 'income', 'USD', 200000, '1900-01-01');
  insert into public.transactions (category_id, account_id, kind, currency, amount_minor, transaction_date)
    values (expense_category, nio_account, 'expense', 'NIO', 1095000, '1900-01-02') returning id into expense_id;
  insert into public.savings_movements (kind, from_account_id, to_account_id, currency, amount_minor, movement_date)
    values ('contribution', usd_account, usd_account, 'USD', 50000, '1900-01-01');

  begin
    perform public.consolidated_report_snapshot(owner, null, '1900-01-01', '1900-01-31', null, null, 'month');
    raise exception 'Expected missing exchange rate rejection';
  exception when invalid_parameter_value then
    if sqlerrm <> 'Set an exchange rate in Settings.' then raise; end if;
  end;

  perform public.save_currency_preferences(owner, 'USD', 365000);
  if (select exchange_rate from public.transactions where id = expense_id) <> 365000 then
    raise exception 'Existing transaction rate was not assigned';
  end if;
  insert into public.transactions (category_id, account_id, kind, currency, amount_minor, transaction_date)
    values (expense_category, nio_account, 'expense', 'NIO', 365000, '1900-01-03');
  insert into public.transactions (category_id, account_id, kind, currency, amount_minor, transaction_date, exchange_rate)
    values (expense_category, nio_account, 'expense', 'NIO', 200000, '1900-01-04', 400000);
  report := public.consolidated_report_snapshot(owner, null, '1900-01-01', '1900-01-31', null, null, 'month');
  if report->>'currency' <> 'USD' or report->'current'->>'income' <> '200000'
    or report->'current'->>'expenses' <> '45000' or report->'current'->>'net' <> '155000' then
    raise exception 'Mixed currency report totals are incorrect';
  end if;
  perform public.save_currency_preferences(owner, 'USD', 400000);
  if report is distinct from public.consolidated_report_snapshot(owner, null, '1900-01-01', '1900-01-31', null, null, 'month') then
    raise exception 'Default rate change modified historical totals';
  end if;
  insert into public.recurring_transactions (category_id, account_id, kind, currency, amount_minor, description, frequency, next_due_date, anchor_day, active)
    values (expense_category, nio_account, 'expense', 'NIO', 400000, 'Recurring test', 'monthly', '1900-02-01', 1, true) returning id into generated_id;
  perform public.generate_due_transactions(owner, '1900-02-01', generated_id);
  if not exists (select 1 from public.transactions where recurring_id = generated_id and exchange_rate = 400000) then
    raise exception 'Generated transaction did not capture the saved exchange rate';
  end if;
  dashboard := public.consolidated_dashboard_snapshot(owner, '1900-01-01', '1900-01-31');
  if dashboard->'summaries'->0->>'balance' <> '155000' then
    raise exception 'Combined dashboard balance is incorrect';
  end if;
  perform public.save_currency_preferences(owner, 'NIO', 400000);
  report := public.consolidated_report_snapshot(owner, null, '1900-01-01', '1900-01-31', null, null, 'month');
  if report->>'currency' <> 'NIO' or report->'current'->>'income' <> '7300000'
    or report->'current'->>'expenses' <> '1660000' then
    raise exception 'NIO report totals are incorrect';
  end if;
  raise notice 'Currency preferences, backfill, overrides, historical rates, recurring generation and mixed currency totals passed.';
end;
$$;
rollback;
