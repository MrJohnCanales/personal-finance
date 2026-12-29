-- Savings allocations retain the account currency. Monthly flow totals and closing
-- account balances are separate from consolidated income and expense reporting.
create function public.savings_period_snapshot(
  p_owner uuid,
  p_from date,
  p_to date,
  p_previous_from date default null,
  p_previous_to date default null,
  p_granularity text default null
)
returns jsonb
language plpgsql stable security invoker set search_path = ''
as $$
declare result jsonb;
begin
  if auth.uid() is null or p_owner is distinct from auth.uid() then
    raise exception 'Savings report access denied' using errcode = '42501';
  end if;
  if p_to is null or (p_from is not null and p_from > p_to)
    or (p_previous_from is null) <> (p_previous_to is null)
    or (p_previous_from is not null and (
      p_from is null or p_previous_from > p_previous_to or p_previous_to >= p_from
    ))
    or (p_granularity is not null and p_granularity not in ('month', 'year')) then
    raise exception 'Invalid savings report parameters' using errcode = '22023';
  end if;

  with currencies(currency) as (values ('NIO'::text), ('USD'::text)),
  periods(label, from_date, to_date) as (
    values ('current'::text, p_from, p_to), ('previous'::text, p_previous_from, p_previous_to)
  ),
  active_periods as (
    select * from periods where to_date is not null
  ),
  operations as materialized (
    select s.currency, s.movement_date as activity_date, s.kind, s.amount_minor::numeric as amount
    from public.savings_movements s where s.user_id = p_owner and s.movement_date <= p_to
    union all
    select t.currency, t.transaction_date, 'expense'::text, t.amount_minor::numeric
    from public.transactions t where t.user_id = p_owner and t.from_savings and t.transaction_date <= p_to
  ),
  flows as (
    select p.label, c.currency,
      coalesce(sum(o.amount) filter (where o.kind = 'contribution'), 0) as saved,
      coalesce(sum(o.amount) filter (where o.kind = 'withdrawal'), 0) as withdrawn,
      coalesce(sum(o.amount) filter (where o.kind = 'expense'), 0) as spent
    from active_periods p cross join currencies c
    left join operations o on o.currency = c.currency and o.activity_date <= p.to_date
      and (p.from_date is null or o.activity_date >= p.from_date)
    group by p.label, c.currency
  ),
  -- Reuse the exact account balance calculation, including opening balances and transfers.
  closing_balances as (
    select p.label, a.currency, sum(b.balance) as total, sum(b.available) as available, sum(b.reserved) as reserved
    from active_periods p
    cross join lateral jsonb_to_recordset(public.account_balances(p_owner, p.to_date))
      as b(id uuid, balance numeric, available numeric, reserved numeric)
    join public.accounts a on a.id = b.id and a.user_id = p_owner
    group by p.label, a.currency
  ),
  period_rows as (
    select f.label, f.currency, jsonb_build_object(
      'currency', f.currency,
      'saved', f.saved::text,
      'withdrawn', f.withdrawn::text,
      'spent', f.spent::text,
      'net', (f.saved - f.withdrawn - f.spent)::text,
      'opening_reserved', (coalesce(b.reserved, 0) - f.saved + f.withdrawn + f.spent)::text,
      'reserved', coalesce(b.reserved, 0)::text,
      'available', coalesce(b.available, 0)::text,
      'total', coalesce(b.total, 0)::text
    ) as metric
    from flows f left join closing_balances b on b.label = f.label and b.currency = f.currency
  ),
  trend as (
    select o.currency, date_trunc(p_granularity, o.activity_date::timestamp)::date as bucket,
      coalesce(sum(o.amount) filter (where o.kind = 'contribution'), 0) as saved,
      coalesce(sum(o.amount) filter (where o.kind = 'withdrawal'), 0) as withdrawn,
      coalesce(sum(o.amount) filter (where o.kind = 'expense'), 0) as spent
    from operations o
    where p_granularity is not null and (p_from is null or o.activity_date >= p_from)
    group by o.currency, bucket
  )
  select jsonb_build_object(
    'current', (select jsonb_agg(metric order by currency) from period_rows where label = 'current'),
    'previous', (select jsonb_agg(metric order by currency) from period_rows where label = 'previous'),
    'trend', coalesce((select jsonb_agg(jsonb_build_object(
      'currency', currency, 'date', bucket,
      'saved', saved::text, 'withdrawn', withdrawn::text, 'spent', spent::text,
      'net', (saved - withdrawn - spent)::text
    ) order by bucket, currency) from trend), '[]'::jsonb)
  ) into result;
  return result;
end;
$$;

revoke all on function public.savings_period_snapshot(uuid,date,date,date,date,text) from public, anon, authenticated;
grant execute on function public.savings_period_snapshot(uuid,date,date,date,date,text) to authenticated;
