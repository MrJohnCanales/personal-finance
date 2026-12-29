-- Goal progress is derived from actual reserved funds, including savings-funded expenses.
create function public.savings_snapshot(p_owner uuid, p_to date)
returns jsonb
language plpgsql stable security invoker set search_path = ''
as $$
declare result jsonb;
begin
  if auth.uid() is null or p_owner is distinct from auth.uid() then
    raise exception 'Savings access denied' using errcode = '42501';
  end if;
  if p_to is null then raise exception 'Invalid date' using errcode = '22023'; end if;
  select coalesce(jsonb_agg(jsonb_build_object(
    'account_id', account_id, 'goal_id', goal_id, 'reserved', reserved::text
  ) order by account_id, goal_id), '[]'::jsonb) into result
  from (
    select account_id, goal_id, sum(reserved_delta) as reserved
    from public.account_activity
    where user_id = p_owner and activity_date <= p_to and reserved_delta <> 0
    group by account_id, goal_id having sum(reserved_delta) > 0
  ) balances;
  return result;
end;
$$;
revoke all on function public.savings_snapshot(uuid,date) from public, anon, authenticated;
grant execute on function public.savings_snapshot(uuid,date) to authenticated;

-- Preserve old manually entered values for reference. All new goal progress is earned
-- through ledger movements; editing goal metadata must leave the historical value intact.
create function public.preserve_legacy_savings_amount()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if (tg_op = 'INSERT' and new.saved_minor <> 0)
    or (tg_op = 'UPDATE' and new.saved_minor is distinct from old.saved_minor) then
    raise exception 'Savings goal progress is calculated from reserved funds.' using errcode = '23514';
  end if;
  if tg_op = 'UPDATE' and old.saved_minor > 0 and new.currency is distinct from old.currency then
    raise exception 'The currency of previously recorded savings cannot be changed.' using errcode = '23514';
  end if;
  return new;
end;
$$;
create trigger preserve_legacy_savings_amount
before insert or update of saved_minor, currency on public.savings_goals
for each row execute function public.preserve_legacy_savings_amount();
revoke all on function public.preserve_legacy_savings_amount() from public, anon, authenticated;
