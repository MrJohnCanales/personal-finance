-- Run only on local Supabase as supabase_admin. All synthetic records roll back.
begin;
insert into auth.users(id,email) values ('cc4d3e3b-8956-4292-a364-ae292aeff609','auth-admin-regression@example.invalid');
insert into public.accounts(id,user_id,name,kind,currency,opening_balance_minor) values
  ('eb09ee51-2815-4bbd-ba7a-d2b5d24b7d3c','cc4d3e3b-8956-4292-a364-ae292aeff609','Synthetic bank','bank','USD',10000);
insert into public.categories(id,user_id,name,kind) values
  ('95fa7e1c-be56-4a6d-8c8a-5856ed91efcb','cc4d3e3b-8956-4292-a364-ae292aeff609','Synthetic expense','expense');
insert into public.savings_goals(id,user_id,name,currency,target_minor) values
  ('72d0826a-36e7-4fee-b0d2-13653b13e8b1','cc4d3e3b-8956-4292-a364-ae292aeff609','Synthetic goal','USD',10000);
insert into public.savings_movements(user_id,kind,from_account_id,to_account_id,goal_id,currency,amount_minor,movement_date) values
  ('cc4d3e3b-8956-4292-a364-ae292aeff609','contribution','eb09ee51-2815-4bbd-ba7a-d2b5d24b7d3c','eb09ee51-2815-4bbd-ba7a-d2b5d24b7d3c','72d0826a-36e7-4fee-b0d2-13653b13e8b1','USD',3000,current_date);
insert into public.transactions(user_id,account_id,category_id,kind,currency,amount_minor,transaction_date,from_savings,savings_goal_id) values
  ('cc4d3e3b-8956-4292-a364-ae292aeff609','eb09ee51-2815-4bbd-ba7a-d2b5d24b7d3c','95fa7e1c-be56-4a6d-8c8a-5856ed91efcb','expense','USD',500,current_date,true,'72d0826a-36e7-4fee-b0d2-13653b13e8b1');

set local role supabase_auth_admin;
delete from auth.users where id='cc4d3e3b-8956-4292-a364-ae292aeff609';
reset role;

do $$
declare owner_id uuid := 'cc4d3e3b-8956-4292-a364-ae292aeff609';
begin
  if exists(select 1 from auth.users where id=owner_id)
    or exists(select 1 from public.profiles where user_id=owner_id)
    or exists(select 1 from public.accounts where user_id=owner_id)
    or exists(select 1 from public.categories where user_id=owner_id)
    or exists(select 1 from public.transactions where user_id=owner_id)
    or exists(select 1 from public.savings_movements where user_id=owner_id)
    or exists(select 1 from public.savings_goals where user_id=owner_id) then
    raise exception 'Auth administrator deletion did not cascade through financial data';
  end if;
  raise notice 'Auth administrator whole-user deletion cascades through reserved savings and funded expenses.';
end;
$$;
rollback;
