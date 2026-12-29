-- Local administrator verification. Simulate a goal created before automatic tracking.
-- The synthetic user, historical record and all subsequent activity are rolled back.
begin;
insert into auth.users (id, email) values ('17cd85a2-67f2-4406-b1fa-513e75e6cd99', 'savings-migration-test@example.invalid');
alter table public.savings_goals disable trigger preserve_legacy_savings_amount;
insert into public.savings_goals (id, user_id, name, currency, target_minor, saved_minor)
values ('4c9d423c-4422-4ccc-9e7f-60390684bbd7', '17cd85a2-67f2-4406-b1fa-513e75e6cd99', 'Legacy goal', 'USD', 100000, 30000);
alter table public.savings_goals enable trigger preserve_legacy_savings_amount;
set local role authenticated;
select set_config('request.jwt.claim.sub', '17cd85a2-67f2-4406-b1fa-513e75e6cd99', true);

do $$
declare
  owner_id uuid := auth.uid();
  goal_id uuid := '4c9d423c-4422-4ccc-9e7f-60390684bbd7';
  account_id uuid;
  category_id uuid;
  snapshot jsonb;
begin
  insert into public.accounts (name, kind, currency, opening_balance_minor)
    values ('Migration account', 'bank', 'USD', 100000) returning id into account_id;
  if public.savings_snapshot(owner_id, '1905-01-01') <> '[]'::jsonb then
    raise exception 'Manual history must not create reserved money';
  end if;
  update public.savings_goals set name = 'Updated legacy goal', target_minor = 120000 where id = goal_id;
  if (select saved_minor from public.savings_goals where id = goal_id) <> 30000 then
    raise exception 'Legacy savings value was changed by goal metadata edit';
  end if;
  begin
    update public.savings_goals set saved_minor = 0 where id = goal_id;
    raise exception 'Expected immutable legacy savings value';
  exception when check_violation then null;
  end;
  begin
    update public.savings_goals set currency = 'NIO' where id = goal_id;
    raise exception 'Expected immutable legacy savings currency';
  exception when check_violation then null;
  end;

  insert into public.savings_movements (kind, from_account_id, to_account_id, goal_id, currency, amount_minor, movement_date)
    values ('contribution', account_id, account_id, goal_id, 'USD', 30000, '1905-01-01');
  snapshot := public.savings_snapshot(owner_id, '1905-01-01');
  if snapshot->0->>'reserved' <> '30000' or jsonb_array_length(snapshot) <> 1 then
    raise exception 'Goal progress must count actual allocation only';
  end if;
  if public.account_balances(owner_id, '1905-01-01')->0->>'balance' <> '100000' then
    raise exception 'Allocating historical savings must preserve total account funds';
  end if;
  insert into public.savings_movements (kind, from_account_id, to_account_id, goal_id, currency, amount_minor, movement_date)
    values ('withdrawal', account_id, account_id, goal_id, 'USD', 10000, '1905-01-02');
  insert into public.categories (name, kind) values ('Migration expense', 'expense') returning id into category_id;
  insert into public.transactions (account_id, category_id, kind, currency, amount_minor, transaction_date, from_savings, savings_goal_id)
    values (account_id, category_id, 'expense', 'USD', 5000, '1905-01-03', true, goal_id);
  snapshot := public.savings_snapshot(owner_id, '1905-01-03');
  if snapshot->0->>'reserved' <> '15000' then
    raise exception 'Withdrawal and savings-funded expense must reduce goal progress';
  end if;
  if (select saved_minor from public.savings_goals where id = goal_id) <> 30000 then
    raise exception 'Ledger activity must preserve the original manual reference';
  end if;
  raise notice 'Legacy goal value and currency preserved; goal progress derives solely from actual reserved funds.';
end;
$$;
rollback;
