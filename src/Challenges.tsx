import {useEffect, useState, type FormEvent} from 'react';
import {Pencil, Plus, Trash2, X} from './PixelIcons';
import {supabase} from './supabase';

type Challenge = {
 id?: string;
 title: string;
 starts_on: string;
 ends_on: string;
 spending_limit: number;
 categories: string[];
};

type Expense = {date: string; category: string; amount: number};

function shiftDate(date: string, days: number) {
 const day = new Date(date + 'T00:00:00Z');
 day.setUTCDate(day.getUTCDate() + days);
 return day.toISOString().slice(0, 10);
}

const money = (amount: number) => amount.toLocaleString('ko-KR') + '원';
const challengeFields = 'id,title,starts_on,ends_on,spending_limit,categories';

export function useChallenges() {
 const [challenges, setChallenges] = useState<Challenge[]>([]);
 const [loading, setLoading] = useState(true);
 const [loadError, setLoadError] = useState('');

 async function loadChallenges() {
  if (!supabase) return;
  setLoading(true);
  setLoadError('');
  const result = await supabase.from('money_log_challenges').select(challengeFields).order('starts_on', {ascending: false});
  if (result.error) setLoadError('챌린지를 불러오지 못했어요.');
  else setChallenges(result.data);
  setLoading(false);
 }

 useEffect(() => { void loadChallenges(); }, []);
 return {challenges, setChallenges, loading, loadError, loadChallenges};
}

export function ChallengeMarquee({challenges,today,onOpen}: {
 challenges: Challenge[];
 today: string;
 onOpen: (id: string) => void;
}) {
 const [paused,setPaused] = useState(false);
 const active = challenges.filter(challenge => challenge.id && challenge.starts_on <= today && challenge.ends_on >= today);
 const shortDate = (date: string) => Number(date.slice(5,7)) + '.' + Number(date.slice(8,10));
 if (!active.length) return null;
 const renderLinks = (duplicate: boolean) => active.map(challenge =>
  <button key={challenge.id} type="button" tabIndex={duplicate ? -1 : undefined} onClick={()=>challenge.id && onOpen(challenge.id)}>
   {shortDate(challenge.starts_on)}–{shortDate(challenge.ends_on)} · {challenge.title} 진행 중 <span aria-hidden="true">→</span>
  </button>
 );
 return <div className="challenge-marquee" data-paused={paused}>
  <div className="challenge-marquee-window">
   <div className="challenge-marquee-track">
    <div className="challenge-marquee-group">{renderLinks(false)}</div>
    <div className="challenge-marquee-group challenge-marquee-copy" aria-hidden="true">{renderLinks(true)}</div>
   </div>
  </div>
  <button type="button" className="challenge-marquee-toggle" aria-label={paused?'챌린지 띠 재생':'챌린지 띠 정지'} onClick={()=>setPaused(value=>!value)}>{paused?'재생':'정지'}</button>
 </div>;
}

