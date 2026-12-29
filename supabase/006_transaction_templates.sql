create table public.money_log_transaction_templates (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 type text not null check (type in ('expense','income','saving','withdrawal')),
 merchant text not null check (char_length(btrim(merchant)) between 1 and 120),
 amount bigint not null check (amount between 1 and 10000000000),
 category text not null,
 method text not null,
 note text not null default '' check (char_length(note) <= 500),
 day smallint not null check (day between 1 and 31),
 unique (user_id, type, merchant)
);

alter table public.money_log_transaction_templates enable row level security;
revoke all on public.money_log_transaction_templates from public, anon, authenticated;
grant select, insert, update, delete on public.money_log_transaction_templates to authenticated;
create policy owner_transaction_templates on public.money_log_transaction_templates for all to authenticated
 using ((select public.money_log_can_access()) and user_id = (select auth.uid()))
 with check ((select public.money_log_can_access()) and user_id = (select auth.uid()));
