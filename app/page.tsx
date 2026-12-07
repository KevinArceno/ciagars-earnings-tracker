'use client';

import { useEffect, useMemo, useState, useRef } from 'react';
import type { User } from '@supabase/supabase-js';
import { supabase, supabaseConfigError } from '@/lib/supabase';
import Reports from './reports';
import SmartDashboard from './smart-dashboard';
import type {VoiceDraft,SmartEntry} from '@/lib/smart';
import Payroll from './payroll';
import WorkerGcashProfile from './gcash-profile';
import AuditHistory from './audit';
import Reconciliation from './reconciliation';
import {decimalHundredths,workCents,validDate,fingerprint,sameSavedValues} from '@/lib/integrity';
import {version} from '../package.json';
import {philippineDate, monthlyStatement, shiftMonth, monthLabel} from '@/lib/report';
import {enqueue, pending, drain} from '@/lib/offline';
const syncEnabled = process.env.NEXT_PUBLIC_OFFLINE_SYNC === 'true';

type Kind = 'opening' | 'work' | 'advance';
type AppUser = { id: string; email: string; display_name: string | null; role: 'worker' | 'viewer' };
type OwnerRequest = { status: 'pending' | 'approved' | 'rejected' };

type Entry = {
  id: number;
  user_id: string;
  kind: Kind | 'payroll';
  description: string;
  category: string | null;
  quantity: number | null;
  rate_cents: number | null;
  amount_cents: number;
  entry_date: string | null;
  period_label: string | null;
  source_code: string | null;
  created_at: string;
};
const peso = (centavos: number) => new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP' }).format(centavos / 100);
const localDate = philippineDate;

// Use a stable production domain for Supabase email confirmation and recovery.
// In local development, leave NEXT_PUBLIC_APP_URL unset to use localhost.
function authRedirectUrl(): string {
  const configured = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (configured) {
    try {
      const parsed = new URL(configured);
      if (parsed.protocol === 'https:' || (parsed.protocol === 'http:' && parsed.hostname === 'localhost')) {
        return parsed.origin;
      }
    } catch {
      // An invalid setting falls back to the current origin.
    }
  }
  return window.location.origin;
}


