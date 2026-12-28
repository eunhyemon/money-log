import {createClient} from '@supabase/supabase-js';
declare global {interface Window {MONEY_LOG_CONFIG?:{supabaseUrl:string;supabasePublishableKey:string}}}
const config=window.MONEY_LOG_CONFIG;
const url=config?.supabaseUrl?.trim()||'';
const key=config?.supabasePublishableKey?.trim()||'';
function safeKey(value:string){if(value.startsWith('sb_publishable_'))return true;try{const payload=value.split('.')[1];if(!payload)return false;const decoded=JSON.parse(atob(payload.replace(/-/g,'+').replace(/_/g,'/')));return decoded.role==='anon'}catch{return false}}
const valid=/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/i.test(url)&&safeKey(key);
export const supabase=valid?createClient(url,key,{auth:{storageKey:'money-log-auth-v1',persistSession:true,autoRefreshToken:true,detectSessionInUrl:false}}):null;
