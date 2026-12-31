create table public.money_log_cash_snapshot (
 user_id uuid primary key references auth.users(id) on delete cascade,
 balance bigint not null check (balance between 0 and 1000000000000),
 through_date date not null
);
alter table public.money_log_cash_snapshot enable row level security;
revoke all on public.money_log_cash_snapshot from public, anon, authenticated;
grant select, insert, update on public.money_log_cash_snapshot to authenticated;
create policy owner_cash_snapshot on public.money_log_cash_snapshot for all to authenticated
 using ((select public.money_log_can_access()) and user_id = (select auth.uid()))
 with check ((select public.money_log_can_access()) and user_id = (select auth.uid()));
