-- Savings allocations move existing funds. A savings-funded purchase is a single expense.
alter table public.savings_goals add constraint savings_goals_owner_currency_key
  unique (user_id, id, currency);

create table public.savings_movements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  kind text not null check (kind in ('contribution', 'withdrawal')),
  from_account_id uuid not null,
  to_account_id uuid not null,
  goal_id uuid,
  currency text not null check (currency in ('NIO', 'USD')),
  amount_minor bigint not null check (amount_minor between 1 and 9007199254740991),
  movement_date date not null,
  description text not null default '' check (char_length(description) <= 500),
  foreign key (user_id, from_account_id, currency) references public.accounts (user_id, id, currency),
  foreign key (user_id, to_account_id, currency) references public.accounts (user_id, id, currency),
  foreign key (user_id, goal_id, currency) references public.savings_goals (user_id, id, currency)
);
create index savings_movements_owner_date_idx on public.savings_movements (user_id, movement_date);
create index savings_movements_from_idx on public.savings_movements (user_id, from_account_id);
create index savings_movements_to_idx on public.savings_movements (user_id, to_account_id);
create index savings_movements_goal_idx on public.savings_movements (user_id, goal_id);

alter table public.savings_movements enable row level security;
revoke all on public.savings_movements from public, anon, authenticated;
grant select, insert, update, delete on public.savings_movements to authenticated;
create policy savings_movements_owner on public.savings_movements for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

alter table public.transactions add column from_savings boolean not null default false;
alter table public.transactions add column savings_goal_id uuid;
alter table public.transactions add constraint transactions_savings_funding_check
  check ((not from_savings and savings_goal_id is null) or
         (from_savings and kind = 'expense' and account_id is not null and recurring_id is null));
alter table public.transactions add constraint transactions_savings_goal_fk
  foreign key (user_id, savings_goal_id, currency) references public.savings_goals (user_id, id, currency);
create index transactions_savings_owner_idx on public.transactions (user_id, account_id, transaction_date) where from_savings;

-- One derived set of signed movements supplies both balance reads and invariant checks.
-- Security invoker ensures each underlying table's RLS policy applies to view reads.
create view public.account_activity with (security_invoker = true) as
  select t.user_id, t.account_id, t.transaction_date as activity_date,
    t.savings_goal_id as goal_id,
    case when t.kind = 'income' then t.amount_minor::numeric else -t.amount_minor::numeric end as total_delta,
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

revoke all on public.account_activity from public, anon, authenticated;
grant select on public.account_activity to authenticated;

create or replace function public.account_balances(p_owner uuid, p_to date)
returns jsonb
language plpgsql stable security invoker set search_path = ''
as $$
declare result jsonb;
begin
  if auth.uid() is null or p_owner is distinct from auth.uid() then
    raise exception 'Account access denied' using errcode = '42501';
  end if;
  if p_to is null then raise exception 'Invalid date' using errcode = '22023'; end if;
  with totals as (
    select account_id, sum(total_delta) as total, sum(reserved_delta) as reserved
    from public.account_activity
    where user_id = p_owner and activity_date <= p_to group by account_id
  ), balances as (
    select a.id, a.opening_balance_minor::numeric + coalesce(b.total, 0) as total,
      coalesce(b.reserved, 0) as reserved
    from public.accounts a left join totals b on b.account_id = a.id
    where a.user_id = p_owner
  )
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'balance', total::text,
    'reserved', reserved::text, 'available', (total - reserved)::text) order by id), '[]'::jsonb)
  into result from balances;
  return result;
end;
$$;

-- Serialize authenticated writes before they acquire row locks. Validation queries in the
-- volatile AFTER triggers see committed changes from earlier writers at READ COMMITTED.
-- The local/authenticated API uses PostgreSQL's default READ COMMITTED isolation.
create function public.lock_savings_owner()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if auth.uid() is not null then
    perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text, 1030));
  end if;
  return null;
end;
$$;

-- Database administration and service-role writes may have no authenticated subject.
-- Lock the affected owner directly for those writes as well.
create function public.lock_savings_admin_owner()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if auth.uid() is null then
    if tg_op = 'INSERT' then
      perform pg_advisory_xact_lock(hashtextextended(new.user_id::text, 1030));
    elsif tg_op = 'DELETE' then
      perform pg_advisory_xact_lock(hashtextextended(old.user_id::text, 1030));
    else
      perform pg_advisory_xact_lock(hashtextextended(least(old.user_id, new.user_id)::text, 1030));
      if old.user_id <> new.user_id then
        perform pg_advisory_xact_lock(hashtextextended(greatest(old.user_id, new.user_id)::text, 1030));
      end if;
    end if;
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;

-- Validate all effective dates, including future-dated records and edits to historical
-- activity. Same-day entries are evaluated together because records use calendar dates.
-- An account may retain an ordinary negative balance when it has no reserved savings,
-- but a contribution must be funded and each individual savings bucket must stay nonnegative.
create function public.validate_savings_balances()
returns trigger language plpgsql security invoker set search_path = '' as $$
declare
  owners uuid[];
  owner_id uuid;
