import {supabase} from './supabase';
import PasswordChange from './PasswordChange';
import CashBalance from './CashBalance';
import Challenges,{ChallengeMarquee,useChallenges} from './Challenges';
import Wishlist,{type Wish} from './Wishlist';
import {Installment,TxType,shift,isSavings,splitInstallments,totalPayment,validInstallments} from './finance';
import {useEffect,useMemo,useState,FormEvent} from 'react';
import {LayoutDashboard, List, CreditCard, Wallet, Settings, Plus, ChevronLeft, ChevronRight, Lock, Download, X, Pencil, Trash2, Search, ArrowUpRight, ArrowDownLeft, CalendarDays, Check, FileText, Menu, PiggyBank, Heart, stampIcons} from './PixelIcons';

type Tx={id?:string;date:string;type:TxType;merchant:string;amount:number;category:string;method:string;dueMonth:string|null;note:string;source?:string;includeInAllowance?:boolean|null;installments:Installment[]};
type Budget={month:string;amount:number;saving_target:number};
const allowanceCategories = new Set(['식비', '기타']);
const countsTowardAllowance = (row: Tx) => row.type === 'expense' && (row.includeInAllowance ?? allowanceCategories.has(row.category));
const expenseCats=['식비','카페·간식','생활','교통','쇼핑','취미','호두','의료','고정비','여행','기타'];
const methods=['신용카드','체크카드','이체','현금','기타'];
const palette=['#252525','#888888','#494949','#b5b5b5','#646464','#d5d5d5','#383838','#9e9e9e','#777777','#c4c4c4','#565656'];
const won=(n:number)=>'₩'+n.toLocaleString('ko-KR');
const today=()=>new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Seoul'});
const monthLabel=(m:string)=>m.slice(0,4)+'년 '+Number(m.slice(5))+'월';
// Imported statement rows use the billing date as the transaction date.
function statementDetails(row: Tx) {
 const match = row.note?.match(/^신한 (\d{1,2})월 청구\s*·\s*이용일 (\d{4}-\d{2}-\d{2})\s*·\s*(일시불(?:\s*·[^\r\n]*)?|할부[^\r\n]*)$/);
 if (row.method !== '신용카드' || !match || row.date.slice(5) !== match[1].padStart(2, '0') + '-15') return null;
 return { usedOn: match[2], payment: match[3] };
}

type TransactionTemplate = Pick<Tx, 'type' | 'merchant' | 'amount' | 'category' | 'method' | 'note'> & {day: number};

function reusableTransaction(row: Tx): TransactionTemplate {
 return {
  type: row.type, merchant: row.merchant.trim(), amount: row.amount, category: row.category,
  method: row.method, note: row.source === 'sms' || statementDetails(row) ? '' : row.note,
  day: Number((statementDetails(row)?.usedOn ?? row.date).slice(8, 10)),
 };
}

function draftFromTemplate(template: TransactionTemplate, month: string): Tx {
 const [year, monthNumber] = month.split('-').map(Number);
 const lastDay = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
 const {day,type,merchant,amount,category,method,note} = template;
 return {...empty(month + '-' + String(Math.min(day, lastDay)).padStart(2, '0')), type,merchant,amount,category,method,note};
}

const empty=(date:string):Tx=>({date,type:'expense',merchant:'',amount:0,category:'식비',method:'신용카드',dueMonth:null,note:'',installments:[]});
const categoryEmoji: Record<string,string> = {
  '식비':'🍚','카페':'☕','카페·간식':'☕','간식':'🍪','생활':'🧴','교통':'🚇','쇼핑':'🛍',
  '취미':'🎨','호두':'🐈','의료':'🩹','고정비':'🏠','여행':'🧳','기타':'🧾','급여':'💼',
  '기타수입':'💰','저축':'🐷','저축 인출':'🏦'
};
export const printer = String.raw`   .--------.
   |  - - - |
 .-+--------+-.
 |     [=]    |
 '---+----+---'
     |====|
     '^^^^'`;
const compactDayAmount = new Intl.NumberFormat('ko-KR',{notation:'compact',maximumFractionDigits:1});
const sections=[{id:'home',name:'홈',icon:LayoutDashboard},{id:'records',name:'거래 내역',icon:List},{id:'calendar',name:'캘린더',icon:CalendarDays},{id:'cards',name:'카드 결제',icon:CreditCard},{id:'budget',name:'예산',icon:Wallet},{id:'challenges',name:'지출 챌린지',icon:Check},{id:'savings',name:'저축',icon:PiggyBank},{id:'wishlist',name:'위시리스트',icon:Heart},{id:'settings',name:'관리',icon:Settings}];
function shuffledStamps(year: number, round: number) {
 const icons = [...stampIcons];
 let seed = year * 100 + round;
 for (let index = icons.length - 1; index > 0; index--) {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  const swap = Math.floor(seed / 4294967296 * (index + 1));
  [icons[index], icons[swap]] = [icons[swap], icons[index]];
 }
 return icons;
}

function SavingsStamps({year, rows, budgets}: {year: number; rows: Tx[]; budgets: Budget[]}) {
 const cells = Array.from({length: 12}, (_, index) => {
  const month = year + '-' + String(index + 1).padStart(2, '0');
  const days = new Date(Date.UTC(year, index + 1, 0)).getUTCDate();
  const goal = budgets.find(budget => budget.month === month)?.saving_target || 0;
  const net = rows.reduce((total, row) => {
   if (!row.date.startsWith(month)) return total;
   return total + (row.type === 'saving' ? row.amount : 0);
  }, 0);
  const earned = goal > 0 ? Math.floor(days * Math.min(1, Math.max(0, net / goal))) : 0;
  return Array.from({length: days}, (_, day) => ({key: month + '-' + day, filled: day < earned}));
 }).flat();
 const earned = cells.filter(cell => cell.filled).length;
 const sequence = Array.from(
  {length: Math.ceil(earned / stampIcons.length)},
  (_, round) => shuffledStamps(year, round),
 ).flat();
 let stampIndex = 0;
 return <section className="panel recent savings-stamps receipt-edge">
  <div className="panel-head"><h2>{year} 저축 도장판</h2><span>{earned} / {cells.length}</span></div>
  <div className="stamp-grid" aria-hidden="true">
   {cells.map(cell => {
    const Stamp = cell.filled ? sequence[stampIndex++] : null;
    return <span className="stamp-cell" key={cell.key}>{Stamp ? <Stamp size={16}/> : <i/>}</span>;
   })}
  </div>
  <p className="muted">월별 저축 입금액이 목표에 가까워질수록 그달의 점이 도장으로 바뀌어요.</p>
 </section>;
}

