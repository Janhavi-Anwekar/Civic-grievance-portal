import { Escalations } from './Escalations';
import { Hotspot, HotspotDemo } from './Hotspot';
import { Tasks, useTasks } from './Tasks';
import { Link } from 'react-router-dom';
import { useResolutions } from '../services/useResolutions';
import { ResolutionHistory } from './ResolutionReview';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { apiFetch, API_BASE_URL } from '../services/apiClient';
import { authService } from '../services/authService';
import { DEPARTMENTS } from '../mock-data/departments';
import type { Complaint } from '../types/complaint';

const box = 'rounded-xl border border-slate-200 bg-white p-4 text-sm text-[#0F2942] space-y-3';
const input = 'block w-full rounded-lg border border-slate-300 bg-white p-2 mt-1 text-sm';
const button = 'rounded-lg bg-[#0D7A6F] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50';
const secondary = 'rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold';
const post = <T,>(path: string, data: unknown = {}, method = 'POST') =>
  apiFetch<T>('/api/staff/' + path, { method, body: JSON.stringify(data) });

export function StaffLogin() {
  const { t } = useTranslation();
  const { setAuthenticatedSession } = useApp();
  const navigate = useNavigate();
  const [activation, setActivation] = useState(false);
  const [token, setToken] = useState('');
  const [secret, setSecret] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  return <div className="mx-auto max-w-lg px-4 py-10">
    <form translate="no" className={box} key={String(activation)} onSubmit={async e => {
      e.preventDefault();
      if (busy) return;
      setBusy(true);
      setError(false);
      const data = Object.fromEntries(new FormData(e.currentTarget));
      try {
        if (activation && !secret) {
          const result = await post<{secret:string}>('enroll', data);
          setToken(String(data.token));
          setSecret(result.secret);
          return;
        }
        await post('login', activation ? {...data, token} : data);
        const user = await authService.fetchCurrentSession();
        if (!user) throw Error();
        await setAuthenticatedSession(user);
        navigate('/' + user.role, { replace: true });
      } catch { setError(true); } finally { setBusy(false); }
    }}>
      <h1 className="text-xl font-bold">{t(activation ? 'staff.activate' : 'staff.sign')}</h1>
      {activation && !secret && <label className="block">{t('staff.token')}<input className={input} type="password" name="token" required autoComplete="off" /></label>}
      {secret && <div>{t('staff.setup')}<code className="block break-all rounded bg-teal-50 p-2">{secret}</code></div>}
      {!activation && <label className="block">{t('staff.employee')}<input className={input} name="employee" autoComplete="username" required /></label>}
      {(!activation || secret) && <>
        <label className="block">{t('staff.password')}<input className={input} type="password" name="password" autoComplete={activation ? 'new-password' : 'current-password'} minLength={12} maxLength={128} required /></label>
        <label className="block">{t('staff.code')}<input className={input} inputMode="numeric" name="code" autoComplete="one-time-code" pattern="[0-9]{6}" required /></label>
      </>}
      {error && <p role="alert" className="text-rose-700">{t('staff.error')}</p>}
      <div className="flex flex-wrap gap-2">
        <button className={button} disabled={busy}>{t('staff.continue')}</button>
        <button type="button" className={secondary} disabled={busy} onClick={() => {
          setSecret(''); setToken(''); setError(false); setActivation(!activation);
        }}>{t(activation ? 'staff.sign' : 'staff.activate')}</button>
      </div>
    </form>
  </div>;
}

interface Entry { id:number; employee_id:string; action:string; complaint_id:string; previous:string; current:string; created_at:string }
interface Officer { level:number; employee:string; name:string; department:string; active:boolean; pending:boolean; designation:string; jurisdiction:string }
export interface Department { code:string; slug:string; name:string; scope:string; jurisdiction:string }
interface Invite { employee:string; token?:string }

type SecurityIncident = {
  id: number;
  createdAt: string;
  source: string;
  outcome: string;
  reasons: string[];
  complaintId?: string;
};

