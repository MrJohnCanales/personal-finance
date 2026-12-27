-- Milestone 6: financial accounts, same-currency transfers, budgets,
-- recurring transaction templates, and manually tracked savings goals.
create table public.accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  name text not null check (char_length(btrim(name)) between 1 and 80),
  kind text not null check (kind in ('cash', 'bank', 'credit', 'other')),
  currency text not null check (currency in ('NIO', 'USD')),
  opening_balance_minor bigint not null default 0 check (opening_balance_minor between -9007199254740991 and 9007199254740991),
  unique (user_id, id, currency)
);
create unique index accounts_owner_name_currency_idx on public.accounts (user_id, lower(btrim(name)), currency);

alter table public.transactions add column account_id uuid;
alter table public.transactions add constraint transactions_account_fk
  foreign key (user_id, account_id, currency) references public.accounts (user_id, id, currency);
create index transactions_account_idx on public.transactions (user_id, account_id, transaction_date);

create table public.transfers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  from_account_id uuid not null,
  to_account_id uuid not null,
  currency text not null check (currency in ('NIO', 'USD')),
  amount_minor bigint not null check (amount_minor between 1 and 9007199254740991),
  transfer_date date not null,
  description text not null default '' check (char_length(description) <= 500),
  check (from_account_id <> to_account_id),
  foreign key (user_id, from_account_id, currency) references public.accounts (user_id, id, currency),
  foreign key (user_id, to_account_id, currency) references public.accounts (user_id, id, currency)
);
create index transfers_owner_date_idx on public.transfers (user_id, transfer_date desc);
create index transfers_from_idx on public.transfers (user_id, from_account_id, transfer_date);
create index transfers_to_idx on public.transfers (user_id, to_account_id, transfer_date);

create table public.budgets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  category_id uuid not null,
  kind text not null default 'expense' check (kind = 'expense'),
  currency text not null check (currency in ('NIO', 'USD')),
  month date not null check (extract(day from month) = 1),
  limit_minor bigint not null check (limit_minor between 1 and 9007199254740991),
  unique (user_id, category_id, currency, month),
  foreign key (user_id, category_id, kind) references public.categories (user_id, id, kind)
);

create table public.recurring_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  category_id uuid not null,
  account_id uuid,
  kind text not null check (kind in ('income', 'expense')),
  currency text not null check (currency in ('NIO', 'USD')),
  amount_minor bigint not null check (amount_minor between 1 and 9007199254740991),
  description text not null default '' check (char_length(description) <= 500),
  frequency text not null check (frequency in ('weekly', 'monthly')),
  next_due_date date not null,
  anchor_day integer not null check (anchor_day between 1 and 31),
  active boolean not null default true,
  unique (user_id, id),
  foreign key (user_id, category_id, kind) references public.categories (user_id, id, kind),
  foreign key (user_id, account_id, currency) references public.accounts (user_id, id, currency)
);
create index recurring_owner_due_idx on public.recurring_transactions (user_id, active, next_due_date);

alter table public.transactions add column recurring_id uuid;
alter table public.transactions add column recurring_due_date date;
alter table public.transactions add constraint transactions_recurring_fk
  foreign key (user_id, recurring_id) references public.recurring_transactions (user_id, id);
alter table public.transactions add constraint transactions_recurring_pair
  check ((recurring_id is null) = (recurring_due_date is null));
alter table public.transactions add constraint transactions_recurring_occurrence
  unique (user_id, recurring_id, recurring_due_date);

create table public.savings_goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  name text not null check (char_length(btrim(name)) between 1 and 80),
  currency text not null check (currency in ('NIO', 'USD')),
  target_minor bigint not null check (target_minor between 1 and 9007199254740991),
  saved_minor bigint not null default 0 check (saved_minor between 0 and 9007199254740991),
  target_date date
);
create unique index savings_goals_owner_name_currency_idx on public.savings_goals (user_id, lower(btrim(name)), currency);

