'use client';
import {useState,useEffect} from 'react';
import {supabase} from '@/lib/supabase';
type Audit = {audit_id:number;entry_id:number;user_id:string;operation:string;old_record:Record<string,unknown>;changed_at:string};
export default function AuditHistory({userId,viewer,workerFilter,workerName}:{userId:string;viewer:boolean;workerFilter:string;workerName:(id:string)=>string}) {
 const [rows,setRows]=useState<Audit[]>([]),[error,setError]=useState(''),[busy,setBusy]=useState(false),[page,setPage]=useState(0),[more,setMore]=useState(false),[reload,setReload]=useState(0);
 useEffect(()=>{let active=true;setRows([]);setError('');setBusy(true);setMore(false);
  async function load(){if(!supabase){if(active){setError('Database not configured.');setBusy(false);}return;}
   let q=supabase.from('ledger_entry_audit').select('audit_id,entry_id,user_id,operation,old_record,changed_at').order('audit_id',{ascending:false}).range(page*25,page*25+25);
   if(!viewer)q=q.eq('user_id',userId);else if(workerFilter!=='all')q=q.eq('user_id',workerFilter);
   const {data,error}=await q;if(!active)return;setBusy(false);if(error){setError('Audit history unavailable: '+error.message);return;}setMore((data?.length??0)>25);setRows((data??[]).slice(0,25) as Audit[]);
  } void load().catch(()=>{if(active){setBusy(false);setError('Could not load audit history. Retry online.');}});return()=>{active=false;};
 },[userId,viewer,workerFilter,page,reload]);
 return <section className="panel" id="audit"><div className="listHeader"><h2>Transaction audit history</h2><button className="secondary" disabled={busy} onClick={()=>setReload(n=>n+1)}>Refresh history</button></div><p>Previous values recorded by the database on edits and deletions. Older changes may not have been captured. Owner visibility requires the V5.2 audit migration.</p>{error&&<p role="alert">{error}</p>}{busy&&<p role="status">Loading audit history…</p>}{!busy&&!error&&!rows.length&&<p>No visible audit records. This does not prove the audit trigger is installed.</p>}{rows.map(row=><details key={row.audit_id} className="auditRecord"><summary>#{row.entry_id} · {row.operation} · {workerName(row.user_id)} · {new Date(row.changed_at).toLocaleString('en-PH',{timeZone:'Asia/Manila'})}</summary><dl>{Object.entries(row.old_record).map(([key,value])=><div key={key}><dt>{key}</dt><dd>{value==null?'—':String(value)}</dd></div>)}</dl></details>)}<div className="pagination"><span>Page {page+1}</span><button className="secondary" disabled={!page||busy} onClick={()=>setPage(p=>p-1)}>Previous</button><button className="secondary" disabled={!more||busy} onClick={()=>setPage(p=>p+1)}>Next</button></div></section>;
}
