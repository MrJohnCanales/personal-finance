-- Preserve the transaction currency while posting the converted amount to its account.
alter table public.transactions add column account_currency text;
update public.transactions set account_currency = currency where account_id is not null;
alter table public.transactions drop constraint transactions_account_fk;
alter table public.transactions add constraint transactions_account_fk
  foreign key (user_id, account_id, account_currency) references public.accounts (user_id, id, currency);
alter table public.transactions add constraint transactions_account_currency_check
  check ((account_id is null and account_currency is null) or
    (account_id is not null and account_currency is not null and
      (currency = account_currency or (exchange_rate is not null and not from_savings))));

-- Runs after transaction_exchange_rate, which supplies the profile default when needed.
create or replace function public.validate_transaction_account_currency() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if auth.uid() is not null and new.user_id is distinct from auth.uid() then
    raise exception 'Transaction access denied' using errcode = '42501';
  end if;
  if new.account_id is null then
    new.account_currency := null;
    return new;
  end if;
  select a.currency into new.account_currency from public.accounts a
    where a.user_id = new.user_id and a.id = new.account_id;
  if not found then
    raise exception 'Select an account.' using errcode = '23503';
  end if;
  if new.currency <> new.account_currency then
    if new.from_savings then
      raise exception 'Select an account in the transaction currency.' using errcode = '23514';
    end if;
    if new.exchange_rate is null then
      raise exception 'Set an exchange rate in Settings.' using errcode = '23514';
    end if;
  end if;
  return new;
end;
$$;
revoke all on function public.validate_transaction_account_currency() from public, anon, authenticated;
create trigger transaction_validate_account_currency before insert or update on public.transactions
for each row execute function public.validate_transaction_account_currency();

-- Account balances and savings invariants use the amount in the account currency.
create or replace view public.account_activity with (security_invoker = true) as
  select t.user_id, t.account_id, t.transaction_date as activity_date,
    t.savings_goal_id as goal_id,
    case when t.kind = 'income' then public.convert_minor(t.amount_minor, t.currency, t.account_currency, t.exchange_rate)
      else -public.convert_minor(t.amount_minor, t.currency, t.account_currency, t.exchange_rate) end as total_delta,
    case when t.from_savings then -t.amount_minor::numeric else 0::numeric end as reserved_delta,
    false as contribution_source
  from public.transactions t where t.account_id is not null
  union all
  select tr.user_id, tr.from_account_id, tr.transfer_date, null::uuid,
    -tr.amount_minor::numeric, 0::numeric, false from public.transfers tr
  union all
  select tr.user_id, tr.to_account_id, tr.transfer_date, null::uuid,
    tr.amount_minor::numeric, 0::numeric, false from public.transfers tr
  union all
  select s.user_id, s.from_account_id, s.movement_date, s.goal_id,
    -s.amount_minor::numeric,
    case when s.kind = 'withdrawal' then -s.amount_minor::numeric else 0::numeric end,
    s.kind = 'contribution' from public.savings_movements s
  union all
  select s.user_id, s.to_account_id, s.movement_date, s.goal_id,
    s.amount_minor::numeric,
    case when s.kind = 'contribution' then s.amount_minor::numeric else 0::numeric end,
    false from public.savings_movements s;