-- Every new private table uses the same explicit owner policies and grants.
alter table public.accounts enable row level security;
alter table public.transfers enable row level security;
alter table public.budgets enable row level security;
alter table public.recurring_transactions enable row level security;
alter table public.savings_goals enable row level security;
revoke all on public.accounts, public.transfers, public.budgets, public.recurring_transactions, public.savings_goals from anon, authenticated;
grant select, insert, update, delete on public.accounts, public.transfers, public.budgets, public.recurring_transactions, public.savings_goals to authenticated;

create policy accounts_owner on public.accounts for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy transfers_owner on public.transfers for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy budgets_owner on public.budgets for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy recurring_owner on public.recurring_transactions for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy savings_goals_owner on public.savings_goals for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- Balances are exact, and transfers affect accounts only, never income/expense reports.
create function public.account_balances(p_owner uuid, p_to date)
returns jsonb
language plpgsql stable security invoker set search_path = ''
as $$
declare result jsonb;
begin
  if auth.uid() is null or p_owner is distinct from auth.uid() then
    raise exception 'Account access denied' using errcode = '42501';
  end if;
  if p_to is null then raise exception 'Invalid date' using errcode = '22023'; end if;
  with activity as (
    select t.account_id, sum(case when t.kind = 'income' then t.amount_minor::numeric else -t.amount_minor::numeric end) as amount
    from public.transactions t where t.user_id = p_owner and t.account_id is not null and t.transaction_date <= p_to
    group by t.account_id
    union all
    select tr.from_account_id, -sum(tr.amount_minor) from public.transfers tr
    where tr.user_id = p_owner and tr.transfer_date <= p_to group by tr.from_account_id
    union all
    select tr.to_account_id, sum(tr.amount_minor) from public.transfers tr
    where tr.user_id = p_owner and tr.transfer_date <= p_to group by tr.to_account_id
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', a.id, 'balance', (a.opening_balance_minor::numeric + coalesce(b.total,0))::text
  ) order by a.id), '[]'::jsonb) into result
  from public.accounts a left join (
    select account_id, sum(amount) as total from activity group by account_id
  ) b on b.account_id = a.id where a.user_id = p_owner;
  return result;
end;
$$;

create function public.budget_snapshot(p_owner uuid, p_month date)
returns jsonb
language plpgsql stable security invoker set search_path = ''
as $$
declare result jsonb;
begin
  if auth.uid() is null or p_owner is distinct from auth.uid() then
    raise exception 'Budget access denied' using errcode = '42501';
  end if;
  if p_month is null or extract(day from p_month) <> 1 then
    raise exception 'Invalid month' using errcode = '22023';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', b.id, 'spent', coalesce(s.total,0)::text
  ) order by b.id), '[]'::jsonb) into result
  from public.budgets b left join (
    select t.category_id,t.currency,sum(t.amount_minor) as total
    from public.transactions t where t.user_id = p_owner and t.kind = 'expense'
      and t.transaction_date >= p_month and t.transaction_date < (p_month + interval '1 month')::date
    group by t.category_id,t.currency
  ) s on s.category_id = b.category_id and s.currency = b.currency
  where b.user_id = p_owner and b.month = p_month;
  return result;
end;
$$;

-- Lock templates before generating occurrences. The unique occurrence constraint
-- and atomic date advancement make concurrent calls and retries safe.
create function public.generate_due_transactions(p_owner uuid, p_through date)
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
  for template in select * from public.recurring_transactions r
    where r.user_id = p_owner and r.active and r.next_due_date <= p_through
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
    select 1 from public.recurring_transactions r where r.user_id = p_owner and r.active and r.next_due_date <= p_through
  ));
end;
$$;

revoke all on function public.account_balances(uuid,date), public.budget_snapshot(uuid,date), public.generate_due_transactions(uuid,date) from public, anon, authenticated;
grant execute on function public.account_balances(uuid,date), public.budget_snapshot(uuid,date), public.generate_due_transactions(uuid,date) to authenticated;
