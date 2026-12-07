export type ReportEntry = { user_id: string; kind: 'opening' | 'work' | 'advance' | 'payroll'; amount_cents: number; entry_date: string | null; category: string | null };
export function summarize(rows: ReportEntry[]) {
  const totals = { opening: 0, work: 0, advance: 0, payroll: 0, count: rows.length };
  for (const row of rows) totals[row.kind] += row.amount_cents;
  return { ...totals, net: totals.work - totals.advance, balance: totals.opening + totals.work - totals.advance - totals.payroll };
}
export function selectPeriod<T extends ReportEntry>(rows: T[], start: string, end: string) {
  return rows.filter(row => (!start && !end) || (row.entry_date !== null && (!start || row.entry_date >= start) && (!end || row.entry_date <= end)));
}
export function periodBounds(preset: string, today: string): [string, string] {
  const [y,m,d] = today.split('-').map(Number);
  const date = new Date(Date.UTC(y,m-1,d));
  const iso = (value: Date) => value.toISOString().slice(0,10);
  if (preset === 'today') return [today,today];
  if (preset === 'week') { date.setUTCDate(d - (date.getUTCDay()+6)%7); const end = new Date(date); end.setUTCDate(end.getUTCDate()+6); return [iso(date),iso(end)]; }
  if (preset === 'month') return [`${today.slice(0,7)}-01`,iso(new Date(Date.UTC(y,m,0)))];
  if (preset === 'year') return [`${y}-01-01`,`${y}-12-31`];
  return ['',''];
}

// Accounting dates are independent of the device's timezone.
export function philippineDate(now = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {timeZone:'Asia/Manila',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now);
  const part = (type: string) => parts.find(p => p.type === type)!.value;
  return `${part('year')}-${part('month')}-${part('day')}`;
}
export function shiftMonth(month: string, offset: number): string {
  const [year,m] = month.split('-').map(Number);
  return new Date(Date.UTC(year,m-1+offset,1)).toISOString().slice(0,7);
}
export function monthLabel(month: string): string {
  return new Intl.DateTimeFormat('en-PH',{month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(`${month}-01T00:00:00Z`));
}
// Undated imported records are the historical baseline, not fabricated dates.
// Carryover is calculated, never inserted as another ledger entry.
export function monthlyStatement(rows: ReportEntry[], month: string) {
  const start = `${month}-01`, next = `${shiftMonth(month,1)}-01`;
  const workers = new Map<string,{carry: number; opening: number; work: number; advance: number; payroll: number; undated: number}>();
  for (const row of rows) {
    if (row.entry_date && row.entry_date >= next) continue;
    const w = workers.get(row.user_id) ?? {carry:0,opening:0,work:0,advance:0,payroll:0,undated:0};
    const signed = (row.kind === 'advance' || row.kind === 'payroll') ? -row.amount_cents : row.amount_cents;
    if (!row.entry_date || row.entry_date < start) { w.carry += signed; if (!row.entry_date) w.undated += signed; }
    else w[row.kind] += row.amount_cents;
    workers.set(row.user_id,w);
  }
  const byWorker = Array.from(workers, ([id,w]) => ({id,...w,net:w.work-w.advance,closing:w.carry+w.opening+w.work-w.advance-w.payroll}));
  return {...byWorker.reduce((a,w)=>({carry:a.carry+w.carry,opening:a.opening+w.opening,work:a.work+w.work,advance:a.advance+w.advance,payroll:a.payroll+w.payroll,net:a.net+w.net,closing:a.closing+w.closing,undated:a.undated+w.undated,owed:a.owed+Math.max(0,w.closing),excess:a.excess+Math.max(0,-w.closing)}),{carry:0,opening:0,work:0,advance:0,payroll:0,net:0,closing:0,undated:0,owed:0,excess:0}),byWorker};
}