export default function Challenges({expenses, categories, today, transactionsReady, challengeStore, hideHeading}: {
 expenses: Expense[];
 categories: string[];
 today: string;
 transactionsReady: boolean;
 challengeStore: ReturnType<typeof useChallenges>;
 hideHeading?: boolean;
}) {
 const {challenges,setChallenges,loading,loadError,loadChallenges} = challengeStore;
 const [draft, setDraft] = useState<Challenge | null>(null);
 const [busy, setBusy] = useState(false);
 const [error, setError] = useState('');

 function addChallenge() {
  const weekday = new Date(today + 'T00:00:00Z').getUTCDay();
  const start = shiftDate(today, (8 - weekday) % 7 || 7);
  setError('');
  setDraft({title:'식비 3만 원 챌린지', starts_on:start, ends_on:shiftDate(start,6), spending_limit:30000,
   categories:categories.filter(category => category === '식비' || category === '카페·간식')});
 }

 function copyChallenge(challenge: Challenge) {
  const daysBetween = (Date.parse(challenge.ends_on) - Date.parse(challenge.starts_on)) / 86400000;
  const start = shiftDate(challenge.ends_on, 1);
  setError('');
  setDraft({
   title:challenge.title, starts_on:start, ends_on:shiftDate(start,daysBetween),
   spending_limit:challenge.spending_limit, categories:challenge.categories,
  });
 }

 async function saveChallenge(event: FormEvent) {
  event.preventDefault();
  if (!supabase || !draft || busy) return;
  const {id, ...fields} = draft;
  fields.title = fields.title.trim();
  if (!fields.title || !fields.categories.length || fields.ends_on < fields.starts_on) {
   setError('이름과 카테고리를 선택하고 기간을 확인해 주세요.');
   return;
  }
  setBusy(true);
  setError('');
  try {
   const table = supabase.from('money_log_challenges');
   const operation = id ? table.update(fields).eq('id',id) : table.insert(fields);
   const {data,error} = await operation.select(challengeFields).single();
   if (error) {
    setError('챌린지를 저장하지 못했어요.');
    return;
   }
   setChallenges(items => [data,...items.filter(item => item.id !== data.id)].sort((a,b)=>b.starts_on.localeCompare(a.starts_on)));
   setDraft(null);
  } finally {
   setBusy(false);
  }
 }

 async function removeChallenge(challenge: Challenge) {
  if (!supabase || !challenge.id || busy || !confirm('이 챌린지를 삭제할까요?')) return;
  setBusy(true);
  setError('');
  try {
   const {error} = await supabase.from('money_log_challenges').delete().eq('id',challenge.id).select('id').single();
   if (error) setError('챌린지를 삭제하지 못했어요.');
   else setChallenges(items => items.filter(item => item.id !== challenge.id));
  } finally {
   setBusy(false);
  }
 }

 function renderChallenge(challenge: Challenge) {
  const spent = expenses.reduce((total,row) =>
   row.date >= challenge.starts_on && row.date <= challenge.ends_on && row.date <= today && challenge.categories.includes(row.category)
    ? total + row.amount : total, 0);
  const remaining = challenge.spending_limit - spent;
  const status = today < challenge.starts_on ? '시작 전' : today > challenge.ends_on ? '종료' : '진행 중';
  return <article className="installment-box challenge-card" key={challenge.id} id={'challenge-'+challenge.id} tabIndex={-1}>
   <div className="panel-head"><h2>{challenge.title}</h2><span>{status}</span></div>
   <p className="muted">{challenge.starts_on} ~ {challenge.ends_on} · {challenge.categories.join(', ')}</p>
   {transactionsReady ? <>
    <p>{money(spent)} 사용 / {money(challenge.spending_limit)}</p>
    <strong>{money(Math.abs(remaining))} {remaining < 0 ? '초과' : '남음'}</strong>
    <div className="progress" aria-hidden="true"><div style={{width:Math.min(100,spent/challenge.spending_limit*100)+'%'}}/></div>
   </> : <p className="muted">거래를 불러오는 중이에요.</p>}
   <div className="actions opening-form">
    <button type="button" className="textbtn" disabled={busy} onClick={()=>copyChallenge(challenge)}>복사</button>
    <button type="button" className="icon-btn" aria-label={challenge.title+' 수정'} disabled={busy} onClick={()=>{setError('');setDraft({...challenge})}}><Pencil size={16}/></button>
    <button type="button" className="icon-btn" aria-label={challenge.title+' 삭제'} disabled={busy} onClick={()=>void removeChallenge(challenge)}><Trash2 size={16}/></button>
   </div>
  </article>;
 }

 const upcoming = challenges.filter(challenge => challenge.ends_on >= today);
 const completed = challenges.filter(challenge => challenge.ends_on < today);
 return <section className="panel recent">
  <div className="panel-head">{!hideHeading && <h2>지출 챌린지</h2>}<button type="button" className="outline" disabled={loading || busy} onClick={addChallenge}><Plus size={16}/> 챌린지 만들기</button></div>
  {loading && <p className="muted">챌린지를 불러오는 중이에요.</p>}
  {!draft && (loadError || error) && <p className="alert" role="alert">{loadError || error} <button type="button" className="textbtn" onClick={()=>{setError('');void loadChallenges()}}>다시 불러오기</button></p>}
  {!loading && !loadError && !error && !upcoming.length && <p className="muted">진행 중이거나 예정된 챌린지가 없어요.</p>}
  {upcoming.map(renderChallenge)}
  {completed.length > 0 && <details className="opening-form"><summary>지난 챌린지 ({completed.length})</summary>{completed.map(renderChallenge)}</details>}
  {draft && <div className="overlay" onClick={()=>{if(!busy){setDraft(null);setError('')}}}>
   <section className="modal" role="dialog" aria-modal="true" aria-labelledby="challenge-title" onClick={event=>event.stopPropagation()}>
    <div className="panel-head"><h2 id="challenge-title">{draft.id ? '챌린지 수정' : '챌린지 만들기'}</h2>
     <button type="button" className="icon-btn" aria-label="닫기" disabled={busy} onClick={()=>{setDraft(null);setError('')}}><X size={20}/></button>
    </div>
    <form onSubmit={saveChallenge}>
     <label htmlFor="challenge-name">이름</label><input id="challenge-name" required maxLength={80} value={draft.title} onChange={event=>setDraft({...draft,title:event.target.value})}/>
     <label htmlFor="challenge-limit">지출 한도 (원)</label><input id="challenge-limit" required type="number" min="1" max="10000000000" step="1" value={draft.spending_limit || ''} onChange={event=>setDraft({...draft,spending_limit:Number(event.target.value)})}/>
     <div className="form-grid">
      <div><label htmlFor="challenge-start">시작일</label><input id="challenge-start" required type="date" value={draft.starts_on} onChange={event=>{const start=event.target.value;setDraft({...draft,starts_on:start,ends_on:start>draft.ends_on?start:draft.ends_on})}}/></div>
      <div><label htmlFor="challenge-end">종료일</label><input id="challenge-end" required type="date" min={draft.starts_on} value={draft.ends_on} onChange={event=>setDraft({...draft,ends_on:event.target.value})}/></div>
     </div>
     <label>합산할 지출 카테고리</label>
     <div className="category-filter" role="group" aria-label="챌린지 카테고리">
      {categories.map(category=><button key={category} type="button" aria-pressed={draft.categories.includes(category)} className={draft.categories.includes(category)?'selected':''}
       onClick={()=>setDraft({...draft,categories:draft.categories.includes(category)?draft.categories.filter(item=>item!==category):[...draft.categories,category]})}>{category}</button>)}
     </div>
     {error && <p className="alert" role="alert">{error}</p>}
     <button type="submit" className="primary full" disabled={busy}>{busy ? '저장 중…' : '저장'}</button>
    </form>
   </section>
  </div>}
 </section>;
}
