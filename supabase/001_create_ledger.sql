-- Run in a fresh Supabase project. Access is fail-closed until the owner UUID is registered.
begin;
create schema if not exists money_log_private;
revoke all on schema money_log_private from public, anon, authenticated;
create table money_log_private.owner (
  user_id uuid primary key references auth.users(id) on delete cascade
);
revoke all on table money_log_private.owner from public, anon, authenticated;
alter table money_log_private.owner enable row level security;
grant usage on schema money_log_private to authenticated;
grant select on table money_log_private.owner to authenticated;
create policy owner_check on money_log_private.owner for select to authenticated
 using (user_id = (select auth.uid()));
create function public.money_log_can_access() returns boolean
language sql stable security invoker set search_path = ''
as $$
  select exists(select 1 from money_log_private.owner o where o.user_id = (select auth.uid()));
$$;
revoke all on function public.money_log_can_access() from public, anon;
grant execute on function public.money_log_can_access() to authenticated;

create table public.money_log_transactions (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 date date not null,
 type text not null check (type in ('expense','income')),
 merchant text not null check (char_length(trim(merchant)) between 1 and 120),
 amount bigint not null check (amount between 1 and 10000000000),
 category text not null check (category in ('식비','카페·간식','생활','교통','쇼핑','취미','호두','의료','고정비','여행','기타','급여','기타수입')),
 method text not null check (method in ('신용카드','체크카드','이체','현금','기타')),
 due_month text check (due_month is null or (due_month ~ '^[0-9]{4}-(0[1-9]|1[0-2])$' and type = 'expense' and method = '신용카드')),
 note text not null default '' check (char_length(note) <= 500),
 source text not null default 'manual' check (source in ('manual','sms','import')),
 created_at timestamptz not null default now()
);
create index money_log_transactions_owner_date on public.money_log_transactions(user_id,date desc);
create table public.money_log_budgets (
 user_id uuid not null references auth.users(id) on delete cascade,
 month text not null check (month ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
 amount bigint not null check (amount between 0 and 10000000000),
 primary key (user_id,month)
);
alter table public.money_log_transactions enable row level security;
alter table public.money_log_budgets enable row level security;
revoke all on public.money_log_transactions,public.money_log_budgets from public, anon, authenticated;
grant select, insert, update, delete on public.money_log_transactions,public.money_log_budgets to authenticated;
create policy owner_transactions on public.money_log_transactions for all to authenticated
 using ((select public.money_log_can_access()) and user_id = (select auth.uid()))
 with check ((select public.money_log_can_access()) and user_id = (select auth.uid()));
create policy owner_budgets on public.money_log_budgets for all to authenticated
 using ((select public.money_log_can_access()) and user_id = (select auth.uid()))
 with check ((select public.money_log_can_access()) and user_id = (select auth.uid()));
commit;
