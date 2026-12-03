export type ReportEntry = { user_id: string; kind: 'opening' | 'work' | 'advance'; amount_cents: number; entry_date: string | null; category: string | null };
export function summarize(rows: ReportEntry[]) {
  const totals = { opening: 0, work: 0, advance: 0, count: rows.length };
  for (const row of rows) totals[row.kind] += row.amount_cents;
  return { ...totals, net: totals.work - totals.advance, balance: totals.opening + totals.work - totals.advance };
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
