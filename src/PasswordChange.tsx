import {useState,FormEvent} from 'react';
import {KeyRound,Check} from './PixelIcons';
import {supabase} from './supabase';
export default function PasswordChange(){
 const [open,setOpen]=useState(false),[current,setCurrent]=useState(''),[next,setNext]=useState(''),[confirm,setConfirm]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[success,setSuccess]=useState(false);
 function clear(){setCurrent('');setNext('');setConfirm('');setError('')}
 async function submit(e:FormEvent){
  e.preventDefault();setError('');setSuccess(false);
  if(!supabase){setError('인증 서버에 연결할 수 없어요.');return}
  if(next.length<8){setError('새 비밀번호는 8자 이상이어야 해요.');return}
  if(next!==confirm){setError('새 비밀번호와 확인이 일치하지 않아요.');return}
  if(current===next){setError('기존 비밀번호와 다른 비밀번호를 입력해 주세요.');return}
  setBusy(true);
  try{
   const {data:{user},error:authError}=await supabase.auth.getUser();
   if(authError||!user){setError('로그인 세션이 만료됐어요. 다시 로그인해 주세요.');return}
   const {error:changeError}=await supabase.auth.updateUser({password:next,current_password:current});
   if(changeError){
    if(changeError.code==='reauthentication_needed'||changeError.code==='reauthentication_not_valid'){setError('보안 확인을 위해 로그아웃 후 다시 로그인하고 시도해 주세요.');return}
    if(changeError.code==='weak_password'){setError('비밀번호 조건을 충족하지 않아요. 더 긴 비밀번호 또는 문자·숫자·특수문자를 사용해 주세요.');return}
    if(changeError.code==='same_password'){setError('기존 비밀번호와 다른 비밀번호를 입력해 주세요.');return}
    setError('비밀번호를 변경하지 못했어요. 현재 비밀번호를 확인한 후 다시 시도해 주세요.');return
   }
   clear();setOpen(false);setSuccess(true);
  }catch{setError('인증 서버에 연결하지 못했어요. 잠시 후 다시 시도해 주세요.')}finally{setBusy(false)}
 }
 return <section className="panel"><div className="panel-head"><h2>비밀번호 변경</h2><KeyRound size={20}/></div>
 <p>현재 비밀번호로 확인한 뒤 새로운 비밀번호를 설정할 수 있어요.</p>
 {success&&<div role="status" className="success-message"><Check size={17}/> 비밀번호를 변경했어요. 다음 로그인부터 새 비밀번호를 사용해 주세요.</div>}
 {!open?<button className="outline" onClick={()=>{setOpen(true);setSuccess(false)}}>비밀번호 변경</button>:<form className="password-form" onSubmit={submit}>
 <label htmlFor="current-password-change">현재 비밀번호</label><input type="password" id="current-password-change" autoComplete="current-password" required value={current} onChange={e=>setCurrent(e.target.value)}/>
 <label htmlFor="new-password-change">새 비밀번호 (8자 이상)</label><input type="password" id="new-password-change" autoComplete="new-password" minLength={8} required value={next} onChange={e=>setNext(e.target.value)}/>
 <label htmlFor="confirm-password-change">새 비밀번호 확인</label><input type="password" id="confirm-password-change" autoComplete="new-password" minLength={8} required value={confirm} onChange={e=>setConfirm(e.target.value)}/>
 {error&&<div role="alert" className="alert password-error">{error}</div>}
 <div className="password-actions"><button className="outline" type="button" disabled={busy} onClick={()=>{clear();setOpen(false)}}>취소</button><button className="primary" type="submit" disabled={busy}>{busy?'변경 중…':'변경 완료'}</button></div>
 </form>}</section>
}
