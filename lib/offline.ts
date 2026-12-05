export type LedgerDraft = {user_id:string;kind:'opening'|'work'|'advance';description:string;category:string|null;quantity:number|null;rate_cents:number|null;amount_cents:number;entry_date:string|null;period_label:null;source_code:string|null};
export type Pending = {id:string;row:LedgerDraft;created:string};
const prefix = (user:string) => `ciagars-v5-pending:${user}:`;
export function enqueue(storage:Storage,row:LedgerDraft,id:string,created:string):Pending {
 const key=prefix(row.user_id)+id;
 const existing=storage.getItem(key);
 if(existing){const previous=JSON.parse(existing) as Pending;if(JSON.stringify(previous.row)!==JSON.stringify(row))throw new Error('Pending request ID already used for different data.');return previous;}
 const item={id,row,created};storage.setItem(prefix(row.user_id)+id,JSON.stringify(item));return item;
}
export function pending(storage:Storage,user:string):Pending[]{
 const result:Pending[]=[];
 for(let i=0;i<storage.length;i++){const key=storage.key(i);if(!key?.startsWith(prefix(user)))continue;const raw=storage.getItem(key);if(!raw)continue;const item=JSON.parse(raw) as Pending;if(item.row.user_id!==user||key!==prefix(user)+item.id)throw new Error('Invalid pending entry.');result.push(item);}
 return result.sort((a,b)=>a.created.localeCompare(b.created));
}
export function acknowledge(storage:Storage,user:string,id:string){storage.removeItem(prefix(user)+id);}
export async function drain(storage:Storage,user:string,send:(item:Pending)=>Promise<void>){let count=0;for(const item of pending(storage,user)){await send(item);acknowledge(storage,user,item.id);count++;}return count;}
