begin;
alter table public.money_log_transactions add column sms_fingerprint text;
create unique index money_log_sms_unique on public.money_log_transactions(user_id,sms_fingerprint) where sms_fingerprint is not null;
create function public.money_log_receive_sms(p_date date,p_amount bigint,p_merchant text,p_fingerprint text,p_time text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare owner_id uuid; result_id uuid;
begin
 if (select count(*) from money_log_private.owner)<>1 then raise exception 'Owner configuration required'; end if;
 select user_id into owner_id from money_log_private.owner limit 1;
 if p_fingerprint !~ '^[a-f0-9]{64}$' or p_time !~ '^[0-2][0-9]:[0-5][0-9]$' then raise exception 'Invalid SMS'; end if;
 insert into public.money_log_transactions(user_id,date,type,merchant,amount,category,method,note,source,sms_fingerprint)
 values(owner_id,p_date,'expense',p_merchant,p_amount,'기타','체크카드','신한 체크 승인 '||p_time||' · 카테고리 확인','sms',p_fingerprint)
 on conflict(user_id,sms_fingerprint) where sms_fingerprint is not null do nothing returning id into result_id;
 return jsonb_build_object('saved',result_id is not null,'duplicate',result_id is null);
end; $$;
revoke all on function public.money_log_receive_sms(date,bigint,text,text,text) from public,anon,authenticated;
grant execute on function public.money_log_receive_sms(date,bigint,text,text,text) to service_role;
commit;