export default function Home() {
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [authMode, setAuthMode] = useState<'login' | 'register' | 'reset'>('login');
  const [loginRole, setLoginRole] = useState<'worker' | 'viewer'>('worker');
  const [showPasswordPanel, setShowPasswordPanel] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [authNotice, setAuthNotice] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [profile, setProfile] = useState<AppUser | null>(null);
  const [workers, setWorkers] = useState<AppUser[]>([]);
  const [workerFilter, setWorkerFilter] = useState('all');
  const [profileError, setProfileError] = useState('');
  const [ownerRequestStatus, setOwnerRequestStatus] = useState<string | null>(null);
  const isViewer = profile?.role === 'viewer';
  const [kind, setKind] = useState<Kind>('work');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('Printing');
  const [quantity, setQuantity] = useState('1');
  const [rate, setRate] = useState('10');
  const [amount, setAmount] = useState('');
  const [source, setSource] = useState('');
  const [entryDate, setEntryDate] = useState(localDate);
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [month, setMonth] = useState(''); // independent transaction history filter
  const [today, setToday] = useState(localDate);
  const [overviewChoice, setOverviewChoice] = useState(''); // empty follows current Philippine month
  const currentMonth = today.slice(0,7);
  const overviewMonth = overviewChoice || currentMonth;
  useEffect(() => {
    const tick = () => setToday(localDate());
    tick(); const timer = window.setInterval(tick, 1000);
    window.addEventListener('focus',tick); document.addEventListener('visibilitychange',tick);
    return () => {window.clearInterval(timer);window.removeEventListener('focus',tick);document.removeEventListener('visibilitychange',tick);};
  },[]);

  const [page, setPage] = useState(1);
  const [dark, setDark] = useState(false);
  const [loadingEntries, setLoadingEntries] = useState(false);
  const [privacy,setPrivacy]=useState(false);
  const [live,setLive]=useState('Auto-refresh every 30 seconds');
  const [smartFind,setSmartFind]=useState<number|null>(null);
  const backgroundLock=useRef(false);
  const liveBusy=useRef(false);
  useEffect(()=>{setPrivacy(false);setSmartFind(null)},[user?.id]);
  const [ledgerLoaded,setLedgerLoaded]=useState(false);
  const [ledgerStale,setLedgerStale]=useState(true);
  liveBusy.current=loadingEntries||!ledgerLoaded;
  const mutationLock=useRef(false);
  const refreshSequence=useRef(0);
  const [editingId, setEditingId] = useState<number | null>(null);
  const previousToday = useRef(today);
  useEffect(() => { const prior = previousToday.current; if (editingId === null && prior !== today) setEntryDate(old => old === prior ? today : old); previousToday.current = today; }, [today, editingId]);

  const [online,setOnline] = useState(true);
  const [queued,setQueued] = useState(0);
  const [syncing,setSyncing] = useState(false);
  const syncLock = useRef(false);
  const activeUser = useRef<string|null>(null);
  activeUser.current = user?.id ?? null;
  function updateQueue() {
    try { setQueued(user ? pending(localStorage,user.id).length : 0); }
    catch { setNotice('Pending storage could not be read. Do not clear browser data.'); }
  }
  async function syncPending() {
    if (!syncEnabled || !supabase || !user || profile?.role !== 'worker' || !navigator.onLine || syncLock.current) return;
    const client=supabase, uid=user.id;
    syncLock.current=true; setSyncing(true);
    try {
      const {data,error}=await client.auth.getUser();
      if(error || data.user?.id!==uid || activeUser.current!==uid) throw new Error('Sign in again before syncing.');
      const count=await drain(localStorage,uid,async item=>{
        if(activeUser.current!==uid) throw new Error('Account changed; sync paused.');
        const {error}=await client.rpc('sync_ledger_entry',{p_request_id:item.id,p_row:item.row});
        if(error) throw new Error(error.message);
      });
      if(activeUser.current===uid && count){setNotice(`${count} pending entr${count===1?'y':'ies'} synced.`);await refresh();
        if('Notification' in window && Notification.permission==='granted' && 'serviceWorker' in navigator){
          try {const reg=await navigator.serviceWorker.getRegistration();await reg?.showNotification('CIAGARS sync complete',{body:'Pending entries were synchronized.',icon:'/pwa-192.png'});} catch {/* notifications are optional */}
        }
      }
    } catch(error){if(activeUser.current===uid){setNotice(`Sync paused: ${error instanceof Error?error.message:'Try again online.'} Pending entries remain on this device.`);await refresh();}}
    finally {syncLock.current=false;setSyncing(false);if(activeUser.current===uid)updateQueue();}
  }
  useEffect(()=>{
    const changed=()=>{setOnline(navigator.onLine);if(!navigator.onLine)setLedgerStale(true);updateQueue();};
    changed(); window.addEventListener('online',changed);window.addEventListener('offline',changed);window.addEventListener('storage',changed);
    return ()=>{window.removeEventListener('online',changed);window.removeEventListener('offline',changed);window.removeEventListener('storage',changed);};
  },[user?.id]);
  useEffect(()=>{if(online&&queued>0&&profile?.role==='worker')void syncPending();},[online,user?.id,profile?.role]);
  useEffect(()=>{if(online&&user&&profile)void refresh();},[online]);
  useEffect(() => { setDark(localStorage.getItem('ciagars-theme') === 'dark'); }, []);
  useEffect(() => { document.documentElement.dataset.theme = dark ? 'dark' : 'light'; }, [dark]);
  useEffect(() => { setPage(1); }, [filter, search, month, workerFilter]);
  async function refresh(background=false) {
    if (!supabase || !user || !profile) return;
    const request=++refreshSequence.current;
    if(!background)setLoadingEntries(true);
    try {
      const all: Entry[] = [];
      for (let offset = 0; ; offset += 500) {
        const query = supabase.from('ledger_entries').select('*').order('id', { ascending: true }).range(offset, offset + 499);
        const { data, error } = await (profile.role === 'viewer' ? query : query.eq('user_id', user.id));
        if (error) throw error;
        all.push(...(data ?? []) as Entry[]);
        if (!data || data.length < 500) break;
      }
      if(activeUser.current === user.id && request===refreshSequence.current) {setEntries(all);setLedgerLoaded(true);setLedgerStale(false);}
    } catch (error) { if(activeUser.current===user.id && request===refreshSequence.current){setLedgerStale(true);setNotice(error instanceof Error ? error.message : 'Could not load ledger. Please refresh.');} }
    finally { if(request===refreshSequence.current)setLoadingEntries(false); }
  }
  useEffect(() => {
    if (!supabase) { setReady(true); return; }
    const client = supabase;
    let active = true;
    void client.auth.getUser().then(({ data, error }) => { if (!active) return; setUser(data.user); if (error && error.name !== 'AuthSessionMissingError') setNotice('Session check failed: ' + error.message); }).catch(() => { if (active) setNotice('Could not connect to Supabase. Check your connection and project configuration.'); }).finally(() => { if (active) setReady(true); });
    const { data: listener } = client.auth.onAuthStateChange((event, session) => {
      setUser(session?.user ?? null);
      if (event === 'PASSWORD_RECOVERY') {
        setShowPasswordPanel(true);
        setAuthNotice('Recovery link verified. Set your new password below.');
      }
    });
    return () => { active = false; listener.subscription.unsubscribe(); };
  }, []);
  useEffect(() => {
    let cancelled = false;
    refreshSequence.current++;setLoadingEntries(false);setLedgerLoaded(false);setLedgerStale(true);setProfile(null); setWorkers([]); setEntries([]); setWorkerFilter('all'); setProfileError(''); setOwnerRequestStatus(null);
    if (!supabase || !user) return;
    const client = supabase;
    async function loadProfile() {
      const { data, error } = await client.from('app_users').select('id,email,display_name,role').eq('id', user!.id).single();
      if (cancelled) return;
      if (error || !data) { setProfileError(error?.message ?? 'Your role is not configured. Run the Lesson 5 SQL migration.'); return; }
      const me = data as AppUser;
      setProfile(me);
      if (me.role === 'worker') {
        const req = await client.from('owner_access_requests').select('status').eq('user_id', user!.id).maybeSingle();
        if (!cancelled && !req.error) setOwnerRequestStatus((req.data as OwnerRequest | null)?.status ?? null);
      }
      if (me.role === 'viewer') {
        const directory = await client.from('app_users').select('id,email,display_name,role').eq('role', 'worker').order('email');
        if (cancelled) return;
        if (directory.error) setProfileError(directory.error.message);
        else setWorkers((directory.data ?? []) as AppUser[]);
      }
    }
    void loadProfile().catch(() => { if (!cancelled) setProfileError('Could not load your account role. Check connectivity and sign in again.'); });
    return () => { cancelled = true; };
  }, [user?.id]);
  useEffect(() => { if (user && profile) void refresh(); }, [user?.id, profile?.role]);

  useEffect(()=>{
    if(!supabase||!user||!profile||!online)return;
    const client=supabase;let active=true;let debounce:ReturnType<typeof setTimeout>|undefined;
    const reload=()=>{if(!active||document.visibilityState!=='visible'||backgroundLock.current||mutationLock.current||liveBusy.current||!navigator.onLine)return;backgroundLock.current=true;void refresh(true).finally(()=>{backgroundLock.current=false;});};
    const signal=()=>{if(debounce)clearTimeout(debounce);debounce=setTimeout(reload,700);};
    const filter=profile.role==='worker'?{filter:`user_id=eq.${user.id}`} : {};
    const channel=client.channel(`ciagars-ledger-${user.id}`).on('postgres_changes',{event:'INSERT',schema:'public',table:'ledger_entries',...filter},signal).on('postgres_changes',{event:'UPDATE',schema:'public',table:'ledger_entries',...filter},signal).subscribe(status=>{if(active)setLive(status==='SUBSCRIBED'?'Live channel connected · 30s safety refresh':'Auto-refresh every 30 seconds');});
    const timer=setInterval(reload,30000);window.addEventListener('focus',reload);document.addEventListener('visibilitychange',reload);
    return()=>{active=false;clearInterval(timer);if(debounce)clearTimeout(debounce);window.removeEventListener('focus',reload);document.removeEventListener('visibilitychange',reload);void client.removeChannel(channel);};
  },[user?.id,profile?.role,online]);

  const scopedEntries = useMemo(() => isViewer && workerFilter !== 'all'
    ? entries.filter(e => e.user_id === workerFilter) : entries,
    [entries, isViewer, workerFilter]);
  const workerName = (id: string) => {
    if (id === user?.id) return profile?.display_name || profile?.email || 'My account';
    const found = workers.find(w => w.id === id);
    return found?.display_name || found?.email || 'Worker account';
  };
  // The monthly selector has two types of buckets:
  // dated:YYYY-MM for records with a real date, and legacy:Month for imported
  // records where the year was never supplied. Never guess historical dates.
  const monthChoices = useMemo(() => {
    const choices = new Map<string, string>();
    for (const e of scopedEntries) {
      if (e.entry_date) {
        const yyyyMm = e.entry_date.slice(0, 7);
        const date = new Date(`${yyyyMm}-01T12:00:00`);
        if (!Number.isNaN(date.getTime())) {
          choices.set(`dated:${yyyyMm}`, date.toLocaleDateString('en-PH', { month: 'long', year: 'numeric' }));
        }
      } else if (e.period_label) {
        const label = e.period_label;
        choices.set(`legacy:${label}`, `Historical: ${label}`);
      }
    }
    return Array.from(choices, ([value, label]) => ({ value, label }))
      .sort((a, b) => b.value.localeCompare(a.value));
  }, [scopedEntries]);
  const inSelectedMonth = (e: Entry) => {
    if (!month) return true;
    if (month.startsWith('dated:')) return e.entry_date?.startsWith(month.slice(6)) ?? false;
    if (month.startsWith('legacy:')) return !e.entry_date && e.period_label === month.slice(7);
    return false;
  };
  const monthlyTotals = useMemo(() => monthlyStatement(scopedEntries,overviewMonth),[scopedEntries,overviewMonth]);
  const monthlyHistory = useMemo(() => Array.from({length:12},(_,i)=>{
    const key = shiftMonth(overviewMonth,-i); return {key,...monthlyStatement(scopedEntries,key)};
  }),[scopedEntries,overviewMonth]);
  const selectedMonthLabel = monthChoices.find(option => option.value === month)?.label ?? 'All periods';
  const workValue = workCents(quantity,rate) ?? NaN;
  const visible = scopedEntries.filter(e =>
    (smartFind===null || e.id===smartFind) &&
    (filter === 'all' || e.kind === filter) &&
    (!search || `${e.description} ${e.category ?? ''} ${e.source_code ?? ''} ${e.period_label ?? ''}`.toLowerCase().includes(search.toLowerCase())) &&
    inSelectedMonth(e)
  ).slice().reverse();
  const pageCount = Math.max(1, Math.ceil(visible.length / 15));
  const currentPage = Math.min(page, pageCount);
  const pageEntries = visible.slice((currentPage - 1) * 15, currentPage * 15);
  const runningBalance = new Map<number, number>();
  const runningByUser = new Map<string, number>();
  for (const item of entries) {
    const next = (runningByUser.get(item.user_id) ?? 0) + ((item.kind === 'advance' || item.kind === 'payroll') ? -1 : 1) * item.amount_cents;
    runningByUser.set(item.user_id, next);
    runningBalance.set(item.id, next);
  }
  // The imported historical rows have no exact dates; their ledger order stays by ID.
  // Historical periods remain distinct from actual dated months in filters.
  

  function prepareVoice(d:VoiceDraft){
    if(profile?.role!=='worker'||busy||mutationLock.current||privacy)return false;
    if((editingId!==null||description.trim())&&!window.confirm('Replace the unsaved entry draft?'))return false;
    resetForm();setKind(d.kind);setDescription(d.description);
    if(d.kind==='work'){setQuantity(d.quantity);setRate(d.rate);}else setAmount(d.amount);
    document.getElementById('entry-form')?.scrollIntoView({block:'start'});return true;
  }
  function findSmart(row:SmartEntry){setSmartFind(row.id);setFilter('all');setMonth('');setSearch('');setPage(1);document.getElementById('history')?.scrollIntoView({block:'start'});}
  async function handleAuth(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase || busy) return;
    setBusy(true);
    setNotice('');
    const cleanEmail = email.trim().toLowerCase();
    try {
      if (authMode === 'login') {
        const { data: login, error } = await supabase.auth.signInWithPassword({ email: cleanEmail, password });
        if (error) { setNotice(error.message); return; }
        const signedInId = login.user?.id;
        if (!signedInId) { setNotice('Could not verify the signed-in account.'); await supabase.auth.signOut(); return; }
        const { data: account, error: profileLookupError } = await supabase
          .from('app_users').select('role').eq('id', signedInId).single();
        if (profileLookupError || !account) {
          await supabase.auth.signOut();
          setNotice('Your account role could not be verified. Ask the administrator to check app_users.' + (profileLookupError?.code ? ' Database error: ' + profileLookupError.code : ''));
          return;
        }
        if (account.role !== loginRole) {
          let message = 'This account is assigned Owner/Viewer. Please choose Owner Login.';
          if (loginRole === 'viewer') {
            const { data: request } = await supabase.from('owner_access_requests').select('status').eq('user_id', signedInId).maybeSingle();
            message = request?.status === 'pending'
              ? 'Your Owner account request is pending administrator approval. You cannot access the Owner dashboard yet.'
              : request?.status === 'rejected'
              ? 'Your Owner request was not approved. Contact the administrator.'
              : 'This account has not been approved as Owner/Viewer. Contact the administrator.';
          }
          await supabase.auth.signOut();
          setNotice(message);
          return;
        }
        setNotice('Signed in successfully.');
      } else if (authMode === 'register') {
        if (password.length < 12) { setNotice('Use a password with at least 12 characters.'); return; }
        if (password !== confirmPassword) { setNotice('Passwords do not match.'); return; }
        const registeringOwner = loginRole === 'viewer';
        const { data, error } = await supabase.auth.signUp({
          email: cleanEmail, password,
          options: { emailRedirectTo: authRedirectUrl(), data: { requested_role: registeringOwner ? 'viewer' : 'worker' } }
        });
        if (error) { setNotice(error.message); return; }
        if (registeringOwner) {
          // An owner registration is an approval request only. Never give access here.
          if (data.session) await supabase.auth.signOut();
          setNotice('Owner access requested. Confirm your email if prompted. An administrator must approve this account before Owner Login will work.');
        } else if (!data.session) {
          setNotice('Worker signup submitted. Confirm your email if prompted, then sign in with your password.');
        } else setNotice('Worker account created. You are signed in.');
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
          redirectTo: authRedirectUrl()
        });
        setNotice(error ? error.message : 'If this email belongs to an account, a recovery link will be sent. Email limits still apply to recovery messages.');
      }
    } catch { setNotice('Sign-in or account request could not finish. Check your internet connection and Supabase configuration, then retry.'); } finally { setBusy(false); }
  }

  async function saveNewPassword(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase || busy) return;
    if (newPassword.length < 12) { setAuthNotice('Choose at least 12 characters for your password.'); return; }
    if (newPassword !== confirmNewPassword) { setAuthNotice('Passwords do not match.'); return; }
    setBusy(true); setAuthNotice('');
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    setBusy(false);
    if (error) setAuthNotice(error.message);
    else {
      setNewPassword(''); setConfirmNewPassword(''); setShowPasswordPanel(false);
      setAuthNotice('Password saved. Future sign-ins can use your email and password.');
    }
  }

  async function requestOwnerAccess() {
    if (!supabase || !user || profile?.role !== 'worker' || busy) return;
    setBusy(true);
    const { error } = await supabase.from('owner_access_requests').insert({ user_id: user.id });
    setBusy(false);
    if (error) setNotice(error.message);
    else { setOwnerRequestStatus('pending'); setNotice('Owner access requested. An administrator must approve it. Your current Worker permissions remain unchanged.'); }
  }

  function changeAuthMode(next: 'login' | 'register' | 'reset') {
    setAuthMode(next); setNotice(''); setPassword(''); setConfirmPassword('');
  }
  function startEditing(entry: Entry) {
    if (entry.kind === 'payroll') return;
    setEditingId(entry.id);
    setKind(entry.kind);
    setDescription(entry.description);
    setCategory(entry.category ?? 'Printing');
    setQuantity(String(entry.quantity ?? 1));
    setRate(String((entry.rate_cents ?? 1000) / 100));
    setAmount(String(entry.amount_cents / 100));
    setSource(entry.source_code ?? '');
    setEntryDate(entry.entry_date ?? ''); // Do not manufacture dates for legacy rows.
    document.getElementById('entry-form')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    setNotice(`Editing transaction #${entry.id}. Its history will be preserved.`);
  }
  function resetForm() {
    setEditingId(null);
    setKind('work'); setDescription(''); setCategory('Printing');
    setQuantity('1'); setRate('10'); setAmount(''); setSource('');
    setEntryDate(localDate());
  }
  async function addEntry(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase || !user || profile?.role !== 'worker' || busy || mutationLock.current) return;
    const cents = kind === 'work' ? workCents(quantity,rate) : decimalHundredths(amount);
    if (!description.trim() || cents===null) return setNotice('Enter a description and a positive amount with at most two decimal places, within database limits.');
    if ((!entryDate && (editingId===null || entries.find(e=>e.id===editingId)?.entry_date)) || (entryDate && (!validDate(entryDate) || entryDate>today))) return setNotice('Use a valid date no later than today (Philippine time). Only existing undated historical records may remain undated.');
    const row = {
      user_id: user.id, kind, description: description.trim(),
      category: kind === 'work' ? category : null,
      quantity: kind === 'work' ? Number(quantity) : null,
      rate_cents: kind === 'work' ? decimalHundredths(rate) : null,
      amount_cents: cents,
      entry_date: entryDate || null, period_label: null,
      source_code: kind === 'advance' ? (source.trim() || null) : null
    };
    let queuedRows: ReturnType<typeof pending> = [];
    if(syncEnabled){try{queuedRows=pending(localStorage,user.id);}catch{setNotice('Pending queue unreadable. Do not clear storage.');return;}}
    if(entries.some(e=>e.id!==editingId && fingerprint(e)===fingerprint(row)) || queuedRows.some(e=>fingerprint(e.row)===fingerprint(row))){if(!window.confirm('A matching transaction already exists or is pending. Save a separate legitimate entry anyway?'))return;}
    mutationLock.current=true;setBusy(true);setNotice('');
    try {
    if (editingId === null && syncEnabled) {
      try {
        enqueue(localStorage,row,crypto.randomUUID(),new Date().toISOString());
        updateQueue(); resetForm(); setNotice('Entry saved on this device, pending server confirmation.');
        if(navigator.onLine) await syncPending();
      } catch {setNotice('Could not save the pending entry. Your form has been retained.');}
      finally {setBusy(false);}
      return;
    }
    if (!navigator.onLine) {setNotice('Reconnect before saving this entry or edit.');setBusy(false);return;}
    // Keep the period label untouched during legacy-row corrections.
    const { user_id: _owner, period_label: _period, ...updateValues } = row;
    const query = editingId === null
      ? supabase.from('ledger_entries').insert(row)
      : supabase.from('ledger_entries').update(updateValues).eq('id', editingId).eq('user_id', user.id).select('id,kind,description,category,quantity,rate_cents,amount_cents,entry_date,source_code,user_id');
    const { data, error } = await query;
    if (error) setNotice(error.message);
    else if (editingId !== null && (!data || data.length === 0)) setNotice('No row updated. Check your UPDATE policy in Supabase.');
    else if(editingId!==null && data && !sameSavedValues(data[0] as unknown as typeof row,row)){setNotice('The server returned different values. Edit not confirmed. Check the audit trigger and refresh.');await refresh();}
    else { const action = editingId === null ? 'saved' : 'updated'; resetForm(); setNotice(`Entry ${action}.`); await refresh(); }
    } catch {setNotice('Save could not be confirmed. Refresh and check the ledger before retrying.');}
    finally {mutationLock.current=false;setBusy(false);}
  }
  async function removeEntry(id: number) {
    if (!navigator.onLine) {setNotice('Reconnect before deleting an entry.');return;}
    if (entries.find(e=>e.id===id)?.kind==='payroll') return;
    if (!supabase || !user || busy || mutationLock.current || profile?.role !== 'worker' || !window.confirm('Delete this entry? This changes your totals. A correction snapshot is retained only if the audit trigger is installed.')) return;
    mutationLock.current=true;setBusy(true);
    try {const { data, error } = await supabase.from('ledger_entries').delete().eq('id', id).eq('user_id', user!.id).select('id');
    setNotice(error ? error.message : data?.length ? 'Entry deleted.' : 'No entry deleted. Check permissions.');
    await refresh();}catch{setNotice('Deletion could not be confirmed. Refresh before retrying.');}finally{mutationLock.current=false;setBusy(false);}
  }
  function exportCsv(filtered = false) {
    const rows = [['ID','Worker','Date','Period','Type','Description','Category','Quantity','Rate PHP','Amount PHP','Source','Worker Balance After PHP'], ...(filtered ? visible : scopedEntries).map(e => [
      String(e.id), workerName(e.user_id), e.entry_date ?? '', e.period_label ?? '', e.kind, e.description, e.category ?? '',
      e.quantity == null ? '' : String(e.quantity), e.rate_cents == null ? '' : String(e.rate_cents/100),
      String(e.amount_cents/100), e.source_code ?? '', String((runningBalance.get(e.id) ?? 0)/100)
    ])];
    const csv = rows.map(row => row.map(cell => `"${(/^[\s]*[=+@-]/.test(String(cell)) && !/^-?\d+(\.\d+)?$/.test(String(cell)) ? "'" + cell : String(cell)).replaceAll('"', '""')}"`).join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8;' }));
    const a = document.createElement('a'); a.href = url; a.download = `ciagars-${localDate()}${filtered ? '-filtered' : ''}.csv`; a.click(); URL.revokeObjectURL(url);
  }

  if (!supabase) return <main className="wrap"><div className="panel"><h1>Set up Supabase first</h1><p role="alert">{supabaseConfigError}</p><p>Copy <code>.env.example</code> to <code>.env.local</code> and enter your project URL and publishable key. Restart the development server.</p></div></main>;
  if (!ready) return <main className="wrap"><p>Loading session…</p><p>Still loading? Check your internet connection, then <button className="secondary" onClick={() => window.location.reload()}>Retry</button>.</p></main>;
  if (!user) return <main className="wrap narrow"><div className="panel">
    <div className="eyebrow">PERSONAL LEDGER</div><h1>CIAGARS Sublimation Earnings Tracker</h1><span className="versionTag">V{version}</span>
    <p>Choose your account type to sign in securely with your email and password.</p>
    <div className="authTabs" role="group" aria-label="Choose account type">
      <button type="button" aria-pressed={loginRole === 'worker'} className={loginRole === 'worker' ? 'activeTab' : 'secondary'} onClick={() => { setLoginRole('worker'); changeAuthMode('login'); }}>Worker Login</button>
      <button type="button" aria-pressed={loginRole === 'viewer'} className={loginRole === 'viewer' ? 'activeTab' : 'secondary'} onClick={() => { setLoginRole('viewer'); changeAuthMode('login'); }}>Owner Login</button>
    </div>
    <p className="roleDescription">{loginRole === 'viewer'
      ? 'Owner / Viewer — review worker ledgers; payroll recording requires an explicit administrator grant.'
      : 'Worker — manage only your own work earnings and cash advances.'}</p>
    {authMode === 'register' && <h2>{loginRole === 'viewer' ? 'Request Owner account' : 'Create Worker account'}</h2>}
    {authMode === 'reset' && <h2>Reset password</h2>}
    <form onSubmit={handleAuth}>
      <label>Email address<input type="email" autoComplete="email" required placeholder="you@example.com" value={email} onChange={e => setEmail(e.target.value)} /></label>
      {authMode !== 'reset' && <label>Password<input type="password" autoComplete={authMode === 'login' ? 'current-password' : 'new-password'} required minLength={authMode === 'register' ? 12 : undefined} value={password} onChange={e => setPassword(e.target.value)} /></label>}
      {authMode === 'register' && <label>Confirm password<input type="password" autoComplete="new-password" required minLength={12} value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} /></label>}
      <button disabled={busy} type="submit">{busy ? 'Please wait…' : authMode === 'login' ? (loginRole === 'viewer' ? 'Sign in as Owner' : 'Sign in as Worker') : authMode === 'register' ? (loginRole === 'viewer' ? 'Create account & request approval' : 'Create Worker account') : 'Send recovery email'}</button>
    </form>
    <div className="authLinks">
      {authMode !== 'login' && <button className="linkButton" type="button" onClick={() => changeAuthMode('login')}>Back to sign in</button>}
      {authMode === 'login' && <button className="linkButton" type="button" onClick={() => changeAuthMode('register')}>{loginRole === 'viewer' ? 'Create Owner account / Request access' : 'Create new Worker account'}</button>}
      {authMode !== 'reset' && <button className="linkButton" type="button" onClick={() => changeAuthMode('reset')}>Forgot password / first-time password setup?</button>}
    </div>
    {authMode === 'register' && <p className="helpText">{loginRole === 'viewer' ? 'Owner requests are pending until a Supabase administrator approves them. Registration never grants Owner privileges automatically. If your email is already registered, sign in to that existing account instead.' : 'New accounts start as Workers. Confirmation may require an email.'}</p>}
    {authMode === 'reset' && <p className="helpText">For existing magic-link accounts without a password, use a recovery link once. Recovery email is still subject to Supabase sending limits.</p>}
    {notice && <p className="notice" role="status">{notice}</p>}
  </div></main>;
  if (!profile) return <main className="wrap"><div className="panel"><h1>Loading account role</h1><p>{profileError || 'Checking your account permissions…'}</p>{profileError && <button className="secondary" onClick={() => {if(queued && !window.confirm("Pending entries remain on this device until you sign in again. Sign out?"))return; void supabase?.auth.signOut();}}>Sign out</button>}</div></main>;
  return <main className={`wrap ${privacy?'smartPrivacy':''}`}>
    <header><div><div className="eyebrow">{isViewer ? 'SHOP OWNER • PAYROLL & REPORTS' : 'WORKER • PERSONAL LEDGER'}</div><h1>{isViewer?"CIAGARS · Owner dashboard":"CIAGARS · My earnings"}</h1><span className="versionTag">V{version}</span><p>Logged in as {user.email} · {isViewer ? 'Owner / Viewer' : 'Worker'}</p></div><div className="headerActions"><button className="secondary" onClick={() => { localStorage.setItem('ciagars-theme', dark ? 'light' : 'dark'); setDark(!dark); }} aria-label="Toggle color theme">{dark ? 'Light mode' : 'Dark mode'}</button><button className="secondary" onClick={() => {if(queued && !window.confirm("Pending entries remain on this device until you sign in again. Sign out?"))return; void supabase?.auth.signOut();}}>Sign out</button></div></header><nav className="quickNav" aria-label="Dashboard navigation"><a href="#smart">Smart home</a><a href="#overview">Overview</a>{!isViewer && <a href="#entry-form">Add entry</a>}<a href="#reports">Reports</a><a href="#payroll">Payroll</a><a href="#history">Transactions</a><a href="#audit">Audit</a><a href="#reconciliation">Checks</a><a href="#settings">Settings</a><button className="secondary" disabled={loadingEntries} onClick={() => void refresh()}>{loadingEntries ? 'Refreshing…' : 'Refresh'}</button></nav>
    <SmartDashboard key={`smart:${user.id}`} userId={user.id} viewer={isViewer} scope={isViewer&&workerFilter==='all'?'All workers':workerName(isViewer?workerFilter:user.id)} rows={scopedEntries} totals={monthlyTotals} months={monthlyHistory} month={overviewMonth} ready={ledgerLoaded&&!ledgerStale&&!loadingEntries&&online} online={online} name={workerName} privacy={privacy} setPrivacy={setPrivacy} onDraft={prepareVoice} onFind={findSmart} live={live}/>
    <section className="syncStatus noPrint" aria-label="Connection and synchronization" role="status"><strong>{online?'Network available':'Offline — displayed totals may be stale'}</strong>{!isViewer && syncEnabled && <><span>{queued} pending · excluded from confirmed totals</span><button className="secondary" disabled={!online||syncing||!queued} onClick={()=>void syncPending()}>{syncing?'Syncing…':'Sync now'}</button><small>Pending entries are stored on this device. Use only on a trusted device; do not clear browser data until synced.</small></>}{!syncEnabled && <span>Offline entry sync is not configured.</span>}{notice&&<span>{notice}</span>}</section>
    {isViewer && <section className="panel ownerFilter"><div><h2>Worker overview</h2><p>View all workers or choose one worker.</p></div><label>Worker<select value={workerFilter} onChange={e => { setWorkerFilter(e.target.value); setMonth('');setSmartFind(null); }}><option value="all">All workers (combined)</option>{workers.map(w => <option key={w.id} value={w.id}>{w.display_name || w.email}</option>)}</select></label></section>}
    {profileError && <p className="notice">{profileError}</p>}
    <section id="overview" className="panel monthOverview"><div className="dashboardHero"><div><div className="eyebrow">{isViewer?"WORKFORCE OVERVIEW":"MY PAYROLL"}</div><h2>{isViewer?"Your workforce at a glance":"Your earnings at a glance"}</h2><p>{isViewer?"Review balances and record completed payments.":"Track your earnings, advances and received payments."}</p></div><div className="dashboardActions noPrint"><a href="#payroll">{isViewer?"Payroll center":"My payments"}</a><a href={isViewer?"#reports":"#entry-form"}>{isViewer?"Reports":"Add work"}</a><a href={isViewer?"#history":"#gcash-account"}>{isViewer?"Transactions":"My GCash"}</a></div></div>
      {(!ledgerLoaded || ledgerStale || !online) && <p role="status" className="notice">{!ledgerLoaded?'Ledger not loaded. Figures below are not confirmed.':'Showing last loaded ledger. Refresh online before relying on totals.'}</p>}
      <div className="monthHeading"><div><div className="eyebrow">MONTHLY ACCOUNTING · PHILIPPINE TIME</div><h2>{monthLabel(overviewMonth)}</h2></div><div className="monthControls noPrint"><label>Accounting month<input type="month" min="1900-01" max="9999-11" value={overviewMonth} onChange={e=>{if(/^\d{4}-(0[1-9]|1[0-2])$/.test(e.target.value) && e.target.value >= '1900-01' && e.target.value <= '9999-11')setOverviewChoice(e.target.value);}}/></label><button className="secondary" onClick={()=>setOverviewChoice('')}>Current month</button></div></div>
      {loadingEntries && <p role="status">Refreshing confirmed ledger…</p>}
      <div className="stats" aria-label="Monthly earnings summary">
        <div className="stat"><span>Balance brought forward</span><strong>{peso(monthlyTotals.carry)}</strong></div>
        <div className="stat"><span>New opening entries</span><strong>{peso(monthlyTotals.opening)}</strong></div>
        <div className="stat"><span>Monthly work earnings</span><strong>{peso(monthlyTotals.work)}</strong></div>
        <div className="stat"><span>Monthly cash advances</span><strong>{peso(monthlyTotals.advance)}</strong></div>
        <div className="stat"><span>Monthly earnings less advances</span><strong>{peso(monthlyTotals.net)}</strong></div>
        <div className="stat"><span>Payroll paid this month</span><strong>{peso(monthlyTotals.payroll)}</strong></div><div className="stat primary"><span>{isViewer?'Total owed to workers':monthlyTotals.closing>=0?'Outstanding balance':'Advance excess'}</span><strong>{peso(isViewer?monthlyTotals.owed:Math.abs(monthlyTotals.closing))}</strong>{isViewer && <small>Advance excess: {peso(monthlyTotals.excess)} · Signed closing: {peso(monthlyTotals.closing)}</small>}</div>
      </div>
      <p>Previous balances carry forward automatically. New monthly activity starts at zero. No duplicate opening transaction is created. Undated legacy entries are treated as a historical baseline ({peso(monthlyTotals.undated)} net); pending offline entries are excluded.</p>
      {isViewer && <div className="tablewrap"><table><thead><tr><th>Worker</th><th>Carried forward</th><th>Opening entries</th><th>Earnings</th><th>Advances</th><th>Payroll paid</th><th>Closing balance</th></tr></thead><tbody>{monthlyTotals.byWorker.map(w=><tr key={w.id}><td>{workerName(w.id)}</td><td>{peso(w.carry)}</td><td>{peso(w.opening)}</td><td>{peso(w.work)}</td><td>{peso(w.advance)}</td><td>{peso(w.payroll)}</td><td>{peso(w.closing)}</td></tr>)}</tbody></table></div>}
    </section>
    <section className="panel activity"><h2>Earnings vs. advances</h2><p>{monthLabel(overviewMonth)} · excludes opening balances</p>{([['Work earnings', monthlyTotals.work, 'work'], ['Cash advances', monthlyTotals.advance, 'advance']] as const).map(([label, value, type]) => <div className="barRow" key={type}><div><span>{label}</span><strong>{peso(value)}</strong></div><div className="barTrack"><div className={`barFill ${type}`} style={{width: `${value / Math.max(1, monthlyTotals.work, monthlyTotals.advance) * 100}%`}} /></div></div>)}</section>
    <section className="panel activity"><h2>Monthly balance history</h2><p>Selected month and preceding 11 months. Signed balances; negative amounts represent advance excess.</p><div className="tablewrap"><table><thead><tr><th>Month</th><th>Carried forward</th><th>New opening</th><th>Earnings</th><th>Advances</th><th>Payroll paid</th><th>Closing balance</th></tr></thead><tbody>{monthlyHistory.map(m=><tr key={m.key}><td><button className="secondary" onClick={()=>setOverviewChoice(m.key)}>{monthLabel(m.key)}</button></td><td>{peso(m.carry)}</td><td>{peso(m.opening)}</td><td>{peso(m.work)}</td><td>{peso(m.advance)}</td><td>{peso(m.payroll)}</td><td>{peso(m.closing)}</td></tr>)}</tbody></table></div></section>
    <Payroll key={`payroll:${user.id}`} userId={user.id} viewer={isViewer} workers={workers} entries={scopedEntries} allEntries={entries} ready={ledgerLoaded&&!ledgerStale&&!loadingEntries&&online} today={today} refresh={refresh} workerName={workerName}/>
    <Reports key={`reports:${user.id}`} entries={scopedEntries} workerName={workerName} isViewer={isViewer} scope={isViewer && workerFilter === 'all' ? 'All workers' : workerName(isViewer ? workerFilter : user.id)} loading={loadingEntries || !ledgerLoaded || ledgerStale || !online} today={today} />
    {!isViewer ? <div className="columns">
      <section className="panel" id="entry-form"><h2>{editingId === null ? 'Add ledger entry' : `Edit transaction #${editingId}`}</h2>{editingId !== null && <p className="warning">This correction will update your totals. Original values are recorded if the database audit trigger is installed.</p>}<form onSubmit={addEntry}>
        <label>Transaction type<select value={kind} onChange={e => setKind(e.target.value as Kind)}><option value="work">Work earnings (+)</option><option value="advance">Cash advance (−)</option><option value="opening">Opening balance (+)</option></select></label>
        <label>{kind === 'work' ? 'Project / Job' : 'Description'}<input required value={description} onChange={e => setDescription(e.target.value)} placeholder={kind === 'work' ? 'e.g. ZNHS jersey printing' : 'e.g. CA from S'} /></label>
        {kind === 'work' ? <>
          <label>Work category<select value={category} onChange={e => setCategory(e.target.value)}><option>Printing</option><option>Layout / Design</option><option>DTF</option><option>Print & Press</option><option>Tarpaulin</option><option>Tahi jersey</option><option>Tahi Polo</option><option>Tahi pants</option><option>Tahi T-shirt</option><option>Tahi Short</option><option>Tahi Jacket</option><option value="Tahi hooide">Tahi hoodie</option><option>heat press</option><option>Other</option></select></label>
          <div className="two"><label>Quantity<input type="number" min="0.01" step="0.01" required value={quantity} onChange={e => setQuantity(e.target.value)} /></label><label>Rate (₱)<input type="number" min="0.01" step="0.01" required value={rate} onChange={e => setRate(e.target.value)} /></label></div>
          <div className="calculated">Calculated earnings <strong>{Number.isFinite(workValue) ? peso(workValue) : '—'}</strong></div>
        </> : <><label>Amount (₱)<input type="number" min="0.01" step="0.01" required value={amount} onChange={e => setAmount(e.target.value)} /></label>{kind === 'advance' && <label>Paid by / Source (optional)<input value={source} onChange={e => setSource(e.target.value)} placeholder="e.g. S or M" /></label>}</>}
        <label>Date<input type="date" max={today} required={editingId===null || Boolean(entries.find(e=>e.id===editingId)?.entry_date)} value={entryDate} onChange={e => setEntryDate(e.target.value)} /></label><button disabled={busy} type="submit">{busy ? 'Saving…' : editingId === null ? 'Save entry' : 'Save changes'}</button>{editingId !== null && <button type="button" className="secondary cancel" onClick={resetForm}>Cancel editing</button>}
      </form></section>
      <section className="panel"><h2>Ledger tools</h2><p>The balance updates after every entry. An advance larger than the available balance will be shown as an advance excess.</p><button className="secondary" onClick={() => exportCsv()} disabled={!entries.length}>Export CSV backup</button><hr/></section>
    </div> : <section className="panel"><h2>Owner ledger access</h2><p>Transactions belong to individual workers. You can review, filter, and export them. Payroll recording requires a separate administrator grant.</p><button className="secondary" onClick={() => exportCsv()} disabled={!scopedEntries.length}>Export selected workers CSV</button></section>}
    <section className="panel" id="history"><div className="listHeader"><h2>Transaction history</h2>{smartFind!==null&&<button className="secondary" onClick={()=>setSmartFind(null)}>Clear selected transaction #{smartFind}</button>}<select aria-label="Filter transactions" value={filter} onChange={e => setFilter(e.target.value)}><option value="all">All transactions</option><option value="work">Work only</option><option value="advance">CA only</option><option value="opening">Opening only</option><option value="payroll">Payroll only</option></select></div>
      <div className="historyFilters"><label>Search<input type="search" placeholder="Job, source or category" value={search} onChange={e => setSearch(e.target.value)} /></label><label>Period<select value={month} onChange={e => setMonth(e.target.value)}><option value="">All periods</option>{monthChoices.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}</select></label><button type="button" className="secondary" onClick={() => { setSearch(''); setMonth(''); setFilter('all'); }}>Clear filters</button></div>
      <div className="historyMeta"><span>{visible.length} transactions · {selectedMonthLabel}</span><button className="secondary" disabled={!visible.length} onClick={() => exportCsv(true)}>Export filtered CSV</button></div><div className="tablewrap" tabIndex={0} role="region" aria-label="Transaction table"><table><thead><tr><th>Date / Period</th><th>Job / Description</th><th>Type</th><th>Amount</th><th>Balance after</th>{!isViewer && <th>Actions</th>}</tr></thead><tbody>
        {pageEntries.map(e => <tr key={e.id}><td>{e.entry_date ?? e.period_label ?? 'Not dated'}</td><td>{isViewer && <small className="workerTag">Worker: {workerName(e.user_id)}</small>}<strong>{e.description}</strong>{e.category && <small>{e.category}{e.quantity != null && e.rate_cents != null ? ` · ${e.quantity} × ${peso(e.rate_cents)}` : ''}</small>}{e.source_code && <small>Source: {e.source_code}</small>}</td><td><span className={`typeBadge ${e.kind}`}>{e.kind === 'payroll' ? 'Payroll payment' : e.kind === 'advance' ? 'Cash advance' : e.kind === 'work' ? 'Earnings' : 'Opening'}</span></td><td className={(e.kind === 'advance' || e.kind === 'payroll') ? 'negative' : 'positive'}>{(e.kind === 'advance' || e.kind === 'payroll') ? '−' : '+'}{peso(e.amount_cents)}</td><td className={((runningBalance.get(e.id) ?? 0) < 0) ? 'negative' : 'positive'}>{peso(runningBalance.get(e.id) ?? 0)}</td>{!isViewer && <td><div className="rowActions"><button className="secondary" disabled={busy || !online || e.kind==='payroll'} onClick={() => startEditing(e)}>Edit</button><button className="danger" disabled={busy || !online || e.kind==='payroll'} onClick={() => void removeEntry(e.id)}>Delete</button></div></td>}</tr>)}
        {visible.length === 0 && <tr><td colSpan={isViewer ? 5 : 6}>{loadingEntries ? 'Loading transactions…' : 'No records found for this selection.'}</td></tr>}
      </tbody></table></div><div className="pagination"><span>Page {currentPage} of {pageCount}</span><button className="secondary" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}>Previous</button><button className="secondary" disabled={currentPage === pageCount} onClick={() => setPage(currentPage + 1)}>Next</button></div>
    </section>
    {notice && <div className="notice" role="status">{notice}</div>}
    <Reconciliation rows={scopedEntries} month={overviewMonth} loaded={ledgerLoaded} stale={ledgerStale||!online||loadingEntries} queued={queued}/><AuditHistory key={`${user.id}:${workerFilter}`} userId={user.id} viewer={isViewer} workerFilter={workerFilter} workerName={workerName}/>
    <div id="settings" className="settingsGroup">{!isViewer && <WorkerGcashProfile key={`gcash:${user.id}`} userId={user.id}/>}    {!isViewer && <section className="panel ownerRequestPanel"><h2>Owner access request</h2>
      <p>{ownerRequestStatus === 'pending' ? 'Your request is pending administrator approval. You remain a Worker until approved.' : ownerRequestStatus === 'rejected' ? 'A previous request was not approved. Contact your administrator.' : 'Already registered? You can request Owner access here; approval is required.'}</p>
      {!ownerRequestStatus && <button className="secondary" type="button" disabled={busy} onClick={() => void requestOwnerAccess()}>Request Owner access</button>}
    </section>}
    <section className="panel passwordSettings">
      <div><h2>Account security</h2><p>Sign in with your password next time. {showPasswordPanel ? 'Set a password below.' : 'You can set or change your password here while signed in.'}</p></div>
      <button type="button" className="secondary" onClick={() => { setShowPasswordPanel(v => !v); setAuthNotice(''); }}>{showPasswordPanel ? 'Close' : 'Set / change password'}</button>
      {showPasswordPanel && <form onSubmit={saveNewPassword} className="passwordForm">
        <label>New password (12+ characters)<input type="password" autoComplete="new-password" minLength={12} required value={newPassword} onChange={e => setNewPassword(e.target.value)}/></label>
        <label>Confirm new password<input type="password" autoComplete="new-password" minLength={12} required value={confirmNewPassword} onChange={e => setConfirmNewPassword(e.target.value)}/></label>
        <button disabled={busy} type="submit">{busy ? 'Saving…' : 'Save password'}</button>
      </form>}
      {authNotice && <p className="notice" role="status">{authNotice}</p>}
    </section>
</div>
    <nav className="bottomNav noPrint" aria-label="Mobile dashboard navigation"><a href="#smart">⌂<span>Home</span></a>{!isViewer&&<a href="#entry-form">＋<span>Add</span></a>}<a href="#history">≡<span>History</span></a><a href="#payroll">₱<span>Payments</span></a>{isViewer&&<a href="#reports">▥<span>Reports</span></a>}<a href="#settings">⚙<span>{isViewer?"More":"Profile"}</span></a></nav>
    <footer>V{version} · {isViewer ? 'Owner ledger access is read-only except explicitly authorized payroll recording. Balances reflect compensation, not shop profit.' : 'This ledger tracks compensation and advances, not business sales or net profit.'}</footer>
  </main>;
}
