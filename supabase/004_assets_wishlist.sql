begin;
create table public.money_log_assets (
 user_id uuid primary key references auth.users(id) on delete cascade,
 opening_amount bigint not null default 0 check (opening_amount between 0 and 10000000000)
);
create table public.money_log_wishlist (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 name text not null check (char_length(trim(name)) between 1 and 120),
 image_url text not null default '' check (char_length(image_url)<=2048),
 product_url text not null default '' check (char_length(product_url)<=2048),
 price bigint not null check (price between 0 and 10000000000),
 currency text not null check (currency in ('KRW','JPY','USD','CNY','EUR')),
 category text not null check (category in ('식비','카페·간식','생활','교통','쇼핑','취미','호두','의료','고정비','여행','기타')),
 priority text not null default 'normal' check (priority in ('high','normal','low')),
 target_month text check (target_month is null or target_month ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
 note text not null default '' check (char_length(note)<=500),
 status text not null default 'wish' check (status in ('wish','purchased','skipped')),
 transaction_id uuid references public.money_log_transactions(id) on delete set null,
 created_at timestamptz not null default now()
);
create index money_log_wishlist_owner on public.money_log_wishlist(user_id,created_at desc);
alter table public.money_log_assets enable row level security;
alter table public.money_log_wishlist enable row level security;
revoke all on public.money_log_assets,public.money_log_wishlist from public,anon,authenticated;
grant select,insert,update,delete on public.money_log_assets,public.money_log_wishlist to authenticated;
create policy owner_assets on public.money_log_assets for all to authenticated using ((select public.money_log_can_access()) and user_id=(select auth.uid())) with check ((select public.money_log_can_access()) and user_id=(select auth.uid()));
create policy owner_wishlist on public.money_log_wishlist for all to authenticated using ((select public.money_log_can_access()) and user_id=(select auth.uid())) with check ((select public.money_log_can_access()) and user_id=(select auth.uid()));
create function public.money_log_purchase_wish(p_id uuid,p_date date,p_amount bigint,p_method text,p_due_month text) returns uuid language plpgsql security invoker set search_path='' as $$
declare w public.money_log_wishlist%rowtype; new_id uuid;
begin
 if not public.money_log_can_access() then raise exception 'Access denied'; end if;
 select * into w from public.money_log_wishlist where id=p_id and user_id=auth.uid() for update;
 if not found or w.status<>'wish' then raise exception 'Wishlist item unavailable'; end if;
 insert into public.money_log_transactions(user_id,date,type,merchant,amount,category,method,due_month,note,source)
 values(auth.uid(),p_date,'expense',w.name,p_amount,w.category,p_method,case when p_method='신용카드' then p_due_month else null end,left(concat('위시리스트 구매',case when w.note<>'' then ': '||w.note else '' end),500),'manual') returning id into new_id;
 update public.money_log_wishlist set status='purchased',transaction_id=new_id where id=p_id and user_id=auth.uid();
 return new_id;
end; $$;
revoke all on function public.money_log_purchase_wish(uuid,date,bigint,text,text) from public,anon;
grant execute on function public.money_log_purchase_wish(uuid,date,bigint,text,text) to authenticated;
commit;
