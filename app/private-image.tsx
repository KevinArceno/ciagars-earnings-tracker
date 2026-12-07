'use client';
import {useEffect,useRef,useState} from 'react';
import {supabase} from '@/lib/supabase';
import {validateImage} from '@/lib/private-image';
export async function uploadPrivate(bucket:string,folder:string,file:File){
 if(!supabase||!navigator.onLine)throw new Error('Connect online before uploading.');
 const ext=await validateImage(file),path=`${folder}/${crypto.randomUUID()}.${ext}`;
 const {error}=await supabase.storage.from(bucket).upload(path,file,{upsert:false,cacheControl:'0',contentType:file.type});if(error)throw error;return path;
}
export function LocalPreview({file}:{file:File|null}){const [url,setUrl]=useState('');useEffect(()=>{if(!file){setUrl('');return;}const u=URL.createObjectURL(file);setUrl(u);return()=>URL.revokeObjectURL(u)},[file]);return url?<img className="privateThumb" src={url} alt="Selected image preview"/>:null;}
export function PrivateViewer({bucket,path,label}:{bucket:string;path:string;label:string}){
 const dialog=useRef<HTMLDialogElement>(null),[url,setUrl]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
 useEffect(()=>()=>{if(url)URL.revokeObjectURL(url)},[url]);
 async function open(){if(!supabase)return;setBusy(true);setError('');try{const {data,error}=await supabase.storage.from(bucket).download(path);if(error)throw error;setUrl(URL.createObjectURL(data));dialog.current?.showModal();}catch{setError('Image unavailable. Refresh online and try again.');}finally{setBusy(false);}}
 return <><button type="button" className="secondary" disabled={busy} onClick={()=>void open()}>{busy?'Loading image…':label}</button>{error&&<span role="status">{error}</span>}<dialog ref={dialog} className="privateDialog" onClose={()=>setUrl('')}><div className="rowActions"><button type="button" onClick={()=>dialog.current?.close()}>Close image</button>{url&&<a href={url} download="ciagars-image">Save image</a>}</div>{url&&<img src={url} alt={label}/>}</dialog></>;
}
