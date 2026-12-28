import React,{useEffect,useState,FormEvent} from 'react';
import {createRoot} from 'react-dom/client';
import type {Session} from '@supabase/supabase-js';
import {Lock,ArrowRight} from './PixelIcons';
import {supabase} from './supabase';
import Ledger from './Ledger';
import './style.css';
function AuthGate(){
 const [session,setSession]=useState<Session|null>(null),[ready,setReady]=useState(false),[authorized,setAuthorized]=useState<boolean|null>(null);
 const [email,setEmail]=useState(''),[password,setPassword]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
 useEffect(()=>{if(!supabase){setReady(true);return}const client=supabase;client.auth.getSession().then(({data,error})=>{if(error)setError('로그인 세션을 확인할 수 없어요.');setSession(data.session);setReady(true)});const {data}=client.auth.onAuthStateChange((_event,next)=>{setSession(next);if(!next)setAuthorized(null)});return()=>data.subscription.unsubscribe()},[]);
 useEffect(()=>{if(!session||!supabase)return;const client=supabase;let active=true;setAuthorized(null);(async()=>{const {data:user,error}=await client.auth.getUser();if(error||!user.user){if(active)setAuthorized(false);return}const access=await client.rpc('money_log_can_access');if(active)setAuthorized(!access.error&&access.data===true)})();return()=>{active=false}},[session?.user.id]);
 async function login(e:FormEvent){e.preventDefault();if(!supabase)return;setBusy(true);setError('');try{const {error}=await supabase.auth.signInWithPassword({email:email.trim(),password});if(error)setError('이메일과 비밀번호를 확인해 주세요.');else setPassword('')}catch{setError('연결 상태를 확인하고 다시 시도해 주세요.')}finally{setBusy(false)}}
 async function logout(){await supabase?.auth.signOut();setSession(null);setAuthorized(null);setPassword('')}
 if(session&&authorized===true)return <div className="ledger-frame"><Ledger onLogout={logout}/></div>;
 return <main className="login-shell"><section className="login-box"><div className="brand"><span className="brandmark"><span/><span/><span/></span><div>Budget <span>Book</span></div></div><div className="login-lock"><Lock size={22}/></div><h1>나만의 가계부</h1><p className="login-description">등록된 소유자만 접근할 수 있어요.</p>
 {!supabase?<div className="alert">아직 Supabase 연결이 완료되지 않았어요. 연결 후 사용할 수 있습니다.</div>:!ready||session&&authorized===null?<p>접근 권한을 확인하고 있어요…</p>:session&&authorized===false?<><div className="alert">접근 권한이 없는 계정입니다.</div><button className="outline full" onClick={logout}>로그아웃</button></>:<form onSubmit={login}><label htmlFor="email">이메일</label><input id="email" type="email" autoComplete="username" required value={email} onChange={e=>setEmail(e.target.value)} placeholder="이메일 입력"/><label htmlFor="password">비밀번호</label><input id="password" type="password" autoComplete="current-password" required value={password} onChange={e=>setPassword(e.target.value)} placeholder="비밀번호 입력"/>{error&&<p className="alert">{error}</p>}<button className="primary full" type="submit" disabled={busy}>{busy?'로그인 중…':'로그인'} <ArrowRight size={17}/></button></form>}</section></main>
}
createRoot(document.getElementById('root')!).render(<React.StrictMode><AuthGate/></React.StrictMode>);