begin
  if tg_op = 'INSERT' then
    select array_agg(distinct user_id) into owners from new_rows;
  elsif tg_op = 'DELETE' then
    select array_agg(distinct user_id) into owners from old_rows;
  else
    select array_agg(user_id) into owners from
      (select user_id from old_rows union select user_id from new_rows) affected;
  end if;

  foreach owner_id in array coalesce(owners, array[]::uuid[]) loop
    if not exists (select 1 from public.savings_movements where user_id = owner_id)
      and not exists (select 1 from public.transactions where user_id = owner_id and from_savings) then
      continue;
    end if;

    if exists (
      with daily_buckets as (
        select account_id, goal_id, activity_date, sum(reserved_delta) as change
        from public.account_activity where user_id = owner_id and reserved_delta <> 0
        group by account_id, goal_id, activity_date
      ), bucket_balances as (
        select sum(change) over (partition by account_id, goal_id order by activity_date) as reserved
        from daily_buckets
      )
      select 1 from bucket_balances where reserved < 0
    ) then
      raise exception 'Insufficient reserved savings.' using errcode = 'P0001';
    end if;

    if exists (
      with daily_accounts as (
        select account_id, activity_date, sum(total_delta) as total_change,
          sum(reserved_delta) as reserved_change, bool_or(contribution_source) as contributed
        from public.account_activity where user_id = owner_id group by account_id, activity_date
      ), running as (
        select d.account_id, d.contributed,
          sum(total_change) over (partition by d.account_id order by d.activity_date) as total,
          sum(reserved_change) over (partition by d.account_id order by d.activity_date) as reserved
        from daily_accounts d
      )
      select 1 from running r join public.accounts a on a.id = r.account_id and a.user_id = owner_id
      where (r.reserved > 0 or r.contributed)
        and a.opening_balance_minor::numeric + r.total - r.reserved < 0
    ) then
      raise exception 'Insufficient available balance for savings.' using errcode = 'P0001';
    end if;
  end loop;
  return null;
end;
$$;

-- Transition tables validate a whole statement, including batches and recurring generation.
do $$
declare relation text;
begin
  foreach relation in array array['accounts', 'transactions', 'transfers', 'savings_movements'] loop
    execute format('create trigger savings_owner_lock before insert or update or delete on public.%I for each statement execute function public.lock_savings_owner()', relation);
    execute format('create trigger savings_admin_owner_lock before insert or update or delete on public.%I for each row execute function public.lock_savings_admin_owner()', relation);
    execute format('create trigger savings_validate_insert after insert on public.%I referencing new table as new_rows for each statement execute function public.validate_savings_balances()', relation);
    execute format('create trigger savings_validate_update after update on public.%I referencing old table as old_rows new table as new_rows for each statement execute function public.validate_savings_balances()', relation);
    execute format('create trigger savings_validate_delete after delete on public.%I referencing old table as old_rows for each statement execute function public.validate_savings_balances()', relation);
  end loop;
end;
$$;

revoke all on function public.lock_savings_owner(), public.lock_savings_admin_owner(), public.validate_savings_balances() from public, anon, authenticated;

-- Acquire the same owner lock before the existing preference and recurring RPCs
-- lock profile or template rows, avoiding an inverted lock order with transaction writes.
create or replace function public.save_currency_preferences(p_owner uuid, p_currency text, p_rate integer)
returns void language plpgsql security invoker set search_path = '' as $$
begin
  if auth.uid() is null or auth.uid() is distinct from p_owner then
    raise exception 'Currency preferences access denied' using errcode = '42501';
  end if;
  if p_currency is null or p_currency not in ('USD', 'NIO') or p_rate is null or p_rate not between 1 and 1000000000 then
    raise exception 'Invalid currency preferences' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_owner::text, 1030));
  update public.profiles set preferred_currency = p_currency, exchange_rate = p_rate where user_id = p_owner;
  update public.transactions set exchange_rate = p_rate where user_id = p_owner and exchange_rate is null;
end;
$$;

create or replace function public.generate_due_transactions(p_owner uuid, p_through date, p_template uuid default null)
returns jsonb
language plpgsql security invoker set search_path = ''
as $$
declare
  template public.recurring_transactions%rowtype;
  due date;
  next_month date;
  processed integer := 0;
  generated integer := 0;
  affected integer;
begin
  if auth.uid() is null or p_owner is distinct from auth.uid() then
    raise exception 'Recurring access denied' using errcode = '42501';
  end if;
  if p_through is null or p_through > current_date + 1 then
    raise exception 'Invalid generation date' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_owner::text, 1030));
  for template in select * from public.recurring_transactions r
    where r.user_id = p_owner and r.active and r.account_id is not null and r.next_due_date <= p_through and (p_template is null or r.id = p_template)
    order by r.id for update
  loop
    due := template.next_due_date;
    while due <= p_through and processed < 200 loop
      insert into public.transactions
        (user_id, category_id, account_id, kind, currency, amount_minor, description, transaction_date, recurring_id, recurring_due_date)
      values (p_owner, template.category_id, template.account_id, template.kind, template.currency,
        template.amount_minor, template.description, due, template.id, due)
      on conflict on constraint transactions_recurring_occurrence do nothing;
      get diagnostics affected = row_count;
      generated := generated + affected;
      processed := processed + 1;
      if template.frequency = 'weekly' then
        due := due + 7;
      else
        next_month := (date_trunc('month', due::timestamp) + interval '1 month')::date;
        due := next_month + (least(template.anchor_day, extract(day from (next_month + interval '1 month - 1 day')::date)::integer) - 1);
      end if;
    end loop;
    update public.recurring_transactions set next_due_date = due where user_id = p_owner and id = template.id;
    exit when processed >= 200;
  end loop;
  return jsonb_build_object('generated',generated,'remaining',exists(
    select 1 from public.recurring_transactions r where r.user_id = p_owner and r.active and r.account_id is not null and r.next_due_date <= p_through and (p_template is null or r.id = p_template)
  ));
end;
$$;
