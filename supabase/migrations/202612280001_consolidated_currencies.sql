-- Record exact NIO per USD rates in ten-thousandths. Existing records require an explicitly supplied rate.
alter table public.profiles alter column preferred_currency set default 'USD';
update public.profiles set preferred_currency = 'USD';
alter table public.profiles add column exchange_rate integer check (exchange_rate between 1 and 1000000000);
alter table public.transactions add column exchange_rate integer check (exchange_rate between 1 and 1000000000);

create function public.apply_transaction_exchange_rate() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if new.exchange_rate is null then
    -- Serialize default-rate lookup with preference changes and historical backfill.
    select p.exchange_rate into new.exchange_rate from public.profiles p
      where p.user_id = new.user_id for share;
  end if;
  return new;
end;
$$;
revoke all on function public.apply_transaction_exchange_rate() from public, anon, authenticated;
create trigger transaction_exchange_rate before insert or update on public.transactions
for each row execute function public.apply_transaction_exchange_rate();

-- Save preferences and explicitly value previously unrated transactions atomically.
create function public.save_currency_preferences(p_owner uuid, p_currency text, p_rate integer)
returns void language plpgsql security invoker set search_path = '' as $$
begin
  if auth.uid() is null or auth.uid() is distinct from p_owner then
    raise exception 'Currency preferences access denied' using errcode = '42501';
  end if;
  if p_currency is null or p_currency not in ('USD', 'NIO') or p_rate is null or p_rate not between 1 and 1000000000 then
    raise exception 'Invalid currency preferences' using errcode = '22023';
  end if;
  update public.profiles set preferred_currency = p_currency, exchange_rate = p_rate where user_id = p_owner;
  update public.transactions set exchange_rate = p_rate where user_id = p_owner and exchange_rate is null;
end;
$$;
revoke all on function public.save_currency_preferences(uuid,text,integer) from public, anon, authenticated;
grant execute on function public.save_currency_preferences(uuid,text,integer) to authenticated;

create function public.convert_minor(p_amount bigint, p_source text, p_target text, p_rate integer)
returns numeric language sql immutable security invoker set search_path = '' as $$
  select case when p_source = p_target then p_amount::numeric
    when p_source = 'USD' then div(p_amount::numeric * p_rate + 5000, 10000)
    else div(p_amount::numeric * 10000 + div(p_rate, 2), p_rate) end;
$$;
revoke all on function public.convert_minor(bigint,text,text,integer) from public, anon, authenticated;
grant execute on function public.convert_minor(bigint,text,text,integer) to authenticated;

-- Consolidated reporting aggregates with optional prior period.
create function public.consolidated_report_snapshot(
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
  target_currency text;
begin
  if auth.uid() is null or p_owner is distinct from auth.uid() then
    raise exception 'Report access denied' using errcode = '42501';
  end if;
  select coalesce(p_currency, p.preferred_currency) into target_currency from public.profiles p where p.user_id = p_owner;
  if target_currency is null or target_currency not in ('NIO', 'USD')
    or p_granularity is null or p_granularity not in ('month', 'year')
    or p_to is null or (p_from is not null and p_from > p_to)
    or (p_previous_from is null) <> (p_previous_to is null)
    or (p_previous_from is not null and (
      p_from is null or p_previous_from > p_previous_to or p_previous_to >= p_from
    ))
  then
    raise exception 'Invalid report parameters' using errcode = '22023';
  end if;

  if exists (select 1 from public.transactions t where t.user_id = p_owner and t.currency <> target_currency and t.exchange_rate is null and ((t.transaction_date <= p_to and (p_from is null or t.transaction_date >= p_from)) or t.transaction_date between p_previous_from and p_previous_to)) then
    raise exception 'Set an exchange rate in Settings.' using errcode = '22023';
  end if;
  with current_records as materialized (
    select t.id, t.user_id, t.category_id, t.kind, t.transaction_date, public.convert_minor(t.amount_minor, t.currency, target_currency, t.exchange_rate) as amount_minor
    from public.transactions t
    where t.user_id = p_owner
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
    select coalesce(sum(public.convert_minor(t.amount_minor, t.currency, target_currency, t.exchange_rate)) filter (where t.kind = 'income'), 0) as income,
      coalesce(sum(public.convert_minor(t.amount_minor, t.currency, target_currency, t.exchange_rate)) filter (where t.kind = 'expense'), 0) as expenses,
      count(*) as transaction_count
    from public.transactions t
    where p_previous_from is not null and t.user_id = p_owner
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
    'currency', target_currency,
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

revoke all on function public.consolidated_report_snapshot(uuid, text, date, date, date, date, text) from public, anon, authenticated;
grant execute on function public.consolidated_report_snapshot(uuid, text, date, date, date, date, text) to authenticated;

-- Read-only dashboard aggregates. All sums are exact PostgreSQL numeric values
-- serialized as strings to preserve totals beyond JavaScript's safe integers.
create function public.consolidated_dashboard_snapshot(p_owner uuid, p_from date, p_to date)
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  snapshot jsonb;
  target_currency text;
begin
  if p_owner is distinct from auth.uid() or auth.uid() is null then
    raise exception 'Dashboard access denied' using errcode = '42501';
  end if;
  if p_to is null or (p_from is not null and p_from > p_to) then
    raise exception 'Invalid dashboard date range' using errcode = '22023';
  end if;

  select p.preferred_currency into target_currency from public.profiles p where p.user_id = p_owner;
  if exists (select 1 from public.transactions t where t.user_id = p_owner and t.currency <> target_currency and t.exchange_rate is null and t.transaction_date <= p_to) then
    raise exception 'Set an exchange rate in Settings.' using errcode = '22023';
  end if;
  with currencies(currency) as (values (target_currency)),
  records as materialized (
    select t.id, t.user_id, t.category_id, t.kind, t.transaction_date, t.created_at, t.description, t.currency as original_currency, t.amount_minor as original_amount, target_currency as currency, public.convert_minor(t.amount_minor, t.currency, target_currency, t.exchange_rate) as amount_minor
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
    select r.id, r.original_currency as currency, r.kind, r.original_amount as amount_minor, r.description, r.transaction_date, r.created_at,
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

revoke all on function public.consolidated_dashboard_snapshot(uuid, date, date) from public, anon, authenticated;
grant execute on function public.consolidated_dashboard_snapshot(uuid, date, date) to authenticated;
