import {useEffect, useState, type FormEvent} from 'react';
import {Wallet, X} from './PixelIcons';
import {supabase} from './supabase';

type Snapshot = {balance: number; through_date: string};
type CashMovement = {date: string; amount: number};
type CardWithdrawal = {date: string; amount: number; confirmed: boolean};

function calculateCash(snapshot: Snapshot, movements: CashMovement[], cards: CardWithdrawal[], today: string) {
 const cutoff = new Date(today + 'T00:00:00Z');
 cutoff.setUTCDate(cutoff.getUTCDate() + 30);
 const through = cutoff.toISOString().slice(0, 10);
 const recorded = movements.reduce((total, movement) =>
  movement.date > snapshot.through_date && movement.date <= today ? total + movement.amount : total, 0);
 const paidCards = cards.reduce((total, card) =>
  card.confirmed && card.date > snapshot.through_date && card.date <= today ? total + card.amount : total, 0);
 const scheduled = movements.reduce((total, movement) =>
  movement.amount < 0 && movement.date > today && movement.date <= through ? total - movement.amount : total, 0);
 const pendingCards = cards.reduce((total, card) =>
  !card.confirmed && (card.date >= today || card.date > snapshot.through_date) && card.date <= through ? total + card.amount : total, 0);
 const balance = snapshot.balance + recorded - paidCards;
 return {balance, scheduled, pendingCards, available:balance - scheduled - pendingCards};
}

const won = (amount: number) => amount.toLocaleString('ko-KR') + '원';

export default function CashBalance({movements,cards,today,transactionsReady}: {
 movements: CashMovement[];
 cards: CardWithdrawal[];
 today: string;
 transactionsReady: boolean;
}) {
 const [snapshot,setSnapshot] = useState<Snapshot|null>(null);
 const [draft,setDraft] = useState<{balance: string; through_date: string}|null>(null);
 const [loading,setLoading] = useState(true);
 const [busy,setBusy] = useState(false);
 const [error,setError] = useState('');

 async function loadSnapshot() {
  if (!supabase) return;
  setLoading(true);
  setError('');
  try {
   const {data,error} = await supabase.from('money_log_cash_snapshot').select('balance,through_date').maybeSingle();
   if (error) throw error;
   setSnapshot(data);
  } catch {
   setError('현금 잔액을 불러오지 못했어요.');
  } finally {
   setLoading(false);
  }
 }
 useEffect(()=>{void loadSnapshot()},[]);

 async function save(event: FormEvent) {
  event.preventDefault();
  if (!supabase || !draft || busy) return;
  const balance = Number(draft.balance);
  if (!draft.balance || !Number.isSafeInteger(balance) || balance < 0 || balance > 1000000000000 || !draft.through_date || draft.through_date > today) {
   setError('잔액과 기준일을 확인해 주세요.');
   return;
  }
  setBusy(true);
  setError('');
  try {
   const {data:{user},error:authError} = await supabase.auth.getUser();
   if (authError || !user) throw authError || new Error('로그인이 필요해요.');
   const {data,error} = await supabase.from('money_log_cash_snapshot')
    .upsert({user_id:user.id,balance,through_date:draft.through_date},{onConflict:'user_id'})
    .select('balance,through_date').single();
   if (error) throw error;
   setSnapshot(data);
   setDraft(null);
  } catch {
   setError('현금 잔액을 저장하지 못했어요.');
  } finally {
   setBusy(false);
  }
 }

 const amounts = snapshot && transactionsReady ? calculateCash(snapshot,movements,cards,today) : null;
 function openEditor() {
  setError('');
  setDraft({balance:'',through_date:today});
 }

 return <section className="panel recent">
  <div className="panel-head"><h2>현금 통장</h2><button type="button" className="outline" disabled={loading || !!error} onClick={openEditor}><Wallet size={16}/> {snapshot?'잔액 맞추기':'잔액 입력'}</button></div>
  {loading && <p className="muted">현금 잔액을 불러오는 중이에요.</p>}
  {!loading && !draft && error && <p className="alert" role="alert">{error} <button type="button" className="textbtn" onClick={()=>void loadSnapshot()}>다시 불러오기</button></p>}
  {!loading && !snapshot && !error && <p className="muted">은행 앱에 보이는 잔액과 기준일을 입력하면 이후 입출금을 이어서 계산해요.</p>}
  {snapshot && !transactionsReady && <p className="muted">거래를 불러오는 중이에요.</p>}
  {snapshot && amounts && <>
   <div className="budget-stat"><span>기록 기준 현금 잔액</span><b>{won(amounts.balance)}</b></div>
   <div className="budget-stat"><span>예정 지출로 남겨둘 돈</span><b>{won(amounts.scheduled + amounts.pendingCards)}</b></div>
   <div className="budget-stat"><span>쓸 수 있는 현금</span><b>{won(amounts.available)}</b></div>
   <p className="muted">기준일 {snapshot.through_date} · 입력한 기준일 다음 날부터 입출금을 합산해요.</p>
   <p className="muted">앞으로 30일 안에 기록된 지출과 카드 결제 예정액을 남겨둬요. 카드 출금 확인은 이 기기의 캘린더 기록을 사용해요.</p>
  </>}
  {draft && <div className="overlay" onClick={()=>{if(!busy){setDraft(null);setError('')}}}>
   <section className="modal" role="dialog" aria-modal="true" aria-labelledby="cash-snapshot-heading" onClick={event=>event.stopPropagation()}>
    <div className="panel-head"><h2 id="cash-snapshot-heading">통장 잔액 맞추기</h2><button type="button" className="icon-btn" aria-label="닫기" disabled={busy} onClick={()=>{setDraft(null);setError('')}}><X size={20}/></button></div>
    <form onSubmit={save}>
     <label htmlFor="cash-snapshot-balance">은행 앱 잔액 (원)</label>
     <input id="cash-snapshot-balance" type="number" min="0" max="1000000000000" step="1" required value={draft.balance} onChange={event=>setDraft({...draft,balance:event.target.value})}/>
     <label htmlFor="cash-snapshot-date">잔액에 반영된 마지막 날짜</label>
     <input id="cash-snapshot-date" type="date" required max={today} value={draft.through_date} onChange={event=>setDraft({...draft,through_date:event.target.value})}/>
     <p className="muted">기준일 당일 거래가 모두 반영된 잔액을 입력해 주세요. 같은 날에 추가 거래가 생기면 잔액을 다시 맞춰 주세요.</p>
     {error && <p className="alert" role="alert">{error}</p>}
     <button type="submit" className="primary full" disabled={busy}>{busy?'저장 중…':'저장'}</button>
    </form>
   </section>
  </div>}
 </section>;
}
