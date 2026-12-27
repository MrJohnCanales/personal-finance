-- Support generating a single selected recurring template without touching other due schedules.
drop function public.generate_due_transactions(uuid,date);

create function public.generate_due_transactions(p_owner uuid, p_through date, p_template uuid default null)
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
    where r.user_id = p_owner and r.active and r.next_due_date <= p_through and (p_template is null or r.id = p_template)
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
    select 1 from public.recurring_transactions r where r.user_id = p_owner and r.active and r.next_due_date <= p_through and (p_template is null or r.id = p_template)
  ));
end;
$$;

revoke all on function public.generate_due_transactions(uuid,date,uuid) from public, anon, authenticated;
grant execute on function public.generate_due_transactions(uuid,date,uuid) to authenticated;
