import type {ReportEntry} from './report';
export type SmartEntry = ReportEntry & {id:number;description:string;source_code:string|null;created_at:string};
export type SmartTotals = {closing:number;owed:number;excess:number;work:number;advance:number;payroll:number;carry:number};
export const money=(cents:number)=>new Intl.NumberFormat('en-PH',{style:'currency',currency:'PHP'}).format(cents/100);
export function findEntries(rows:SmartEntry[],query:string,name:(id:string)=>string){
 const q=query.trim().toLowerCase(); if(!q)return [];
 return rows.filter(r=>[r.description,r.category,r.kind,r.entry_date,r.source_code,name(r.user_id),String(r.id)].some(v=>v?.toLowerCase().includes(q))).slice().reverse().slice(0,12);
}
export function answerQuestion(question:string,t:SmartTotals,viewer:boolean,scope:string){
 const q=question.toLowerCase(); const prefix=`${scope}: `;
 if(/profit|revenue|afford|cash on hand|sales/.test(q))return 'The compensation ledger does not track shop revenue, cash on hand or profit. I cannot determine affordability from these records.';
 if(/carry|previous/.test(q))return prefix+`Balance carried forward: ${money(t.carry)}.`;
 if(/advance/.test(q))return prefix+`Cash advances: ${money(t.advance)}; advance excess at closing: ${money(t.excess)}.`;
 if(/paid|payment|payroll/.test(q)&&!/owe|outstanding|balance/.test(q))return prefix+`Recorded payroll payments: ${money(t.payroll)}. This is not independently verified funds transfer.`;
 if(/owe|outstanding|balance/.test(q))return prefix+(viewer?`Total owed: ${money(t.owed)}; advance excess: ${money(t.excess)}.`:`Signed closing balance: ${money(t.closing)}.`);
 if(/earn|work/.test(q))return prefix+`Work earnings: ${money(t.work)}.`;
 if(/summary|summarize|overview/.test(q))return prefix+`Earnings ${money(t.work)}, advances ${money(t.advance)}, payroll ${money(t.payroll)}, signed closing balance ${money(t.closing)}.`;
 return 'I can answer questions about earnings, advances, payroll paid, outstanding balances, carryover and monthly summaries. This local assistant does not make payments or predictions.';
}
export type VoiceDraft={kind:'work';quantity:string;rate:string;description:string}|{kind:'advance';amount:string;description:string};
export function parseVoice(text:string):VoiceDraft|null{
 const work=/^work\s+(\d+(?:\.\d{1,2})?)\s+(?:at|times)\s+(\d+(?:\.\d{1,2})?)\s+for\s+(.+)$/i.exec(text.trim());
 if(work)return {kind:'work',quantity:work[1],rate:work[2],description:work[3].trim()};
 const advance=/^(?:cash\s+)?advance\s+(\d+(?:\.\d{1,2})?)\s+for\s+(.+)$/i.exec(text.trim());
 if(advance)return {kind:'advance',amount:advance[1],description:advance[2].trim()};
 return null;
}
export function paymentAlerts(rows:SmartEntry[]){return rows.filter(r=>r.kind==='payroll').slice().reverse().slice(0,8);}
export function statementText(scope:string,month:string,t:SmartTotals){return ['CIAGARS Printing Services — Compensation statement',scope,month,`Carryover: ${money(t.carry)}`,`Work earnings: ${money(t.work)}`,`Cash advances: ${money(t.advance)}`,`Recorded payroll: ${money(t.payroll)}`,`Signed closing balance: ${money(t.closing)}`,'Ledger statement, not proof of funds transfer.'].join('\n');}
