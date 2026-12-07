// New entries use exact centavo arithmetic; legacy records are never rewritten.
export const MAX_CENTS = 2147483647;
export function decimalHundredths(value: string): number | null {
 const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(value.trim());
 if (!match) return null;
 const n = Number(match[1])*100 + Number((match[2] ?? '').padEnd(2,'0'));
 return Number.isSafeInteger(n) && n > 0 && n <= MAX_CENTS ? n : null;
}
export function workCents(quantity: string, rate: string): number | null {
 const q=decimalHundredths(quantity), r=decimalHundredths(rate);
 if(q===null || r===null || q > Math.floor((MAX_CENTS*100+49)/r)) return null;
 const amount=Math.floor((q*r+50)/100);
 return amount>0 && amount<=MAX_CENTS ? amount : null;
}
export function validDate(value: string): boolean {
 if(!/^\d{4}-\d{2}-\d{2}$/.test(value) || value<'1900-01-01') return false;
 const d=new Date(`${value}T00:00:00Z`);
 return Number.isFinite(d.getTime()) && d.toISOString().slice(0,10)===value;
}
type Row = {id?:number;user_id:string;kind:string;description:string;amount_cents:number;entry_date:string|null;category?:string|null;quantity?:number|null;rate_cents?:number|null;source_code?:string|null};
export function fingerprint(row:Row): string {
 return JSON.stringify([row.user_id,row.kind,row.description.trim().toLowerCase().replace(/\s+/g,' '),row.amount_cents,row.entry_date,row.category??null,row.quantity??null,row.rate_cents??null,row.source_code??null]);
}
export function duplicateGroups<T extends Row>(rows:T[]): T[][] {
 const groups=new Map<string,T[]>();
 for(const row of rows){const key=fingerprint(row); const group=groups.get(key)??[];group.push(row);groups.set(key,group);}
 return [...groups.values()].filter(g=>g.length>1);
}
export function reconciliation(rows:Row[]) {
 const issues: string[]=[]; let signed=0, undated=0;
 for(const row of rows){
  const id=row.id??'?';
  if(!Number.isSafeInteger(row.amount_cents)||row.amount_cents<=0||row.amount_cents>MAX_CENTS||!['opening','work','advance','payroll'].includes(row.kind)){issues.push(`#${id}: invalid amount or type`);continue;}
  signed+=((row.kind==='advance'||row.kind==='payroll')?-1:1)*row.amount_cents;
  if(!row.entry_date)undated++;else if(!validDate(row.entry_date))issues.push(`#${id}: invalid date`);
  if(row.kind==='work' && row.quantity!=null && row.rate_cents!=null && workCents(String(row.quantity),String(row.rate_cents/100))!==row.amount_cents)issues.push(`#${id}: stored amount differs from quantity × rate`);
 }
 return {signed,undated,issues,duplicates:duplicateGroups(rows)};
}

// Exact comparison for server acknowledgements (unlike duplicate matching).
export function sameSavedValues(a:Row,b:Row):boolean {
 return a.user_id===b.user_id && a.kind===b.kind && a.description===b.description && a.amount_cents===b.amount_cents && a.entry_date===b.entry_date && (a.category??null)===(b.category??null) && (a.quantity??null)===(b.quantity??null) && (a.rate_cents??null)===(b.rate_cents??null) && (a.source_code??null)===(b.source_code??null);
}
