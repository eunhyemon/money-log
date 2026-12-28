begin;
alter table public.money_log_transactions
  add column installments jsonb not null default '[]'::jsonb,
  drop constraint money_log_transactions_type_check,
  drop constraint money_log_transactions_category_check,
  add constraint money_log_transactions_type_check check (type in ('expense','income','saving','withdrawal')),
  add constraint money_log_transactions_category_check check (category in ('식비','카페·간식','생활','교통','쇼핑','취미','호두','의료','고정비','여행','기타','급여','기타수입','저축','저축 인출')),
  add constraint money_log_installments_check check (
    case when jsonb_typeof(installments) = 'array' then
      jsonb_array_length(installments) = 0 or
      (jsonb_array_length(installments) between 2 and 60 and type = 'expense' and method = '신용카드' and due_month is not null)
    else false end
  );
alter table public.money_log_budgets add column saving_target bigint not null default 0 check (saving_target between 0 and 10000000000);
commit;
