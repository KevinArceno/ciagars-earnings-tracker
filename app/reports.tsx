'use client';
import { useState } from 'react';
import { periodBounds, selectPeriod, summarize, monthlyStatement, type ReportEntry } from '@/lib/report';
const peso = (cents: number) => new Intl.NumberFormat('en-PH', {style:'currency',currency:'PHP'}).format(cents/100);
export default function Reports({entries, workerName, isViewer, scope, loading, today}: {entries: ReportEntry[]; workerName:(id:string)=>string; isViewer:boolean; scope:string; loading:boolean; today:string}) {
  const [preset,setPreset] = useState('month');
  const [customStart,setStart] = useState(''); const [customEnd,setEnd] = useState('');
  const [start,end] = preset === 'custom' ? [customStart,customEnd] : periodBounds(preset,today);
  const monthly = start && end && start.endsWith('-01') && end === periodBounds('month',start)[1] ? monthlyStatement(entries,start.slice(0,7)) : null;
  const invalid = !!start && !!end && start > end;
  const rows = invalid ? [] : selectPeriod(entries,start,end);
  const totals = summarize(rows);
  const workerRows = [...new Set(rows.map(e=>e.user_id))].map(id=>({id,...summarize(rows.filter(e=>e.user_id===id))}));
  const categories = new Map<string,number>();
  for (const row of rows) if(row.kind==='work') {const key=row.category || 'Uncategorized'; categories.set(key,(categories.get(key)??0)+row.amount_cents);}
  const ordered = [...categories].sort((a,b)=>b[1]-a[1]);
  const undated = entries.filter(e=>!e.entry_date).length;
  return <section id="reports" className="panel reportPanel" aria-label="Compensation reports">
    <div className="reportHeading"><div><div className="eyebrow">REPORTING CENTER / V6</div><h2>Compensation statement</h2><p>{scope} · {start || end ? `${start || 'Earliest dated'} to ${end || 'Latest dated'}` : 'All records, including historical entries'}</p></div><button className="secondary noPrint" disabled={loading || invalid || (!rows.length && !monthly)} onClick={()=>window.print()}>Print / Save PDF</button></div>
    <div className="reportFilters noPrint"><label>Report period<select value={preset} onChange={e=>{setPreset(e.target.value); if(e.target.value==='custom'){setStart(start);setEnd(end);}}}><option value="all">All time</option><option value="today">Today</option><option value="week">This week</option><option value="month">This month</option><option value="year">This year</option><option value="custom">Custom range</option></select></label><label>From<input type="date" value={start} onChange={e=>{setStart(e.target.value);setEnd(end);setPreset('custom');}}/></label><label>Through<input type="date" value={end} onChange={e=>{setEnd(e.target.value);setStart(start);setPreset('custom');}}/></label></div>
    {invalid ? <p role="alert">Start date must not be after end date.</p> : loading ? <p role="status">Loading ledger…</p> : <><div className="reportStats">{[['Work earnings',totals.work],['Cash advances',totals.advance],['Payroll payments',totals.payroll],['Net work less advances',totals.net],['Opening entries',totals.opening]].map(([label,value])=><div key={label}><span>{label}</span><strong>{peso(Number(value))}</strong></div>)}</div>{monthly && <><div className="reportStats">{[['Balance brought forward',monthly.carry],['Signed closing balance',monthly.closing]].map(([label,value])=><div key={label}><span>{label}</span><strong>{peso(Number(value))}</strong></div>)}</div><p>Carryover includes the undated historical baseline ({peso(monthly.undated)} net). {isViewer && `Total owed: ${peso(monthly.owed)} · Advance excess: ${peso(monthly.excess)}.`}</p>{isViewer && <div className="tablewrap"><table><thead><tr><th>Worker</th><th>Carryover</th><th>Closing balance</th></tr></thead><tbody>{monthly.byWorker.map(w=><tr key={w.id}><td>{workerName(w.id)}</td><td>{peso(w.carry)}</td><td>{peso(w.closing)}</td></tr>)}</tbody></table></div>}</>}<p>{rows.length} transactions. {start || end ? `${undated} undated historical records excluded from period activity. Period net is not the outstanding balance.` : `All-time net ledger balance: ${peso(totals.balance)}.`} This statement is not proof of payment.</p>
    {isViewer && <><h3>Worker compensation breakdown</h3><div className="tablewrap"><table><thead><tr><th>Worker</th><th>Earnings</th><th>Advances</th><th>Payroll paid</th><th>Opening</th><th>Period net</th></tr></thead><tbody>{workerRows.map(w=><tr key={w.id}><td>{workerName(w.id)}</td><td>{peso(w.work)}</td><td>{peso(w.advance)}</td><td>{peso(w.payroll)}</td><td>{peso(w.opening)}</td><td>{peso(w.net)}</td></tr>)}</tbody></table></div></>}
    <h3>Earnings by work category</h3>{ordered.length ? ordered.map(([name,value])=><div className="barRow" key={name}><div><span>{name}</span><strong>{peso(value)}</strong></div><div className="barTrack"><div className="barFill" style={{width:`${100*value/Math.max(1,totals.work)}%`}}/></div></div>) : <p>No work entries in this period.</p>}
    <p className="reportFoot">CIAGARS · Compensation ledger · Not business sales or profit.</p></>}
  </section>;
}