function SecurityIncidents({ revision }: { revision: number }) {
  const { t } = useTranslation();
  const [rows, setRows] = useState<SecurityIncident[]>([]);
  const [before, setBefore] = useState(0);
  const [failed, setFailed] = useState(false);
  const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    apiFetch<SecurityIncident[]>('/api/staff/security-incidents' + (before ? '?before=' + before : ''),
      { signal: controller.signal, cache: 'no-store' })
      .then(data => {
        if (!controller.signal.aborted) { setRows(data); setFailed(false); }
      })
      .catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, [revision, before, refresh]);

  return <details className={box}>
    <summary className="cursor-pointer font-bold">{t('guard.title')}</summary>
    <button type="button" className={secondary} onClick={() => { setBefore(0); setRefresh(v => v + 1); }}>
      {t('staff.refresh')}
    </button>
    {failed ? <p role="alert">{t('staff.error')}</p> : !rows.length && <p>{t('guard.empty')}</p>}
    {rows.map(row => <div key={row.id} className="space-y-1 border-t border-slate-200 py-2">
      <div className="flex flex-wrap gap-2 text-xs text-slate-600">
        <time>{new Date(row.createdAt).toLocaleString()}</time>
        <span>{t('guard.' + row.source)}</span>
        {row.complaintId && <strong>{row.complaintId}</strong>}
      </div>
      <strong className="text-amber-900">{t('guard.' + row.outcome)}</strong>
      <p>{row.reasons.map(code => t('guard.reason.' + code)).join(' · ')}</p>
    </div>)}
    {rows.length === 50 && <button type="button" className={secondary}
      onClick={() => setBefore(rows[rows.length - 1].id)}>{t('staff.more')}</button>}
  </details>;
}

export function History({ revision = 0 }: {revision?:number}) {
  const { t } = useTranslation();
  const [entries,setEntries] = useState<Entry[]>([]);
  const [before,setBefore] = useState(0);
  const [failed,setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    apiFetch<{rows:Entry[]}>('/api/staff/activity' + (before ? '?before=' + before : ''))
      .then(data => { if (active) { setEntries(data.rows); setFailed(false); } })
      .catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [revision, before]);
  const label = (v:string) => v && (/^[a-z_]+$/.test(v) ? t('status.'+v) : v);
  return <details className={box}>
    <summary className="cursor-pointer font-bold">{t('staff.history')}</summary>
    {failed && <p role="alert">{t('staff.error')}</p>}
    {entries.map(r => <div key={r.id} className="flex flex-wrap gap-3 border-t border-slate-100 py-2 text-xs">
      <time>{new Date(r.created_at).toLocaleString()}</time><strong>{r.employee_id}</strong>
      <span>{t('staff.'+r.action)}</span><span>{r.complaint_id}</span>
      <span>{label(r.previous)} {r.previous && r.current && '→'} {label(r.current)}</span>
    </div>)}
    {before>0 && <button className={secondary} onClick={()=>setBefore(0)}>{t('staff.refresh')}</button>}
    {entries.length===100 && <button className={secondary} onClick={()=>setBefore(entries[99].id)}>{t('staff.more')}</button>}
  </details>;
}

