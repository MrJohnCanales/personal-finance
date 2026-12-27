-- The owner is part of every private record and every cross-table relationship.
create table public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade default auth.uid(),
  display_name text not null default '' check (char_length(display_name) <= 100),
  preferred_currency text not null default 'NIO' check (preferred_currency in ('NIO', 'USD'))
);

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  name text not null check (char_length(btrim(name)) between 1 and 80),
  kind text not null check (kind in ('income', 'expense')),
  unique (user_id, id, kind)
);
create unique index categories_owner_name_kind_idx on public.categories (user_id, lower(btrim(name)), kind);

create table public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  category_id uuid not null,
  kind text not null check (kind in ('income', 'expense')),
  amount_minor bigint not null check (amount_minor between 1 and 9007199254740991),
  currency text not null check (currency in ('NIO', 'USD')),
  description text not null default '' check (char_length(description) <= 500),
  transaction_date date not null,
  created_at timestamptz not null default now(),
  foreign key (user_id, category_id, kind) references public.categories (user_id, id, kind)
);
create index transactions_owner_date_idx on public.transactions (user_id, transaction_date desc);
create index transactions_category_idx on public.transactions (user_id, category_id, kind);

alter table public.profiles enable row level security;
alter table public.categories enable row level security;
alter table public.transactions enable row level security;

revoke all on public.profiles, public.categories, public.transactions from anon, authenticated;
grant select, insert, update on public.profiles to authenticated;
grant select, insert, update, delete on public.categories, public.transactions to authenticated;

create policy profiles_select on public.profiles for select to authenticated using ((select auth.uid()) = user_id);
create policy profiles_insert on public.profiles for insert to authenticated with check ((select auth.uid()) = user_id);
create policy profiles_update on public.profiles for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

create policy categories_select on public.categories for select to authenticated using ((select auth.uid()) = user_id);
create policy categories_insert on public.categories for insert to authenticated with check ((select auth.uid()) = user_id);
create policy categories_update on public.categories for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy categories_delete on public.categories for delete to authenticated using ((select auth.uid()) = user_id);

create policy transactions_select on public.transactions for select to authenticated using ((select auth.uid()) = user_id);
create policy transactions_insert on public.transactions for insert to authenticated with check ((select auth.uid()) = user_id);
create policy transactions_update on public.transactions for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy transactions_delete on public.transactions for delete to authenticated using ((select auth.uid()) = user_id);

-- Profile creation happens as part of the auth user creation transaction.
create function public.create_user_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (user_id) values (new.id);
  return new;
end;
$$;
revoke all on function public.create_user_profile() from public, anon, authenticated;

create trigger create_profile_after_auth_user
after insert on auth.users
for each row execute function public.create_user_profile();

insert into public.profiles (user_id)
select id from auth.users on conflict (user_id) do nothing;
