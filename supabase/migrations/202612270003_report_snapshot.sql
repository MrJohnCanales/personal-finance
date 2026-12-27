-- Exact, currency-scoped reporting aggregates with optional prior period.
create function public.report_snapshot(
  p_owner uuid,
  p_currency text,
  p_from date,
  p_to date,
  p_previous_from date,
  p_previous_to date,
  p_granularity text
)
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  snapshot jsonb;
begin
  if auth.uid() is null or p_owner is distinct from auth.uid() then
    raise exception 'Report access denied' using errcode = '42501';
  end if;
  if p_currency is null or p_currency not in ('NIO', 'USD')
    or p_granularity is null or p_granularity not in ('month', 'year')
    or p_to is null or (p_from is not null and p_from > p_to)
    or (p_previous_from is null) <> (p_previous_to is null)
    or (p_previous_from is not null and (
      p_from is null or p_previous_from > p_previous_to or p_previous_to >= p_from
    ))
  then
    raise exception 'Invalid report parameters' using errcode = '22023';
  end if;

  with current_records as materialized (
    select t.*
    from public.transactions t
    where t.user_id = p_owner and t.currency = p_currency
      and t.transaction_date <= p_to
      and (p_from is null or t.transaction_date >= p_from)
  ),
  current_totals as (
    select coalesce(sum(amount_minor) filter (where kind = 'income'), 0) as income,
      coalesce(sum(amount_minor) filter (where kind = 'expense'), 0) as expenses,
      count(*) as transaction_count
    from current_records
  ),
  previous_totals as (
    select coalesce(sum(t.amount_minor) filter (where t.kind = 'income'), 0) as income,
      coalesce(sum(t.amount_minor) filter (where t.kind = 'expense'), 0) as expenses,
      count(*) as transaction_count
    from public.transactions t
    where p_previous_from is not null and t.user_id = p_owner and t.currency = p_currency
      and t.transaction_date between p_previous_from and p_previous_to
  ),
  trend as (
    select date_trunc(p_granularity, transaction_date::timestamp)::date as bucket,
      coalesce(sum(amount_minor) filter (where kind = 'income'), 0) as income,
      coalesce(sum(amount_minor) filter (where kind = 'expense'), 0) as expenses,
      count(*) as transaction_count
    from current_records
    group by bucket
  ),
  categories as (
    select c.id, c.name, r.kind, sum(r.amount_minor) as amount, count(*) as transaction_count
    from current_records r
    join public.categories c on c.user_id = r.user_id and c.id = r.category_id and c.kind = r.kind
    group by c.id, c.name, r.kind
  )
  select jsonb_build_object(
    'currency', p_currency,
    'granularity', p_granularity,
    'current', (select jsonb_build_object(
      'income', t.income::text, 'expenses', t.expenses::text,
      'net', (t.income - t.expenses)::text, 'count', t.transaction_count
    ) from current_totals t),
    'previous', case when p_previous_from is null then null else
      (select jsonb_build_object(
        'income', t.income::text, 'expenses', t.expenses::text,
        'net', (t.income - t.expenses)::text, 'count', t.transaction_count
      ) from previous_totals t) end,
    'trend', coalesce((select jsonb_agg(jsonb_build_object(
      'date', t.bucket, 'income', t.income::text, 'expenses', t.expenses::text,
      'net', (t.income - t.expenses)::text, 'count', t.transaction_count
    ) order by t.bucket) from trend t), '[]'::jsonb),
    'categories', coalesce((select jsonb_agg(jsonb_build_object(
      'id', c.id, 'name', c.name, 'kind', c.kind, 'amount', c.amount::text, 'count', c.transaction_count
    ) order by c.kind, c.amount desc, c.name, c.id) from categories c), '[]'::jsonb)
  ) into snapshot;
  return snapshot;
end;
$$;

revoke all on function public.report_snapshot(uuid, text, date, date, date, date, text) from public, anon, authenticated;
grant execute on function public.report_snapshot(uuid, text, date, date, date, date, text) to authenticated;
