export type Installment = {month:string; principal:number; fee:number};
export type TxType = 'expense'|'income'|'saving'|'withdrawal';
export const shift=(m:string,by:number)=>{const [y,n]=m.split('-').map(Number);const dt=new Date(Date.UTC(y,n-1+by,1));return dt.toISOString().slice(0,7)};
export const isSavings=(type:TxType)=>type==='saving'||type==='withdrawal';
export const splitInstallments=(amount:number,months:number,firstMonth:string):Installment[]=>{
 if(!Number.isSafeInteger(amount)||amount<0||!Number.isInteger(months)||months<2||months>60||!/^\d{4}-(0[1-9]|1[0-2])$/.test(firstMonth))return [];
 const each=Math.floor(amount/months),remainder=amount%months;
 return Array.from({length:months},(_,i)=>({month:shift(firstMonth,i),principal:each+(i<remainder?1:0),fee:0}));
};
export const totalPayment=(p:Installment)=>p.principal+p.fee;
export function validInstallments(schedule:Installment[],first:string|null){
 return schedule.length===0||(
  schedule.length>=2&&schedule.length<=60&&!!first&&
  schedule.every((p,i)=>p.month===shift(first,i)&&[p.principal,p.fee].every(n=>Number.isSafeInteger(n)&&n>=0&&n<=10000000000)&&totalPayment(p)>0)
 );
}