export function EvidencePanel({item}: {item:Complaint}) {
  const {t} = useTranslation();
  const {refreshComplaints} = useApp();
  const [failed,setFailed] = useState(false);
  return <div className="my-3 space-y-2 text-xs">
    <label className="block">{t('staff.upload')}
      <input className={input} type="file" accept="image/png,image/jpeg" onChange={async e=>{
        const file=e.target.files?.[0];
        e.target.value='';
        if(!file) return;
        const data=new FormData();
        data.append('file',file);
        try {
          await apiFetch('/api/staff/cases/'+item.id+'/evidence',{method:'POST',body:data});
          setFailed(false); await refreshComplaints();
        } catch {setFailed(true);}
      }}/>
    </label>
    {failed && <p role="alert">{t('staff.error')}</p>}
    {item.evidenceIds?.map(id=><a className="mr-3 underline" key={id} href={API_BASE_URL+'/api/staff/cases/'+item.id+'/evidence/'+id}>{t('staff.evidence')} #{id}</a>)}
  </div>;
}

export function StaffManagement({updated}: {updated:()=>void}) {
  const { t } = useTranslation();
  const { complaints, refreshComplaints, language } = useApp();
  const [officers,setOfficers] = useState<Officer[]>([]);
  const [directory,setDirectory] = useState<Department[]>([]);
  const [invite,setInvite] = useState<Invite>();
  const [revision,refresh] = useState(0);
  const resolutions = useResolutions(revision);
  const board = useTasks(revision);
  const [expanded,setExpanded] = useState<Record<string,boolean>>({});
  const alerts = board.rows.filter(r=>r.escalated);
  const pending = new Set(resolutions.rows.filter(r=>r.status==='pending').map(r=>r.complaintId));
  const privacy = new Set(resolutions.rows.filter(r=>r.problem).map(r=>r.complaintId));
  const [queue,setQueue] = useState('');
  const [message,setMessage] = useState('');
  const [busy,setBusy] = useState(false);
  const [target,setTarget] = useState<Record<string,string>>({});
  const [filter,setFilter] = useState('');
  useEffect(()=>{
    let active=true;
    Promise.all([apiFetch<Officer[]>('/api/staff/officers'),apiFetch<Department[]>('/api/staff/directory')])
      .then(([team, departments])=>{if(active){setOfficers(team);setDirectory(departments);}})
      .catch(()=>{if(active)setMessage('staff.error');});
    return ()=>{active=false;};
  },[revision]);
  const title=(d:Department)=>DEPARTMENTS.find(x=>x.id===d.slug)?.name[language] ?? (d.code==='D009'?t('staff.women'):d.name);
  const options=directory.map(d=><option key={d.code} value={d.code}>{title(d)}</option>);
  async function run(path:string,data:unknown,method='POST') {
    if(busy || !window.confirm(t('staff.confirm')))return false;
    setBusy(true);setMessage('');
    try {
      const result=await post<Invite>(path,data,method);
      if(result.token)setInvite(result);
      await refreshComplaints();updated();refresh(v=>v+1);setMessage('staff.done');
      return true;
    } catch {setMessage((data as {action?:string})?.action==='rank'?'sla.rankError':path.endsWith('/assign')?'sla.assignError':'staff.error');return false;}
    finally {setBusy(false);}
  }
  return <section translate="no" className="my-5 space-y-4">
    {message && <p role="status" className="sticky top-2 z-10 rounded-lg bg-slate-100 p-2 text-sm">{t(message)}</p>}
    <Escalations admin revision={revision}/>
    <HotspotDemo/>
    {board.failed && <p role="alert">{t('tasks.error')}</p>}
    {alerts.length>0 && <div role="alert" className="rounded-lg bg-amber-50 p-3 text-amber-900">
      <strong>{t('tasks.alert')}</strong>
      {alerts.map(r=><p key={r.id}>{r.cid} · #{r.id} {r.title} · {r.employee}</p>)}
    </div>}
    {invite && <div className={box} role="alert">
      <strong>{invite.employee}</strong><p>{t('staff.invite')}</p>
      <code className="block break-all">{invite.token}</code>
      <button className={secondary} onClick={()=>setInvite(undefined)}>{t('staff.close')}</button>
    </div>}
    <details className={box}>
      <summary className="cursor-pointer font-bold">{t('staff.team')} ({officers.length})</summary>
      <form className="grid gap-3 sm:grid-cols-2" onSubmit={async e=>{
        e.preventDefault();const form=e.currentTarget;
        if(await run('officers',Object.fromEntries(new FormData(form))))form.reset();
      }}>
        {['fullName','mobileNumber','email','designation','jurisdiction'].map(k=>
          <label key={k}>{t((['designation','jurisdiction'].includes(k)?'staff.':'complaintForm.')+k)}
            <input className={input} name={k} type={k==='email'?'email':k==='mobileNumber'?'tel':'text'} pattern={k==='mobileNumber'?'[6-9][0-9]{9}':undefined} required/>
          </label>)}
        <label>{t('staff.department')}<select className={input} required name="department"><option value="">—</option>{options}</select></label>
        <button className={button} disabled={busy||!!invite}>{t('staff.create')}</button>
      </form>
      {officers.map(o=>{
        const cases=complaints.filter(c=>c.assignedEmployee===o.employee);
        const dept=directory.find(d=>d.code===o.department);
        return <div className="space-y-2 border-t border-slate-200 pt-3" key={o.employee}>
          <strong>{o.employee} · {o.name}</strong> · {o.designation} · {o.jurisdiction} · {dept && title(dept)}
          <p>{t(!o.active?'staff.inactive':o.pending?'staff.waiting':'staff.active')} · {t('staff.all')} {cases.length} · {t('status.resolved')} {cases.filter(c=>c.status==='resolved').length}</p>
          <div className="flex flex-wrap gap-2">
            <label>{t('sla.rank')} <select value={o.level} className={secondary} disabled={busy}
              onChange={e=>void run('officers/'+o.employee,{action:'rank',level:Number(e.target.value)},'PATCH')}>
              {[0,1,2].map(level=><option key={level} value={level}>{t('sla.level'+level)}</option>)}
            </select></label>
            {[o.active?'suspend':'restore','reset'].map(action=><button key={action} className={secondary} disabled={busy||(action==='reset'&&(!o.active||!!invite))} onClick={()=>run('officers/'+o.employee,{action},'PATCH')}>{t('staff.'+action)}</button>)}
            <select aria-label={t('staff.department')} className="max-w-full rounded-lg border border-slate-200" value={target[o.employee]||o.department} onChange={e=>setTarget({...target,[o.employee]:e.target.value})}>{options}</select>
            <button className={secondary} disabled={busy||!target[o.employee]||target[o.employee]===o.department} onClick={()=>run('officers/'+o.employee,{action:'move',department:target[o.employee]},'PATCH')}>{t('staff.move')}</button>
          </div>
        </div>;
      })}
    </details>
    <details className={box} open>
      <summary className="cursor-pointer font-bold">{t('staff.all')} ({complaints.length}) · {t('staff.pending')} ({complaints.filter(c=>c.transferRequested).length})</summary>
      {resolutions.failed && <p role="alert">{t('staff.error')}</p>}
      <select className={input} aria-label={t('resolution.title')} value={queue} onChange={e=>setQueue(e.target.value)}>
        <option value="">{t('staff.all')}</option>
        <option value="pending">{t('resolution.pending')} ({pending.size})</option>
        <option value="privacy">{t('resolution.approve')} ({privacy.size})</option>
      </select>
      <button className={secondary} onClick={()=>{refresh(v=>v+1);void refreshComplaints();}}>{t('staff.refresh')}</button>
      <select className={input} aria-label={t('staff.department')} onChange={e=>setFilter(e.target.value)}>
        <option value="">{t('staff.all')}</option><option value="-">{t('staff.unassigned')}</option>
        {directory.map(d=><option key={d.slug} value={d.slug}>{title(d)} ({complaints.filter(c=>c.departmentId===d.slug).length})</option>)}
      </select>
      {complaints.filter(c=>(!queue||(queue==='pending'?pending:privacy).has(c.id))&&(!filter||(c.departmentId||'-')===filter)).map(c=>{
        const dept=directory.find(d=>d.slug===c.departmentId);
        const department=target[c.id]??dept?.code??'';
        const path='cases/'+c.id;
        return <details key={c.id} className="border-t border-slate-200 py-3" onToggle={e=>{
          const open=e.currentTarget.open;
          setExpanded(prev=>({...prev,[c.id]:open}));
        }}>
          <summary className="cursor-pointer">{c.id} · {c.title} · {dept?title(dept):t('common.pendingAssignment')} · {c.assignedEmployee||t('common.notAssigned')} · {t('status.'+c.status)} {c.transferRequested&&t('staff.pending')} {pending.has(c.id)&&t('resolution.pending')}</summary>
          <Link className="text-teal-800 underline" to={'/profile/complaints/' + encodeURIComponent(c.id)}>View complaint details</Link>
          <p className="my-2">{c.description} · {c.location.address}</p>
          <p>{c.category[language]} · {c.subcategory[language]} · {c.officerNotes}</p>
          {expanded[c.id] && !['resolved','closed','rejected'].includes(c.status) && !c.transferRequested &&
            <Hotspot key={[c.id,language,c.lastUpdatedAt,revision].join(':')} cid={c.id}/>}
          <Tasks board={board} cid={c.id} team={officers} closed={['resolved','closed','rejected'].includes(c.status)}
            departments={Object.fromEntries(directory.map(d=>[d.code,title(d)]))}/>
          <form className="my-3 flex flex-wrap gap-2" onSubmit={e=>{
            e.preventDefault();const employee=new FormData(e.currentTarget).get('employee')||null;
            void run(path+'/assign',{department,employee});
          }}>
            <select className={input} aria-label={t('staff.department')} required value={department} onChange={e=>setTarget({...target,[c.id]:e.target.value})}><option value="">—</option>{options}</select>
            <select key={department} name="employee" className={input} aria-label={t('staff.employee')} defaultValue={c.assignedEmployee||''}>
              <option value="">{t('staff.inbox')}</option>
              {officers.filter(o=>o.department===department&&o.active&&!o.pending).map(o=><option key={o.employee} value={o.employee}>{o.employee} · {o.name} · {t('sla.level'+o.level)}</option>)}
            </select>
            <button className={button} disabled={busy}>{t('staff.assign')}</button>
            {c.transferRequested&&<button type="button" className={secondary} onClick={()=>run(path+'/assign',{department,decline:true})}>{t('staff.decline')}</button>}
          </form>
          <form className="space-y-2" onSubmit={e=>{
            e.preventDefault();
            const form=e.currentTarget;
            const data=Object.fromEntries(new FormData(form));
            if (['resolved','closed'].includes(String(data.status))) {
              data.resolutionDescription=data.officerNotes;
              delete data.officerNotes;
            }
            void run(path+'/status',data,'PATCH').then(saved=>{if(saved)form.reset();});
          }}>
            <select key={c.status} name="status" className={input} defaultValue={c.status} aria-label={t('officer.updateStatus')}>
              {['submitted','under_review','in_progress','awaiting_citizen','resolved','closed','rejected'].map(s=><option key={s} value={s}
                disabled={['resolved','closed','rejected'].includes(s)&&board.rows.some(r=>r.cid===c.id&&r.status!=='completed')}>{t('status.'+s)}</option>)}
            </select>
            <label>{t('resolution.details')}
            <textarea className={input} name="officerNotes" required maxLength={1500} placeholder={t('officer.resolutionNoteLabel')}/></label>
            <button className={secondary} disabled={busy||c.transferRequested}>{t('officer.saveUpdate')}</button>
          </form>
          <ResolutionHistory cid={c.id} history={resolutions} submit={run}/>
          <EvidencePanel item={c}/>
        </details>;
      })}
    </details>
    <SecurityIncidents revision={revision}/>
    <History revision={revision}/>
  </section>;
}

export function Directory({rows, updated}: {rows:Department[]; updated:()=>void}) {
  const {t}=useTranslation();
  const {language,complaints}=useApp();
  const [msg,setMsg]=useState('');
  return <div className="space-y-3">
    {msg && <p role="status">{t(msg)}</p>}
    {rows.map(d=>{
      const items=complaints.filter(c=>c.departmentId===d.slug);
      const name=DEPARTMENTS.find(x=>x.id===d.slug)?.name[language]??(d.code==='D009'?t('staff.women'):d.name);
      return <details key={d.code} className={box}>
        <summary className="cursor-pointer font-semibold">{d.code} · {name} · {t('staff.all')} {items.length} · {t('status.resolved')} {items.filter(c=>c.status==='resolved').length}</summary>
        <form className="space-y-2" onSubmit={async e=>{
          e.preventDefault();
          if(!window.confirm(t('staff.confirm')))return;
          try{
            await post('directory/'+d.code,Object.fromEntries(new FormData(e.currentTarget)),'PATCH');
            updated();setMsg('staff.done');
          }catch{setMsg('staff.error');}
        }}>
          <label className="block">{t('staff.scope')}<textarea name="scope" className={input} required maxLength={2000} defaultValue={d.scope}/></label>
          <label className="block">{t('staff.jurisdiction')}<textarea name="jurisdiction" className={input} required maxLength={2000} defaultValue={d.jurisdiction}/></label>
          <button className={button}>{t('officer.saveUpdate')}</button>
        </form>
      </details>;
    })}
  </div>;
}
