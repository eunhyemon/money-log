create table public.money_log_challenges (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 title text not null check (char_length(btrim(title)) between 1 and 80),
 starts_on date not null,
 ends_on date not null check (ends_on >= starts_on),
 spending_limit bigint not null check (spending_limit between 1 and 10000000000),
 categories text[] not null check (cardinality(categories) between 1 and 30)
);
alter table public.money_log_challenges enable row level security;
revoke all on public.money_log_challenges from public, anon, authenticated;
grant select, insert, update, delete on public.money_log_challenges to authenticated;
create policy owner_challenges on public.money_log_challenges for all to authenticated
 using ((select public.money_log_can_access()) and user_id = (select auth.uid()))
 with check ((select public.money_log_can_access()) and user_id = (select auth.uid()));
