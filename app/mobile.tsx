'use client';
import {useEffect,useState} from 'react';
type InstallEvent = Event & {prompt():Promise<void>;userChoice:Promise<{outcome:string}>};
export default function MobileTools(){
 const [install,setInstall]=useState<InstallEvent|null>(null);
 const [standalone,setStandalone]=useState(false);
 const [message,setMessage]=useState('');
 const [update,setUpdate]=useState<ServiceWorker|null>(null);
 useEffect(()=>{
  setStandalone(window.matchMedia('(display-mode: standalone)').matches || Boolean((navigator as Navigator & {standalone?:boolean}).standalone));
  const prompt=(e:Event)=>{e.preventDefault();setInstall(e as InstallEvent);};
  const installed=()=>{setStandalone(true);setInstall(null);};
  window.addEventListener('beforeinstallprompt',prompt);window.addEventListener('appinstalled',installed);
  let alive=true;let registration:ServiceWorkerRegistration|undefined;
  const inspect=()=>{if(alive&&navigator.serviceWorker.controller&&registration?.waiting)setUpdate(registration.waiting);};
  const found=()=>{registration?.installing?.addEventListener('statechange',inspect);};
  const check=()=>{if(document.visibilityState==='visible')void registration?.update().catch(()=>{});};
  if(process.env.NODE_ENV==='production' && 'serviceWorker' in navigator) void navigator.serviceWorker.register('/sw.js',{scope:'/',updateViaCache:'none'}).then(reg=>{if(!alive)return;registration=reg;inspect();reg.addEventListener('updatefound',found);found();document.addEventListener('visibilitychange',check);}).catch(()=>setMessage('Offline shell could not be registered.')); 
  return ()=>{alive=false;registration?.removeEventListener('updatefound',found);document.removeEventListener('visibilitychange',check);window.removeEventListener('beforeinstallprompt',prompt);window.removeEventListener('appinstalled',installed);};
 },[]);
 async function notifications(){
  if(!('Notification' in window)||!('serviceWorker' in navigator)){setMessage('Notifications are unavailable in this browser.');return;}
  try{const permission=await Notification.requestPermission();if(permission!=='granted'){setMessage('Notification permission was not granted.');return;}const reg=await navigator.serviceWorker.getRegistration();if(!reg?.active){setMessage('Install or open the production app online first.');return;}await reg.showNotification('CIAGARS notifications enabled',{body:'Sync status notifications can appear on this device.',icon:'/pwa-192.png'});setMessage('Notifications enabled.');}catch{setMessage('Notifications could not be enabled.');}
 }
 function applyUpdate(){if(!update||!window.confirm('Reload to update? Unsaved form text will be lost. Saved pending entries remain on this device.'))return; navigator.serviceWorker.addEventListener('controllerchange',()=>window.location.reload(),{once:true});update.postMessage('ACTIVATE_UPDATE');setMessage('Applying update…');}
 return <aside className="mobileTools noPrint" aria-label="Mobile app tools"><div><strong>CIAGARS mobile app</strong><p>{standalone?'Installed on this device.':'Install from your browser menu (iPhone: Share → Add to Home Screen).'}</p></div>{!standalone&&install&&<button onClick={async()=>{try{await install.prompt();await install.userChoice;}catch{setMessage('Use your browser menu to install.');}finally{setInstall(null);}}}>Install app</button>}<button className="secondary" onClick={()=>void notifications()}>Enable notifications</button>{update&&<button onClick={applyUpdate}>Apply app update</button>}{message&&<p role="status">{message}</p>}</aside>;
}
