-- Permit the existing Auth administrator whole-user cascade while retaining savings validation.
create or replace function public.validate_savings_balances()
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
    -- Auth's dedicated role has no access to financial tables. A whole-user
    -- deletion cascades through these tables after the auth.users row is gone.
    -- Only that trusted role deleting an already removed owner may skip validation.
    if tg_op = 'DELETE' and current_user = 'supabase_auth_admin' then
      if not exists (select 1 from auth.users where id = owner_id) then
        continue;
      end if;
    end if;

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