export default function Ledger({onLogout}:{onLogout:()=>void}){
 const [month,setMonth]=useState(today().slice(0,7)),[tab,setTab]=useState('home'),[rows,setRows]=useState<Tx[]>([]),[budgets,setBudgets]=useState<Budget[]>([]),[loaded,setLoaded]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState(''),[editor,setEditor]=useState<Tx|null>(null),[busy,setBusy]=useState(false),[query,setQuery]=useState(''),[filter,setFilter]=useState('all'),[budgetInput,setBudgetInput]=useState(''),[savingGoalInput,setSavingGoalInput]=useState('');
 const [menuOpen,setMenuOpen]=useState(false);
 const [templates, setTemplates] = useState<(TransactionTemplate & {id: string})[]>([]);
 const [templatesReady, setTemplatesReady] = useState(false);
 const [templateBusy, setTemplateBusy] = useState(false);
 const [templateStatus, setTemplateStatus] = useState('');
 const [templateDraft, setTemplateDraft] = useState<{id: string; value: TransactionTemplate} | null>(null);

 async function loadTemplates() {
  if (!supabase) return;
  setTemplatesReady(false);
  const legacyKey = 'budget-book-transaction-templates';
  let legacy: TransactionTemplate[] = [];
  try {
   const saved = JSON.parse(localStorage.getItem(legacyKey) || '[]');
   if (Array.isArray(saved)) legacy = saved;
  } catch { /* A blocked or unreadable local store does not prevent server access. */ }
  try {
   if (legacy.length) {
    const {error} = await supabase.from('money_log_transaction_templates')
     .upsert(legacy, {onConflict:'user_id,type,merchant',ignoreDuplicates:true});
    if (error) throw error;
   }
   const {data, error} = await supabase.from('money_log_transaction_templates')
    .select('id,type,merchant,amount,category,method,note,day').order('merchant');
   if (error) throw error;
   setTemplates(data as (TransactionTemplate & {id: string})[]);
   setTemplatesReady(true);
   if (legacy.length) {
    try { localStorage.removeItem(legacyKey); } catch { /* A retry can safely skip existing rows. */ }
   }
  } catch {
   setTemplateStatus('템플릿을 불러오지 못했어요. 다시 시도해 주세요.');
  }
 }
 useEffect(() => { void loadTemplates(); }, []);

 async function storeTemplate(value: TransactionTemplate, id?: string) {
  if (!supabase || !templatesReady || templateBusy) return false;
  setTemplateBusy(true);
  setTemplateStatus('');
  try {
   const table = supabase.from('money_log_transaction_templates');
   const operation = id
    ? table.update(value).eq('id',id)
    : table.upsert(value,{onConflict:'user_id,type,merchant'});
   const {data,error} = await operation.select('id,type,merchant,amount,category,method,note,day').single();
   if (error) {
    setTemplateStatus(error.code === '23505' ? '같은 유형에 이미 이 이름으로 저장한 템플릿이 있어요.' : '템플릿을 저장하지 못했어요.');
    return false;
   }
   const saved = data as TransactionTemplate & {id: string};
   setTemplates(items => [...items.filter(item => item.id !== saved.id),saved].sort((a,b)=>a.merchant.localeCompare(b.merchant,'ko')));
   setTemplateStatus('템플릿을 저장했어요.');
   return true;
  } finally {
   setTemplateBusy(false);
  }
 }
 async function removeTemplate(id: string) {
  if (!supabase || !templatesReady || templateBusy) return;
  setTemplateBusy(true);
  setTemplateStatus('');
  try {
   const {error} = await supabase.from('money_log_transaction_templates').delete().eq('id',id).select('id').single();
   if (error) {
    setTemplateStatus('템플릿을 삭제하지 못했어요.');
    return;
   }
   setTemplates(items=>items.filter(item=>item.id!==id));
   setTemplateStatus('템플릿을 삭제했어요.');
  } finally {
   setTemplateBusy(false);
  }
 }
 async function saveTemplateEdit(event: FormEvent) {
  event.preventDefault();
  if (!templateDraft) return;
  const {id,value} = templateDraft;
  const merchant = value.merchant.trim();
  if (!merchant) {
   setTemplateStatus('템플릿 이름을 입력해 주세요.');
   return;
  }
  if (await storeTemplate({...value,merchant},id)) setTemplateDraft(null);
 }
 function saveTemplate(row: Tx) {
  const template = reusableTransaction(row);
  if (!template.merchant || !Number.isSafeInteger(template.amount) || template.amount < 1 || template.amount > 10000000000 || !Number.isInteger(template.day) || template.day < 1 || template.day > 31) {
   setTemplateStatus('사용처 또는 내용, 금액, 날짜를 먼저 입력해 주세요.');
   return;
  }
  void storeTemplate(template);
 }
 function copyToNextMonth(row: Tx) {
  const date = statementDetails(row)?.usedOn ?? row.date;
  setEditor(draftFromTemplate(reusableTransaction(row), shift(date.slice(0, 7), 1)));
  setTemplateStatus('다음 달 날짜로 복사했어요. 내용 확인 후 저장해 주세요.');
 }
 useEffect(() => {
  if (!editor) setTemplateStatus('');
 }, [editor]);
 const challengeStore = useChallenges();
 const [challengeJump, setChallengeJump] = useState<string|null>(null);
 useEffect(() => {
  if (tab !== 'challenges' || !challengeJump) return;
  const card = document.getElementById('challenge-' + challengeJump);
  if (card) {
   card.focus({preventScroll:true});
   card.scrollIntoView({block:'start'});
   setChallengeJump(null);
  }
 }, [tab,challengeJump,challengeStore.challenges]);
 const [opening,setOpening]=useState(0),[openingInput,setOpeningInput]=useState('0'),[wishes,setWishes]=useState<Wish[]>([]),[typeFilter,setTypeFilter]=useState('all'),[selectedDate,setSelectedDate]=useState(today());
 async function load(){if(!supabase)throw new Error('연결되지 않았어요.');const all:Tx[]=[];const pageSize=500;for(let offset=0;;offset+=pageSize){const t=await supabase.from('money_log_transactions').select('id,date,type,merchant,amount,category,method,dueMonth:due_month,note,source,installments,includeInAllowance:include_in_allowance').order('date',{ascending:false}).order('id',{ascending:true}).range(offset,offset+pageSize-1);if(t.error)throw new Error('거래를 불러오지 못했어요.');const page=(t.data||[]) as Tx[];all.push(...page);if(page.length<pageSize)break}const b=await supabase.from('money_log_budgets').select('month,amount,saving_target');if(b.error)throw new Error('예산을 불러오지 못했어요.');const [a,w]=await Promise.all([supabase.from('money_log_assets').select('opening_amount').maybeSingle(),supabase.from('money_log_wishlist').select('id,name,image_url,product_url,price,currency,category,priority,target_month,note,status,transaction_id').order('created_at',{ascending:false})]);if(a.error||w.error)throw new Error('기초 자산 또는 위시리스트를 불러오지 못했어요.');setOpening(Number(a.data?.opening_amount||0));setOpeningInput(String(a.data?.opening_amount||0));setWishes((w.data||[]) as Wish[]);setRows(all);setBudgets((b.data||[]) as Budget[]);setLoaded(true);setError('')}
 useEffect(()=>{load().catch(e=>setError(e.message))},[]);
 const monthly=useMemo(()=>rows.filter(r=>r.date.startsWith(month)),[rows,month]);
 const purchaseRows=monthly.filter(r=>!isSavings(r.type));
 const savingRows=monthly.filter(r=>isSavings(r.type));
 const saved=savingRows.filter(r=>r.type==='saving').reduce((s,r)=>s+r.amount,0);
 const withdrawn=savingRows.filter(r=>r.type==='withdrawal').reduce((s,r)=>s+r.amount,0),netSaved=saved-withdrawn;
 const totalSaved=rows.filter(r=>r.type==='saving'&&r.date.slice(0,7)<=month).reduce((s,r)=>s+r.amount,0);
 const budget=budgets.find(b=>b.month===month)?.amount||0, savingGoal=budgets.find(b=>b.month===month)?.saving_target||0;
 const cardRows=rows.flatMap(r=>r.type==='expense'&&r.method==='신용카드'?(r.installments.length?r.installments.map((p,i)=>({r,month:p.month,amount:totalPayment(p),fee:p.fee,index:i+1,count:r.installments.length})):r.dueMonth?[{r,month:r.dueMonth,amount:r.amount,fee:0,index:1,count:1}]:[]):[]);
 const dueRows=cardRows.filter(p=>p.month===month).sort((a,b)=>b.r.date.localeCompare(a.r.date));
 const [paymentPage, setPaymentPage] = useState(0);
 useEffect(() => setPaymentPage(0), [month]);
 const pageSize = 10;
 const pageCount = Math.ceil(dueRows.length / pageSize);
 const currentPaymentPage = Math.max(0, Math.min(paymentPage, pageCount - 1));
 const pageStart = currentPaymentPage * pageSize;
 const pageRows = dueRows.slice(pageStart, pageStart + pageSize);

 const monthExpenses=rows.filter(r=>r.type==='expense').flatMap(r=>r.installments.length?r.installments.filter(p=>p.month===month).map(p=>({category:r.category,amount:totalPayment(p)})):r.date.startsWith(month)?[{category:r.category,amount:r.amount}]:[]);
 const allowanceSpent = rows.reduce((total, row) => {
  if (!countsTowardAllowance(row)) return total;
  const useDate = statementDetails(row)?.usedOn ?? row.date;
  return useDate.startsWith(month) ? total + row.amount : total;
 }, 0);
 const allowanceRemaining = budget ? budget - allowanceSpent : null;
 const cardDue = dueRows.reduce((total, payment) => total + payment.amount, 0);
 const [confirmedCardPayments, setConfirmedCardPayments] = useState<Record<string, number>>(() => {
  try { return JSON.parse(localStorage.getItem('budget-book-card-withdrawals') || '{}') ?? {}; }
  catch { return {}; }
 });
 const cardPaymentDate = month + '-15';
 const currentDate = today();
 const cardConfirmed = cardDue > 0 && confirmedCardPayments[month] === cardDue;
 const calendarRows = monthly.filter(row => row.type !== 'expense' || row.method !== '신용카드');
 const cashOut = (items: Tx[]) => items.reduce((total, row) =>
  row.date <= currentDate && (row.type === 'expense' || row.type === 'saving') ? total + row.amount : total, 0);
 const cashOutForMonth = cashOut(calendarRows) + (cardConfirmed ? cardDue : 0);
 function toggleCardConfirmation() {
  const next = {...confirmedCardPayments};
  if (cardConfirmed) delete next[month];
  else next[month] = cardDue;
  try {
   localStorage.setItem('budget-book-card-withdrawals', JSON.stringify(next));
   setConfirmedCardPayments(next);
  } catch {
   setError('이 기기에 출금 확인을 저장하지 못했어요.');
  }
 }
 const spend=monthExpenses.reduce((s,r)=>s+r.amount,0),income=monthly.filter(r=>r.type==='income').reduce((s,r)=>s+r.amount,0);
 const nonCardSpending = calendarRows.filter(row => row.type === 'expense').reduce((total,row) => total + row.amount,0);
 const projectedAfterSavings = income - nonCardSpending - cardDue - netSaved;

 const categories=expenseCats.map((name,i)=>({name,color:palette[i],amount:monthExpenses.filter(r=>r.category===name).reduce((s,r)=>s+r.amount,0)})).filter(c=>c.amount>0).sort((a,b)=>b.amount-a.amount);
 const signed=(r:Tx)=>tab==='savings'?(r.type==='saving'?'+':'−'):(r.type==='income'||r.type==='withdrawal'?'+':'−');
 const filtered=monthly.filter(r=>(filter==='all'||r.type==='expense'&&r.category===filter)&&(typeFilter==='all'||r.type===typeFilter)&&[r.merchant,r.category,r.note,r.method].join(' ').toLowerCase().includes(query.toLowerCase())).sort((a,b)=>b.date.localeCompare(a.date));
 const calendarDate=selectedDate.startsWith(month)?selectedDate:month+'-01';
 const [calendarPage, setCalendarPage] = useState(0);
 useEffect(() => setCalendarPage(0), [calendarDate]);
 const calendarDayRows = calendarRows.filter(row => row.date === calendarDate);
 const calendarPageCount = Math.ceil(calendarDayRows.length / pageSize);
 const currentCalendarPage = Math.max(0, Math.min(calendarPage, calendarPageCount - 1));
 const calendarPageStart = currentCalendarPage * pageSize;
 const calendarPageRows = calendarDayRows.slice(calendarPageStart, calendarPageStart + pageSize);

 const daysInMonth=new Date(Date.UTC(Number(month.slice(0,4)),Number(month.slice(5)),0)).getUTCDate();
 const weekday=new Date(month+'-01T00:00:00Z').getUTCDay();
 const filteredTotal=filtered.filter(r=>r.type==='expense').reduce((a,r)=>a+r.amount,0);
 const filteredIncome=filtered.filter(r=>r.type==='income').reduce((a,r)=>a+r.amount,0);
 const upcoming=Array.from({length:6},(_,i)=>{const m=shift(month,i);return {month:m,amount:cardRows.filter(p=>p.month===m).reduce((a,p)=>a+p.amount,0)}});
 const unassigned=rows.filter(r=>r.type==='expense'&&r.method==='신용카드'&&!r.dueMonth);
 const maxDue=Math.max(1,...upcoming.map(x=>x.amount));
 useEffect(()=>{setBudgetInput(budget?String(budget):'');setSavingGoalInput(savingGoal?String(savingGoal):'')},[budget,savingGoal,month]);
 useEffect(()=>{if(notice){const t=setTimeout(()=>setNotice(''),3000);return()=>clearTimeout(t)}},[notice]);
 async function mutate(body:{action:string;month?:string;amount?:number;id?:string;transaction?:Tx}){setBusy(true);setError('');try{if(!supabase)throw new Error('연결되지 않았어요.');const {data:{user},error:authError}=await supabase.auth.getUser();if(authError||!user)throw new Error('다시 로그인해 주세요.');const uid=user.id;let result;
 if(body.action==='opening'){result=await supabase.from('money_log_assets').upsert({user_id:uid,opening_amount:body.amount},{onConflict:'user_id'})}
 else if(body.action==='budget'){result=await supabase.from('money_log_budgets').upsert({user_id:uid,month:body.month,amount:body.amount,saving_target:savingGoal},{onConflict:'user_id,month'})}
 else if(body.action==='saving_goal'){result=await supabase.from('money_log_budgets').upsert({user_id:uid,month:body.month,amount:budget,saving_target:body.amount},{onConflict:'user_id,month'})}
 else if(body.action==='delete'){result=await supabase.from('money_log_transactions').delete().eq('id',body.id!).eq('user_id',uid)}
 else if(body.action==='save'&&body.transaction){const t=body.transaction;const fields={date:t.date,type:t.type,merchant:t.merchant.trim(),amount:t.amount,category:t.category,method:t.method,due_month:t.type==='expense'&&t.method==='신용카드'?t.dueMonth:null,note:t.note,include_in_allowance:t.type === 'expense' ? t.includeInAllowance ?? null : null,installments:t.type==='expense'&&t.method==='신용카드'?t.installments:[]};result=t.id?await supabase.from('money_log_transactions').update(fields).eq('id',t.id).eq('user_id',uid):await supabase.from('money_log_transactions').insert({user_id:uid,source:'manual',...fields})}
 else throw new Error('잘못된 요청이에요.');if(result.error)throw new Error('저장하지 못했어요. 입력값과 접근 권한을 확인해 주세요.');await load();return true}catch(e){setError(e instanceof Error?e.message:'다시 시도해주세요.');return false}finally{setBusy(false)}}
 async function save(e:FormEvent){e.preventDefault();if(!editor)return;if(!validInstallments(editor.installments,editor.dueMonth)){setError('할부 월별 금액과 결제월을 확인해 주세요.');return;}if(await mutate({action:'save',transaction:editor})){setEditor(null);setNotice('거래를 저장했어요.');}}
 async function erase(t:Tx){if(!confirm(t.installments.length?'이 거래와 전체 할부 일정을 삭제할까요?':'이 거래를 삭제할까요?'))return;if(await mutate({action:'delete',id:t.id}))setNotice('거래를 삭제했어요.')}
 function add(type:TxType=tab==='savings'?'saving':'expense'){setEditor({...empty(month===today().slice(0,7)?today():month+'-01'),type,...(isSavings(type)?{category:type==='saving'?'저축':'저축 인출',method:'이체'}:{})})}
 function exportData(){const a=document.createElement('a');const url=URL.createObjectURL(new Blob([JSON.stringify({version:3,exportedAt:new Date().toISOString(),transactions:rows,budgets,opening_amount:opening,wishlist:wishes},null,2)],{type:'application/json'}));a.href=url;a.download='money-log-'+today()+'.json';a.click();URL.revokeObjectURL(url)}
 function table(items:Tx[],limit?:number){return items.length?<><div className="table-wrap"><table><thead><tr><th>날짜</th><th>사용처</th><th>카테고리</th><th>결제수단</th><th className="right">금액</th><th><span className="sr">관리</span></th></tr></thead><tbody>{items.slice(0,limit||items.length).map(r=>{const statement=statementDetails(r);return <tr key={r.id}><td className="date-cell">{statement?'청구 '+r.date.slice(5).replace('-','.'):r.date.slice(5).replace('-','.')}</td><td><span className="transaction-name"><span className="category-emoji" aria-hidden="true">{categoryEmoji[r.category]??'🧾'}</span><b>{r.merchant}</b></span>{statement?<small>이용일 {statement.usedOn} · {statement.payment}</small>:r.note&&<small>{r.note}</small>}</td><td><span className={'tag transaction-tag tx-tag-'+r.type}>{r.category}</span></td><td>{statement?'신한 신용카드':r.method}{r.installments.length>0&&<small>{r.installments.length}개월 할부</small>}</td><td className={'right number tx-'+r.type}>{signed(r)}{won(r.amount)}</td><td><div className="actions"><button title="수정" aria-label="수정" className="icon-btn" onClick={()=>setEditor({...r})}><Pencil size={15}/></button><button title="삭제" aria-label="삭제" className="icon-btn" disabled={busy} onClick={()=>erase(r)}><Trash2 size={15}/></button></div></td></tr>})}</tbody></table></div><div className="mobile-records">{items.slice(0,limit||items.length).map(r=>{const statement=statementDetails(r);return <div className="mobile-record" key={r.id}><div><div className="merchant transaction-name"><span className="category-emoji" aria-hidden="true">{categoryEmoji[r.category]??'🧾'}</span>{r.merchant}</div><div className="mobile-meta">{statement?'청구 ':''}{r.date.slice(5).replace('-','.')} · <span className={'transaction-tag tx-tag-'+r.type}>{r.category}</span> · {statement?'신한카드':r.method}{r.installments.length>0?' · '+r.installments.length+'개월 할부':''}</div>{statement?<div className="mobile-note">이용일 {statement.usedOn}<br/>{statement.payment}</div>:r.note&&<div className="mobile-note">{r.note}</div>}</div><div className="mobile-money"><div className={'number tx-'+r.type}>{signed(r)}{won(r.amount)}</div><div className="actions"><button title="수정" aria-label="수정" className="icon-btn" onClick={()=>setEditor({...r})}><Pencil size={15}/></button><button title="삭제" aria-label="삭제" className="icon-btn" disabled={busy} onClick={()=>erase(r)}><Trash2 size={15}/></button></div></div></div>})}</div></>:<div className="empty"><FileText size={25}/><p>{loaded?'아직 기록된 거래가 없어요.':'불러오는 중…'}</p>{loaded&&<button className="outline" onClick={()=>tab==='calendar'?setEditor({...empty(calendarDate),category:filter==='all'?'식비':filter}):add()}><Plus size={16}/> 거래 추가</button>}</div>}
 const titles:Record<string,string>={home:'이번 달 가계부',records:'거래 내역',calendar:'월별 캘린더',cards:'카드 결제 예정',budget:'월 예산',challenges:'지출 챌린지',savings:'저축',wishlist:'위시리스트',settings:'가계부 관리'};
 return <div className="app">
 <aside className={menuOpen?'menu-open':undefined}>
 <button type="button" className="mobile-menu-toggle" aria-expanded={menuOpen} aria-controls="ledger-menu" onClick={()=>setMenuOpen(!menuOpen)}>
  <span>{menuOpen?'[ 메뉴 - ]':'[ 메뉴 + ]'}</span> <span className="mobile-menu-current">{titles[tab]}</span>
 </button>
 <nav id="ledger-menu" aria-label="가계부 메뉴">{sections.map(s=><button key={s.id} aria-current={tab===s.id?'page':undefined} onClick={()=>{setTab(s.id);setMenuOpen(false)}} className={tab===s.id?'nav active':'nav'}><s.icon size={19}/><span>{s.name}</span></button>)}</nav><div className="side-bottom"><div className="private"><Lock size={13}/> 비공개 · 나만 보기</div><button className="textbtn" onClick={onLogout}>로그아웃</button></div></aside>
 <main>
 <ChallengeMarquee challenges={challengeStore.challenges} today={today()} onOpen={id=>{setTab('challenges');setChallengeJump(id)}}/>
 <header className="ledger-heading"><div><h1>{titles[tab]}</h1></div>{tab!=='wishlist'&&tab!=='challenges'&&<button className="primary add" onClick={()=>add()}><Plus size={19}/> {tab==='savings'?'저축 기록':'거래 추가'}</button>}</header>
 {tab!=='settings'&&tab!=='challenges'&&<div className="monthline"><div className="monthctrl"><button aria-label="이전 달" className="icon-btn" onClick={()=>setMonth(shift(month,-1))}><ChevronLeft size={20}/></button><span><CalendarDays size={16}/>{monthLabel(month)}</span><button aria-label="다음 달" className="icon-btn" onClick={()=>setMonth(shift(month,1))}><ChevronRight size={20}/></button></div><button className="textbtn" onClick={()=>setMonth(today().slice(0,7))}>이번 달</button></div>}
 {error&&<div className="alert" role="alert">{error} <button className="textbtn" onClick={()=>load().catch(e=>setError(e.message))}>다시 불러오기</button></div>}
 {tab==='home'&&<>
 <section className="month-receipt" aria-labelledby="receipt-title">
  <div className="receipt-heading">
   <pre className="receipt-print" aria-hidden="true">{printer}</pre><h2 id="receipt-title">월간 정산서</h2>
   <p>{monthLabel(month)}</p>
  </div>
  <dl className="receipt-amounts">
   <div><dt><span className="receipt-mark income-mark" aria-hidden="true">+</span> 수입</dt><dd>{won(income)}</dd></div>
   <div><dt><span className="receipt-mark expense-mark" aria-hidden="true">−</span> 지출</dt><dd>{won(spend)}</dd></div>
   <div><dt>순저축</dt><dd>{won(netSaved)}</dd></div>
   <div><dt>저축 후 예상 잔액</dt><dd>{won(projectedAfterSavings)}</dd></div>
  </dl>
  <section className="receipt-items" aria-labelledby="receipt-items-title">
   <div className="receipt-items-heading">
    <h3 id="receipt-items-title">최근 거래</h3>
    <button className="textbtn" onClick={()=>setTab('records')}>전체 보기</button>
   </div>
   {purchaseRows.length ? <ul>
    {purchaseRows.slice(0,6).map(row=><li key={row.id}>
     <time dateTime={row.date}>{row.date.slice(5).replace('-','.')}</time>
     <span className="receipt-item-name"><span className="category-emoji" aria-hidden="true">{categoryEmoji[row.category]??'🧾'}</span> {row.merchant}</span>
     <span className="receipt-leader" aria-hidden="true"/>
     <strong className={'tx-'+row.type}>{signed(row)}{won(row.amount)}</strong>
    </li>)}
   </ul> : <p>{loaded?'이 달에 등록된 거래가 없어요.':'거래를 불러오는 중…'}</p>}
  </section>
  <div className="receipt-total"><span>남은 생활비</span><strong>{allowanceRemaining === null ? '—' : won(allowanceRemaining)}</strong></div>
  <div className="metric-foot">
   <span>{budget?won(allowanceSpent)+' 사용 / '+won(budget):'월 생활비를 설정해 주세요.'}</span>
   <button onClick={()=>setTab('budget')}>예산 설정</button>
  </div>
  <dl className="receipt-amounts"><div><dt>이달 카드 결제 예정</dt><dd>{won(cardDue)}</dd></div></dl>
  <p className="receipt-note">생활비에 포함된 거래만 이용일 기준으로 차감</p>
  <div className="receipt-barcode" aria-hidden="true"/>
 </section>
 <CashBalance
  movements={rows.filter(row=>row.type!=='expense'||row.method!=='신용카드').map(row=>({date:row.date,amount:(row.type==='expense'||row.type==='saving'?-1:1)*row.amount}))}
  cards={Object.entries(cardRows.reduce<Record<string,number>>((totals,payment)=>{
   totals[payment.month]=(totals[payment.month]??0)+payment.amount;
   return totals;
  },{})).map(([dueMonth,amount])=>({date:dueMonth+'-15',amount,confirmed:confirmedCardPayments[dueMonth]===amount}))}
  today={currentDate} transactionsReady={loaded}/>
 <Challenges challengeStore={challengeStore} expenses={rows.filter(row=>row.type==='expense').map(row=>({date:statementDetails(row)?.usedOn ?? row.date,category:row.category,amount:row.amount}))} categories={expenseCats} today={today()} transactionsReady={loaded}/>
 <div className="savings-summary panel" role="group" aria-label="이번 달 저축"><div><span className="muted">이번 달 순저축</span><strong>{won(netSaved)}</strong></div><div className="saving-mini"><span className="muted">월 목표 {savingGoal?won(savingGoal):"미설정"}</span><div className="progress"><div style={{width:savingGoal?Math.max(0,Math.min(100,saved/savingGoal*100))+"%":"0%"}}/></div></div><button className="textbtn" onClick={()=>setTab("savings")}>저축 관리</button></div><div className="panels"><section className="panel"><div className="panel-head"><h2>카테고리별 소비</h2><span>이번 달</span></div>{categories.length?<><div className="segments">{categories.map(c=><div key={c.name} style={{width:c.amount/spend*100+'%',background:c.color}}/>)}</div><div className="cat-list">{categories.map(c=><div key={c.name}><span className="dot" style={{background:c.color}}/><span>{c.name}</span><span className="pct">{Math.round(c.amount/spend*100)}%</span><b>{won(c.amount)}</b></div>)}</div></>:<div className="empty chart-empty"><div className="empty-ring"/><p>지출을 기록하면 분류별로 볼 수 있어요.</p></div>}</section>
 <section className="panel"><div className="panel-head"><h2>카드 결제 예정</h2><button className="textbtn" onClick={()=>setTab('cards')}>자세히</button></div><div className="bar-list">{upcoming.map(p=><div key={p.month}><div><span>{Number(p.month.slice(5))}월</span><b>{won(p.amount)}</b></div><div className="bar"><i style={{width:p.amount/maxDue*100+'%'}}/></div></div>)}</div><p className="muted">할부 원금과 입력한 수수료 포함</p></section></div>
 </>}
 {tab==='challenges'&&<Challenges hideHeading challengeStore={challengeStore} expenses={rows.filter(row=>row.type==='expense').map(row=>({date:statementDetails(row)?.usedOn ?? row.date,category:row.category,amount:row.amount}))} categories={expenseCats} today={today()} transactionsReady={loaded}/>}
 {(tab==='records'||tab==='calendar')&&<section className={'panel records-panel'+(tab==='calendar'?' calendar-panel':'')}><div className="panel-head"><h2>{tab === 'calendar' ? '통장 출금 달력' : filtered.length + '건의 거래'}</h2><div className="type-switch view-switch"><button className={tab==='records'?'selected':''} onClick={()=>setTab('records')}><List size={16}/> 리스트</button><button className={tab==='calendar'?'selected':''} onClick={()=>setTab('calendar')}><CalendarDays size={16}/> 캘린더</button></div></div>{tab === 'records' && <><div className="record-toolbar"><div className="search"><Search size={16}/><input aria-label="거래 검색" placeholder="거래 검색" value={query} onChange={e=>setQuery(e.target.value)}/></div><select aria-label="거래 유형" value={typeFilter} onChange={e=>{setTypeFilter(e.target.value);if(e.target.value!=='expense')setFilter('all')}}><option value="all">전체 거래</option><option value="expense">지출</option><option value="income">수입</option><option value="saving">저축</option><option value="withdrawal">저축 인출</option></select></div><div className="category-filter" aria-label="지출 카테고리">{['all',...expenseCats].map(c=><button key={c} className={filter===c?'selected':''} onClick={()=>{setFilter(c);if(c!=='all')setTypeFilter('expense')}}>{c==='all'?'전체 카테고리':c}</button>)}</div><div className="record-total"><span>선택 거래 합계 · 거래일 기준</span><div className="record-sums"><span>지출 <b className="tx-expense">−{won(filteredTotal)}</b></span><span>수입 <b className="tx-income">+{won(filteredIncome)}</b></span></div></div></>}{tab==='records'?table(filtered):<><div className="record-total"><span>이달 나간 돈 · 저축 포함</span><b>{won(cashOutForMonth)}</b></div>{cardDue > 0 && !cardConfirmed && <div className="record-total"><span>15일 카드 출금 예정</span><b>{won(cardDue)}</b></div>}<div className="calendar-grid" aria-label={monthLabel(month)+' 날짜별 입출금'}>{['일','월','화','수','목','금','토'].map(d=><div className="calendar-week" key={d}>{d}</div>)}{Array.from({length:weekday},(_,i)=><div className="calendar-blank" aria-hidden="true" key={'blank'+i}/>)}{Array.from({length:daysInMonth},(_,i)=>{const d=month+'-'+String(i+1).padStart(2,'0'),items=calendarRows.filter(r=>r.date===d),cardOnDay=d===cardPaymentDate?cardDue:0,amount=cashOut(items)+(cardConfirmed?cardOnDay:0),dayIncome=items.filter(r=>r.date<=currentDate&&(r.type==='income'||r.type==='withdrawal')).reduce((a,r)=>a+r.amount,0);return <button key={d} className={'calendar-day '+((d===calendarDate?'selected ':'')+(amount&&dayIncome?'day-mixed':amount?'day-expense':dayIncome?'day-income':''))} aria-label={d+' 출금 '+won(amount)+' 입금 '+won(dayIncome)+(cardOnDay && !cardConfirmed?' 카드 출금 예정 '+won(cardOnDay):'')} aria-pressed={d===calendarDate} onClick={()=>setSelectedDate(d)}><span className={'day-number '+(d===today()?'is-today':'')}><span aria-hidden="true" className="date-bracket">[</span>{String(i+1).padStart(2,'0')}<span aria-hidden="true" className="date-bracket">]</span></span><div className="day-totals">{amount>0&&<span className="day-amount tx-expense" title={'출금 '+won(amount)}>−<span className="day-full">{amount.toLocaleString('ko-KR')}</span><span className="day-compact">{compactDayAmount.format(amount)}</span></span>}{dayIncome>0&&<span className="day-amount tx-income" title={'수입 '+won(dayIncome)}>+<span className="day-full">{dayIncome.toLocaleString('ko-KR')}</span><span className="day-compact">{compactDayAmount.format(dayIncome)}</span></span>}{cardOnDay>0&&!cardConfirmed&&<span className="day-amount muted" title={'카드 출금 예정 '+won(cardOnDay)}>카드 예정</span>}{!amount&&!dayIncome&&!cardOnDay&&items.length>0&&<span className="day-amount muted">{items.length}건</span>}</div></button>})}{Array.from({length:(7-(weekday+daysInMonth)%7)%7},(_,i)=><div className="calendar-blank" aria-hidden="true" key={'end-'+i}/>)}</div><div className="panel-head day-head"><h2>{Number(calendarDate.slice(5,7))}월 {Number(calendarDate.slice(8))}일</h2><button className="outline" onClick={()=>setEditor({...empty(calendarDate),category:filter==='all'?'식비':filter})}><Plus size={16}/> 거래 추가</button></div>{calendarDate===cardPaymentDate && cardDue>0 && <div className="due-row">
 <div><b>신용카드 {cardConfirmed ? '출금 완료' : '출금 예정'}</b><small>{won(cardDue)} · {dueRows.length}건</small></div>
 <button type="button" className="outline" disabled={!cardConfirmed && currentDate<cardPaymentDate} onClick={toggleCardConfirmation}>{cardConfirmed ? '확인 취소' : '출금 확인'}</button>
 </div>}{(calendarDate!==cardPaymentDate || cardDue===0 || calendarDayRows.length>0) && table(calendarPageRows)}
 {calendarPageCount>1 && <div className="monthctrl" role="group" aria-label="캘린더 거래 페이지" style={{justifyContent:'center',marginTop:12}}>
  <button type="button" className="icon-btn" aria-label="이전 페이지" disabled={currentCalendarPage===0} onClick={()=>setCalendarPage(currentCalendarPage-1)}><ChevronLeft size={20}/></button>
  <span aria-live="polite">{currentCalendarPage+1} / {calendarPageCount}</span>
  <button type="button" className="icon-btn" aria-label="다음 페이지" disabled={currentCalendarPage+1===calendarPageCount} onClick={()=>setCalendarPage(currentCalendarPage+1)}><ChevronRight size={20}/></button>
 </div>}</>}</section>}
 {tab==='wishlist'&&<Wishlist items={wishes} month={month} categories={expenseCats} remaining={allowanceRemaining} reload={load} notify={setNotice}/>}
 {tab==='cards'&&<><section className="panel"><div className="panel-head"><h2>월별 결제 예정 금액</h2><span>직접 지정한 결제월 기준</span></div><div className="bar-list large">{upcoming.map(p=><div key={p.month}><div><span>{monthLabel(p.month)}</span><b>{won(p.amount)}</b></div><div className="bar"><i style={{width:p.amount/maxDue*100+'%'}}/></div></div>)}</div><p className="muted">결제월을 지정한 일시불과 할부 원금·수수료를 합산해요. 실제 청구서와 비교해 금액을 수정할 수 있어요.</p></section><section className="panel recent receipt-edge"><div className="panel-head"><h2>{monthLabel(month)} 결제 내역</h2><span>{dueRows.length}건</span></div>{dueRows.length?<><div className="due-list">{pageRows.map(p=><div className="due-row" key={p.r.id+"-"+p.index}><div><b>{p.r.merchant}</b><small>{p.count>1?p.index+"/"+p.count+"회차 · 수수료 "+won(p.fee):"일시불"} · 승인 {p.r.date}</small></div><div className="due-right"><b>{won(p.amount)}</b><button className="icon-btn" aria-label={p.r.merchant+" 할부 수정"} title="금액 수정" onClick={()=>setEditor({...p.r})}><Pencil size={16}/></button></div></div>)}</div>{pageCount > 1 && <div className="monthctrl" role="group" aria-label="결제 내역 페이지">
 <button type="button" className="icon-btn" aria-label="이전 페이지" disabled={currentPaymentPage === 0} onClick={() => setPaymentPage(currentPaymentPage - 1)}><ChevronLeft size={20}/></button>
 <span aria-live="polite">{currentPaymentPage + 1} / {pageCount}</span>
 <button type="button" className="icon-btn" aria-label="다음 페이지" disabled={currentPaymentPage + 1 === pageCount} onClick={() => setPaymentPage(currentPaymentPage + 1)}><ChevronRight size={20}/></button>
 </div>}</>:<div className="empty"><p>이 달에 예정된 결제가 없어요.</p></div>}</section><section className="panel recent"><div className="panel-head"><h2>결제 예정월 미지정</h2><span>{unassigned.length}건</span></div>{table(unassigned)}</section></>}
 {tab==='budget'&&<section className="panel budget-panel"><div className="panel-head"><h2>{monthLabel(month)}의 예산</h2></div><form onSubmit={async e=>{e.preventDefault();if(await mutate({action:'budget',month,amount:Number(budgetInput)}))setNotice('예산을 저장했어요.')}}><label>월 생활비 예산</label><div className="amount-input"><span>₩</span><input type="number" min="0" max="10000000000" step="1" required value={budgetInput} onChange={e=>setBudgetInput(e.target.value)} placeholder="0"/></div><p className="muted">생활비에 포함된 지출을 이용일 기준으로 계산해요. 식비·기타는 기본으로 포함되며, 거래마다 바꿀 수 있어요.</p><button className="primary" disabled={busy}>예산 저장</button></form><div className="budget-stat"><span>사용한 생활비</span><b className="tx-expense">{won(allowanceSpent)}</b></div><div className="budget-stat"><span>남은 생활비</span><b>{allowanceRemaining === null ? '—' : won(allowanceRemaining)}</b></div></section>}
 {tab==='savings'&&<><div className="summary savings-metrics"><section className="metric hero"><div className="metric-label">누적 저축 금액 <PiggyBank size={18}/></div><strong>{won(opening + totalSaved)}</strong><p>기초 자산 {won(opening)} + 누적 저축 입금 {won(totalSaved)}</p></section><section className="metric"><div className="metric-label">이번 달 저축 입금</div><strong>{won(saved)}</strong></section></div>
 <SavingsStamps year={Number(month.slice(0, 4))} rows={rows} budgets={budgets}/>
 <section className="panel recent"><div className="panel-head"><h2>기초 자산</h2></div><p className="muted">가계부의 첫 저축 기록 이전에 보유하던 저축액입니다. 월이 바뀌어도 유지되고 월 예산에는 영향을 주지 않아요.</p><form className="goal-form opening-form" onSubmit={async e=>{e.preventDefault();if(await mutate({action:'opening',amount:Number(openingInput)}))setNotice('기초 자산을 저장했어요.')}}><div className="amount-input"><span>₩</span><input aria-label="기초 자산" type="number" required min="0" max="10000000000" step="1" value={openingInput} onChange={e=>setOpeningInput(e.target.value)}/></div><button className="primary" disabled={busy||!loaded}>자산 저장</button></form></section>
 <section className="panel recent"><div className="panel-head"><h2>월 저축 목표</h2></div><form className="goal-form" onSubmit={async e=>{e.preventDefault();if(await mutate({action:'saving_goal',month,amount:Number(savingGoalInput)}))setNotice('저축 목표를 저장했어요.')}}><div className="amount-input"><span>₩</span><input aria-label="월 저축 목표" type="number" min="0" max="10000000000" step="1" value={savingGoalInput} onChange={e=>setSavingGoalInput(e.target.value)} placeholder="0"/></div><button className="primary" disabled={busy}>목표 저장</button></form><div className="progress"><div style={{width:savingGoal?Math.max(0,Math.min(100,saved/savingGoal*100))+'%':'0%'}}/></div><p className="muted">{savingGoal?Math.round(saved/savingGoal*100)+'% 달성 · 남은 목표 '+won(Math.max(0,savingGoal-saved)):'목표 금액을 설정해 주세요.'}</p></section>
 <section className="panel recent receipt-edge"><div className="panel-head"><h2>저축 입금 내역</h2></div>{table(savingRows.filter(row=>row.type==='saving'))}</section><details className="panel recent"><summary>인출 내역 · {won(withdrawn)}</summary><div className="panel-head"><h2>저축 인출</h2><button className="outline" onClick={()=>add('withdrawal')}>인출 기록</button></div>{table(savingRows.filter(row=>row.type==='withdrawal'))}</details></>}
 {tab==='settings'&&<div className="settings"><section className="panel"><div className="panel-head"><h2>접근 권한</h2><Lock size={20}/></div><p>공개 주소에서는 로그인 화면만 표시되고, 등록된 소유자만 금융 데이터에 접근할 수 있어요.</p><button className="outline" onClick={onLogout}>로그아웃</button></section><PasswordChange/>
 <section className="panel">
  <div className="panel-head"><h2>거래 템플릿 관리</h2><span>{templates.length}개</span></div>
  {!templatesReady && <button type="button" className="outline" onClick={()=>void loadTemplates()}>템플릿 다시 불러오기</button>}
  {templatesReady && templates.length===0 && <p className="muted">거래 추가·수정에서 ‘템플릿에 저장’을 누르면 여기에 표시돼요.</p>}
  {templates.map(item=><div className="due-row" key={item.id}>
   <div><b>{item.merchant}</b><small>매월 {item.day}일 · {item.category} · {won(item.amount)}</small></div>
   <div className="actions">
    <button type="button" className="icon-btn" aria-label={item.merchant+' 템플릿 수정'} onClick={()=>{setTemplateStatus('');setTemplateDraft({id:item.id,value:{type:item.type,merchant:item.merchant,amount:item.amount,category:item.category,method:item.method,note:item.note,day:item.day}})}}><Pencil size={16}/></button>
    <button type="button" className="icon-btn" aria-label={item.merchant+' 템플릿 삭제'} onClick={()=>{if(confirm(item.merchant+' 템플릿을 삭제할까요?'))void removeTemplate(item.id)}}><Trash2 size={16}/></button>
   </div>
  </div>)}
  <p className="muted">계정에 저장된 템플릿이에요.</p>
  {!templateDraft && !editor && templateStatus && <p className="muted" role="status">{templateStatus}</p>}
 </section>
 <section className="panel"><div className="panel-head"><h2>데이터 백업</h2><Download size={20}/></div><p>거래 내역, 할부 일정, 저축 기록과 월별 목표를 JSON 파일로 보관할 수 있어요.</p><button className="outline" onClick={exportData} disabled={!loaded}><Download size={16}/> JSON 백업</button></section><section className="panel"><div className="panel-head"><h2>카드 문자 자동화</h2></div><p>아이폰 단축어를 통해 신한 체크카드(3355)와 신한 신용카드(1448) 국내 일시불 승인 문자를 자동 등록해요.</p><p>거래일은 문자 승인일로 기록하고, 신한 신용카드는 매월 1일부터 말일까지의 이용 건이 다음 달 15일에 청구돼요. 할부와 취소 문자는 수동으로 기록해 주세요.</p></section></div>}
 </main>
 {notice&&<div className="toast"><Check size={17}/>{notice}</div>}
 {templateDraft && <div className="overlay" onClick={()=>{setTemplateDraft(null);setTemplateStatus('')}}>
 <section className="modal" role="dialog" aria-modal="true" aria-labelledby="template-edit-title" onClick={event=>event.stopPropagation()}>
  <div className="panel-head"><h2 id="template-edit-title">템플릿 수정</h2><button type="button" className="icon-btn" aria-label="닫기" onClick={()=>{setTemplateDraft(null);setTemplateStatus('')}}><X size={20}/></button></div>
  <form onSubmit={saveTemplateEdit}>
   <label htmlFor="template-name">이름</label><input id="template-name" required maxLength={120} value={templateDraft.value.merchant} onChange={event=>setTemplateDraft({...templateDraft,value:{...templateDraft.value,merchant:event.target.value}})}/>
   <label htmlFor="template-amount">금액 (원)</label><input id="template-amount" required type="number" min="1" max="10000000000" step="1" value={templateDraft.value.amount||''} onChange={event=>setTemplateDraft({...templateDraft,value:{...templateDraft.value,amount:Number(event.target.value)}})}/>
   <label htmlFor="template-day">매월 며칠</label><input id="template-day" required type="number" min="1" max="31" step="1" value={templateDraft.value.day||''} onChange={event=>setTemplateDraft({...templateDraft,value:{...templateDraft.value,day:Number(event.target.value)}})}/>
   <label htmlFor="template-note">메모 (선택)</label><input id="template-note" maxLength={500} value={templateDraft.value.note} onChange={event=>setTemplateDraft({...templateDraft,value:{...templateDraft.value,note:event.target.value}})}/>
   {templateStatus && <p className="alert" role="status">{templateStatus}</p>}
   <button type="submit" className="primary full" disabled={templateBusy}>템플릿 저장</button>
  </form>
 </section>
 </div>}
 {editor&&<div className="overlay" onClick={()=>!busy&&setEditor(null)}><section className="modal" role="dialog" aria-modal="true" aria-label="거래 편집" onClick={e=>e.stopPropagation()}><div className="panel-head"><h2>{editor.id?'거래 수정':'거래 추가'}</h2><button className="icon-btn" aria-label="닫기" onClick={()=>setEditor(null)}><X size={21}/></button></div><form onSubmit={save}>
 {!editor.id && templates.length>0 && <details className="installment-box">
  <summary>저장한 거래 템플릿</summary>
  {templates.map(item => <div className="due-row" key={item.id}>
   <button className="textbtn" type="button" onClick={() => {setEditor(draftFromTemplate(item, editor.date.slice(0, 7)));setTemplateStatus('템플릿을 불러왔어요. 내용 확인 후 저장해 주세요.')}}>{item.merchant} · {won(item.amount)}</button>
   <button className="icon-btn" type="button" aria-label={item.merchant + ' 템플릿 삭제'} disabled={templateBusy} onClick={() => void removeTemplate(item.id)}><Trash2 size={15}/></button>
  </div>)}
 </details>}
 <div className="type-switch transaction-switch">{(['expense','income','saving','withdrawal'] as const).map(type=><button key={type} type="button" className={'tx-choice-'+type+(editor.type===type?' selected':'')} onClick={()=>{if(editor.type===type)return;if(editor.installments.length&&!confirm('현재 할부 일정을 삭제하고 거래 유형을 변경할까요?'))return;setEditor({...editor,type,category:type==='expense'?'식비':type==='income'?'급여':type==='saving'?'저축':'저축 인출',method:isSavings(type)?'이체':editor.method,dueMonth:null,installments:[]})}}>{type==='expense'?'지출':type==='income'?'수입':type==='saving'?'저축':'인출'}</button>)}</div>
 <label>금액</label><div className={'amount-input tx-editor-'+editor.type}><span>₩</span><input autoFocus required type="number" min="1" max="10000000000" step="1" placeholder="0" value={editor.amount||''} onChange={e=>{const amount=Number(e.target.value),plan=editor.installments,hadDefault=plan.length&&plan.reduce((s,p)=>s+p.principal,0)===editor.amount;setEditor({...editor,amount,installments:hadDefault?splitInstallments(amount,plan.length,editor.dueMonth!).map((p,i)=>({...p,fee:plan[i].fee})):plan})}}/></div>
 <label>{isSavings(editor.type)?'저축 계좌 / 목적':'사용처 / 내용'}</label><input required maxLength={120} placeholder={isSavings(editor.type)?"예: 적금, 여행 저축":"예: 편의점"} value={editor.merchant} onChange={e=>setEditor({...editor,merchant:e.target.value})}/>
 <div className="form-grid"><div><label>날짜</label><input required type="date" value={editor.date} onChange={e=>setEditor({...editor,date:e.target.value})}/></div><div><label>카테고리</label><select value={editor.category} onChange={e=>setEditor({...editor,category:e.target.value})}>{(editor.type==='expense'?expenseCats:editor.type==='income'?['급여','기타수입']:editor.type==='saving'?['저축']:['저축 인출']).map(c=><option key={c}>{c}</option>)}</select></div></div>
 <div className="form-grid"><div><label>결제수단</label><select value={editor.method} onChange={e=>{if(editor.installments.length&&!confirm('현재 할부 일정을 삭제하고 결제수단을 변경할까요?'))return;setEditor({...editor,method:e.target.value,dueMonth:null,installments:[]})}}>{methods.map(m=><option key={m}>{m}</option>)}</select></div>{editor.type==='expense'&&editor.method==='신용카드'&&<div><label>{editor.installments.length?"첫 결제 예정월":"결제 예정월 (선택)"}</label><input type="month" required={editor.installments.length>0} value={editor.dueMonth||''} onChange={e=>{const first=e.target.value||null;setEditor({...editor,dueMonth:first,installments:first?editor.installments.map((p,i)=>({...p,month:shift(first,i)})):[]})}}/></div>}</div>
 {editor.type==='expense'&&editor.method==='신용카드'&&<div className="installment-control"><label>결제 방식</label><select value={editor.installments.length||1} onChange={e=>{const count=Number(e.target.value);if(editor.installments.length&&!confirm('할부 개월 수를 바꾸면 입력한 월별 일정이 다시 계산돼요. 변경할까요?'))return;const first=editor.dueMonth||shift(editor.date.slice(0,7),1);setEditor({...editor,dueMonth:count>1?first:editor.dueMonth,installments:count>1?splitInstallments(editor.amount,count,first):[]})}}><option value={1}>일시불</option>{Array.from({length:59},(_,i)=>i+2).map(n=><option key={n} value={n}>{n}개월 할부</option>)}</select>
 {editor.installments.length>0&&<div className="installment-box"><div className="panel-head"><h2>월별 청구 일정</h2><button className="textbtn" type="button" onClick={()=>{setEditor({...editor,installments:splitInstallments(editor.amount,editor.installments.length,editor.dueMonth!).map((p,i)=>({...p,fee:editor.installments[i].fee}))})}}>원금 재계산</button></div><p className="muted">수수료는 실제 청구서 기준으로 입력하세요.</p><div className="installment-grid installment-labels"><span>결제월</span><span>원금</span><span>수수료</span></div>{editor.installments.map((p,i)=><div className="installment-grid" key={i}><span>{p.month}<small>{i+1}회차</small></span><input aria-label={p.month+' 원금'} required type="number" min="0" max="10000000000" step="1" value={p.principal} onChange={e=>setEditor({...editor,installments:editor.installments.map((v,j)=>j===i?{...v,principal:Number(e.target.value)}:v)})}/><input aria-label={p.month+' 수수료'} required type="number" min="0" max="10000000000" step="1" value={p.fee} onChange={e=>setEditor({...editor,installments:editor.installments.map((v,j)=>j===i?{...v,fee:Number(e.target.value)}:v)})}/></div>)}<div className="installment-totals"><span>총 청구 예정</span><b>{won(editor.installments.reduce((s,p)=>s+totalPayment(p),0))}</b></div><div className="muted">원금 {won(editor.installments.reduce((s,p)=>s+p.principal,0))} + 수수료 {won(editor.installments.reduce((s,p)=>s+p.fee,0))}</div>{editor.installments.reduce((s,p)=>s+p.principal,0)!==editor.amount&&<p className="alert">원금 합계가 구매 금액과 달라요. 실제 청구 금액을 수정한 경우 그대로 저장할 수 있어요.</p>}</div>}</div>}
 {editor.type === 'expense' && <label style={{display:'flex',alignItems:'center',gap:8}}>
  <input type="checkbox" style={{width:'auto',accentColor:'var(--ink)'}} checked={countsTowardAllowance(editor)} onChange={event=>setEditor({...editor,includeInAllowance:event.target.checked})}/>
  생활비에 포함
 </label>}
 <label>메모 (선택)</label><input maxLength={500} value={editor.note} onChange={e=>setEditor({...editor,note:e.target.value})} placeholder="기억하고 싶은 내용"/>
 <div className="form-grid opening-form">
  <button type="button" className="outline" disabled={busy || templateBusy || !templatesReady} onClick={() => saveTemplate(editor)}>템플릿에 저장</button>
  {editor.id && <button type="button" className="outline" disabled={busy} onClick={() => copyToNextMonth(editor)}>다음 달로 복사</button>}
 </div>
 {templateStatus && <p className="muted" role="status">{templateStatus}</p>}
 {error&&<p className="alert">{error}</p>}<button className="primary full" type="submit" disabled={busy}>{busy?'저장 중…':'저장'}</button></form></section></div>}
 </div>
}
