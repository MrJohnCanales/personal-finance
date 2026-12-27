-- Read-only dashboard aggregates. All sums are exact PostgreSQL numeric values
-- serialized as strings to preserve totals beyond JavaScript's safe integers.
create function public.dashboard_snapshot(p_owner uuid, p_from date, p_to date)
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  snapshot jsonb;
begin
  if p_owner is distinct from auth.uid() or auth.uid() is null then
    raise exception 'Dashboard access denied' using errcode = '42501';
  end if;
  if p_to is null or (p_from is not null and p_from > p_to) then
    raise exception 'Invalid dashboard date range' using errcode = '22023';
  end if;

  with currencies(currency) as (values ('NIO'::text), ('USD'::text)),
  records as materialized (
    select t.*
    from public.transactions t
    where t.user_id = p_owner and t.transaction_date <= p_to
  ),
  period_records as materialized (
    select * from records r where p_from is null or r.transaction_date >= p_from
  ),
  totals as (
    select c.currency,
      coalesce(sum(r.amount_minor) filter (where r.kind = 'income' and (p_from is null or r.transaction_date >= p_from)), 0) as income,
      coalesce(sum(r.amount_minor) filter (where r.kind = 'expense' and (p_from is null or r.transaction_date >= p_from)), 0) as expenses,
      coalesce(sum(case when r.kind = 'income' then r.amount_minor::numeric else -r.amount_minor::numeric end), 0) as balance,
      coalesce(sum(case when r.kind = 'income' then r.amount_minor::numeric else -r.amount_minor::numeric end)
        filter (where p_from is not null and r.transaction_date < p_from), 0) as opening,
      count(r.id) filter (where p_from is null or r.transaction_date >= p_from) as period_count
    from currencies c
    left join records r on r.currency = c.currency
    group by c.currency
  ),
  bounds as (
    select coalesce(p_from, min(r.transaction_date), p_to) as start_date from period_records r
  ),
  granularity as (
    select case when p_to - start_date <= 62 then 'day'
                when p_to - start_date <= 1096 then 'month'
                else 'year' end as unit
    from bounds
  ),
  bucketed as (
    select r.currency,
      least(p_to, case g.unit
        when 'day' then r.transaction_date
        when 'month' then (date_trunc('month', r.transaction_date::timestamp) + interval '1 month - 1 day')::date
        else (date_trunc('year', r.transaction_date::timestamp) + interval '1 year - 1 day')::date
      end) as bucket,
      coalesce(sum(r.amount_minor) filter (where r.kind = 'income'), 0) as income,
      coalesce(sum(r.amount_minor) filter (where r.kind = 'expense'), 0) as expenses
    from period_records r cross join granularity g
    group by r.currency, bucket
  ),
  timeline as (
    select b.currency, b.bucket, b.income, b.expenses,
      t.opening + sum(b.income - b.expenses) over (partition by b.currency order by b.bucket) as balance
    from bucketed b join totals t on t.currency = b.currency
  ),
  category_totals as (
    select r.currency, c.id, c.name, sum(r.amount_minor) as amount
    from period_records r
    join public.categories c on c.user_id = r.user_id and c.id = r.category_id and c.kind = r.kind
    where r.kind = 'expense'
    group by r.currency, c.id, c.name
  ),
  recent as (
    select r.id, r.currency, r.kind, r.amount_minor, r.description, r.transaction_date, r.created_at,
      c.name as category
    from period_records r
    join public.categories c on c.user_id = r.user_id and c.id = r.category_id and c.kind = r.kind
    order by r.transaction_date desc, r.created_at desc, r.id
    limit 5
  )
  select jsonb_build_object(
    'summaries', (select jsonb_agg(jsonb_build_object(
      'currency', t.currency, 'income', t.income::text, 'expenses', t.expenses::text,
      'balance', t.balance::text, 'opening', t.opening::text, 'count', t.period_count
    ) order by t.currency) from totals t),
    'granularity', (select unit from granularity),
    'timeline', coalesce((select jsonb_agg(jsonb_build_object(
      'currency', t.currency, 'date', t.bucket, 'income', t.income::text,
      'expenses', t.expenses::text, 'balance', t.balance::text
    ) order by t.currency, t.bucket) from timeline t), '[]'::jsonb),
    'categories', coalesce((select jsonb_agg(jsonb_build_object(
      'currency', c.currency, 'id', c.id, 'name', c.name, 'amount', c.amount::text
    ) order by c.currency, c.amount desc, c.name, c.id) from category_totals c), '[]'::jsonb),
    'recent', coalesce((select jsonb_agg(jsonb_build_object(
      'id', r.id, 'currency', r.currency, 'kind', r.kind, 'amount', r.amount_minor::text,
      'description', r.description, 'date', r.transaction_date, 'category', r.category
    ) order by r.transaction_date desc, r.created_at desc, r.id) from recent r), '[]'::jsonb)
  ) into snapshot;
  return snapshot;
end;
$$;

revoke all on function public.dashboard_snapshot(uuid, date, date) from public, anon, authenticated;
grant execute on function public.dashboard_snapshot(uuid, date, date) to authenticated;
