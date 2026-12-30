import type { AdminTab } from '../pages/AdminDashboardPage';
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

interface Entry { reason?:string; id:number; employee_id:string; action:string; complaint_id:string; previous:string; current:string; created_at:string }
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

  return <details open className={box}>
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

export function History({ revision = 0, initiallyOpen = false, directory = [] }: {
  revision?:number; initiallyOpen?:boolean; directory?:Department[]
}) {
  const { t, i18n } = useTranslation();
  const {language} = useApp();
  const [tick,reload] = useState(0);
  const [entries,setEntries] = useState<Entry[]>([]);
  const [before,setBefore] = useState(0);
  const [failed,setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    apiFetch<{rows:Entry[]}>('/api/staff/activity' + (before ? '?before=' + before : ''))
      .then(data => { if (active) { setEntries(data.rows); setFailed(false); } })
      .catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [revision, before, tick]);
  useEffect(()=>{
    if (!initiallyOpen || before) return;
    const timer=window.setInterval(()=>reload(n=>n+1),30000);
    return ()=>window.clearInterval(timer);
  },[initiallyOpen,before]);
  const label = (v:string) => {
    if (!v) return '';
    const [code,employee]=v.split(' ');
    const dept=directory.find(d=>d.code===code);
    if(dept && employee) {
      const name=DEPARTMENTS.find(d=>d.id===dept.slug)?.name[language] ?? (code==='D009'?t('staff.women'):dept.name);
      return name+' · '+(employee==='-'?t('common.notAssigned'):employee);
    }
    if(v==='- -') return t('common.pendingAssignment');
    return /^[a-z_]+$/.test(v) ? t('status.'+v,{defaultValue:v}) : v;
  };
  return <details open={initiallyOpen} className={box}>
    <summary className="cursor-pointer font-bold">{t('staff.history')}</summary>
    {failed && <p role="alert">{t('staff.error')}</p>}
    {entries.map(r => <div key={r.id} className="flex flex-wrap gap-3 border-t border-slate-100 py-2 text-xs">
      <time>{new Date(r.created_at).toLocaleString(i18n.language)}</time>
      <strong>{r.employee_id==='SYSTEM'?t('staff.system'):r.employee_id}</strong>
      <span>{t('staff.'+r.action)}</span><span>{r.complaint_id}</span>
      <span>{label(r.previous)} {r.previous && r.current && '→'} {label(r.current)}</span>
      {r.reason && <p className="basis-full text-slate-600">{t('staff.reason')} · {r.reason}</p>}
    </div>)}
    {(initiallyOpen||before>0) && <button className={secondary} onClick={()=>{setBefore(0);reload(n=>n+1);}}>{t('staff.refresh')}</button>}
    {entries.length===100 && <button className={secondary} onClick={()=>setBefore(entries[99].id)}>{t('staff.more')}</button>}
  </details>;
}

export function EvidencePanel({item, readOnly = false}: {item:Complaint; readOnly?:boolean}) {
  const {t} = useTranslation();
  const {refreshComplaints} = useApp();
  const [failed,setFailed] = useState(false);
  return <div className="my-3 space-y-2 text-xs">
    {!readOnly && <label className="block">{t('staff.upload')}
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
    </label>}
    {!readOnly && failed && <p role="alert">{t('staff.error')}</p>}
    {item.evidenceIds?.map(id=><a className="mr-3 underline" key={id} href={API_BASE_URL+'/api/staff/cases/'+item.id+'/evidence/'+id}>{t('staff.evidence')} #{id}</a>)}
  </div>;
}

export function StaffManagement({updated,section,selectSection}: {
  updated:()=>void; section:AdminTab; selectSection:(tab:AdminTab)=>void;
}) {
  const { t } = useTranslation();
  const { complaints, refreshComplaints, language } = useApp();
  const [officers,setOfficers] = useState<Officer[]>([]);
  const [directory,setDirectory] = useState<Department[]>([]);
  const [invite,setInvite] = useState<Invite>();
  const [revision,refresh] = useState(0);
  const resolutions = useResolutions(revision);
  const board = useTasks(revision);
  const [expanded,setExpanded] = useState<Record<string,boolean>>({});
  useEffect(()=>{
    setExpanded({});
    setMessage('');
  },[section]);
  const alerts = board.rows.filter(r=>r.escalated);
  const pending = new Set(resolutions.rows.filter(r=>r.status==='pending').map(r=>r.complaintId));
  const privacy = new Set(resolutions.rows.filter(r=>r.problem).map(r=>r.complaintId));
  const [queues,setQueues] = useState<Record<string,string>>({});
  const queue=queues[section] || '';
  const [message,setMessage] = useState('');
  const [busy,setBusy] = useState(false);
  const [target,setTarget] = useState<Record<string,string>>({});
  const [filters,setFilters] = useState<Record<string,string>>({});
  const filter=filters[section] || '';
  const all=section==='complaints';
  const tasks=section==='tasks';
  const verify=section==='verification';
  const hotspots=section==='hotspots';
  const unowned = complaints.filter(c=>!c.assignedEmployee && !['resolved','closed','rejected'].includes(c.status));
  const transfers=complaints.filter(c=>c.transferRequested).length;
  const resolvedIds=new Set(resolutions.rows.map(r=>r.complaintId));
  const taskIds=new Set(board.rows.map(r=>r.cid));
  const blockedIds=new Set(alerts.map(r=>r.cid));
  const visible=complaints.filter(c=>{
    const closed=['resolved','closed','rejected'].includes(c.status);
    if (filter && (c.departmentId||'-')!==filter) return false;
    if (tasks) return queue==='blocked' ? blockedIds.has(c.id) : !closed || taskIds.has(c.id);
    if (all && queue==='unowned') return !closed && !c.assignedEmployee;
    if (all && queue==='transfers') return c.transferRequested;
    if (hotspots) return !closed && !c.transferRequested;
    if (verify && !resolvedIds.has(c.id)) return false;
    return !queue || (queue==='pending'?pending:privacy).has(c.id);
  });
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
  if(section==='users'||section==='categories'||section==='departments') return null;
  const actions = [
    ['complaints','staff.noOfficer',unowned.length,'unowned'],
    ['complaints','admin.workspace.transfers',transfers,'transfers'],
    ['tasks','admin.workspace.blocked',board.failed?'—':alerts.length,'blocked'],
    ['verification','resolution.pending',resolutions.failed?'—':pending.size,'pending'],
    ['verification','admin.workspace.privacy',resolutions.failed?'—':privacy.size,'privacy']
  ] as const;
  const reload=()=>{refresh(v=>v+1);updated();void refreshComplaints();};
  return <section translate="no" className="min-w-0 space-y-4">
    {message && <p role="status" className="sticky top-20 z-10 rounded-lg bg-slate-100 p-2 text-sm">{t(message)}</p>}
    {section==='overview' && <div className={box}>
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-bold">{t('admin.workspace.pending')}</h3>
        <button className="text-sm font-semibold text-teal-800 underline" onClick={reload}>{t('staff.refresh')}</button>
      </div>
      {resolutions.failed && <p role="alert">{t('staff.error')}</p>}
      <div className="grid gap-2 sm:grid-cols-2">
        {actions.map(([tab,key,count,view])=><button key={key} type="button"
          className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 p-3 text-left hover:border-teal-600 hover:bg-teal-50"
          onClick={()=>{
            setFilters(prev=>({...prev,[tab]:''}));
            setQueues(prev=>({...prev,[tab]:view}));
            selectSection(tab);
          }}>
          <span>{t(key)}</span><strong className="text-lg text-teal-800">{count}</strong>
        </button>)}
      </div>
    </div>}
    {(section==='deadlines'||section==='followups') &&
      <Escalations admin revision={revision} followupsOnly={section==='followups'}/>}
    {hotspots && <HotspotDemo/>}
    {board.failed && (section==='overview'||tasks||all) && <p role="alert">{t('tasks.error')}</p>}
    {(tasks||all) && alerts.length>0 && <div role="alert" className="rounded-lg bg-amber-50 p-3 text-amber-900">
      <strong>{t('tasks.alert')}</strong>
      {alerts.map(r=><p key={r.id}>{r.cid} · #{r.id} {r.title} · {r.employee}</p>)}
    </div>}
    {section==='officers' && invite && <div className={box} role="alert">
      <strong>{invite.employee}</strong><p>{t('staff.invite')}</p>
      <code className="block break-all">{invite.token}</code>
      <button className={secondary} onClick={()=>setInvite(undefined)}>{t('staff.close')}</button>
    </div>}
    {section==='officers' && <details open className={box}>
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
            <label className="min-w-0">{t('sla.rank')} <select value={o.level} className={secondary+' max-w-full'} disabled={busy}
              onChange={e=>void run('officers/'+o.employee,{action:'rank',level:Number(e.target.value)},'PATCH')}>
              {[0,1,2].map(level=><option key={level} value={level}>{t('sla.level'+level)}</option>)}
            </select></label>
            {[o.active?'suspend':'restore','reset'].map(action=><button key={action} className={secondary} disabled={busy||(action==='reset'&&(!o.active||!!invite))} onClick={()=>run('officers/'+o.employee,{action},'PATCH')}>{t('staff.'+action)}</button>)}
            <select aria-label={t('staff.department')} className="max-w-full rounded-lg border border-slate-200" value={target[o.employee]||o.department} onChange={e=>setTarget({...target,[o.employee]:e.target.value})}>{options}</select>
            <button className={secondary} disabled={busy||!target[o.employee]||target[o.employee]===o.department} onClick={()=>run('officers/'+o.employee,{action:'move',department:target[o.employee]},'PATCH')}>{t('staff.move')}</button>
          </div>
        </div>;
      })}
    </details>}
    {(all||tasks||verify||hotspots) && <div key={section} className={box}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <strong>{t(verify?'admin.workspace.resolutions':'staff.all')} ({visible.length})
          {all && <> · {t('staff.pending')} ({transfers})</>}</strong>
        <button className={secondary} onClick={reload}>{t('staff.refresh')}</button>
      </div>
      {(tasks||hotspots) && <p className="text-slate-600">{t(tasks?'admin.workspace.taskHint':'admin.workspace.hotspotHint')}</p>}
      {(verify||all) && resolutions.failed && <p role="alert">{t('staff.error')}</p>}
      {(verify||all||tasks) && <select className={input} aria-label={t(tasks?'tasks.title':verify?'resolution.title':'staff.all')} value={queue}
        onChange={e=>setQueues({...queues,[section]:e.target.value})}>
        <option value="">{t(verify?'admin.workspace.resolutions':'staff.all')}</option>
        {all && <option value="unowned">{t('staff.noOfficer')} ({unowned.length})</option>}
        {all && <option value="transfers">{t('admin.workspace.transfers')} ({transfers})</option>}
        {tasks ? <option value="blocked">{t('admin.workspace.blocked')} ({alerts.length})</option> : <>
          <option value="pending">{t('resolution.pending')} ({pending.size})</option>
          <option value="privacy">{t('admin.workspace.privacy')} ({privacy.size})</option>
        </>}
      </select>}
      <select className={input} aria-label={t('staff.department')} value={filter}
        onChange={e=>setFilters({...filters,[section]:e.target.value})}>
        <option value="">{t('staff.all')}</option><option value="-">{t('staff.unassigned')}</option>
        {directory.map(d=><option key={d.slug} value={d.slug}>{title(d)} ({complaints.filter(c=>c.departmentId===d.slug).length})</option>)}
      </select>
      {!visible.length && <p className="py-4 text-center text-slate-600">{t('common.emptyTitle')}</p>}
      {visible.map(c=>{
        const dept=directory.find(d=>d.slug===c.departmentId);
        const department=target[c.id]??dept?.code??'';
        const path='cases/'+c.id;
        return <details key={c.id} className="border-t border-slate-200 py-3" onToggle={e=>{
          const open=e.currentTarget.open;
          setExpanded(prev=>({...prev,[c.id]:open}));
        }}>
          <summary className="cursor-pointer">{c.id} · {c.title} · {dept?title(dept):t('common.pendingAssignment')} · {c.assignedEmployee||t('common.notAssigned')} · {t('status.'+c.status)} {c.transferRequested&&t('staff.pending')} {pending.has(c.id)&&t('resolution.pending')}</summary>
          <Link className="text-teal-800 underline" to={'/profile/complaints/' + encodeURIComponent(c.id)}>{t('admin.workspace.details')}</Link>
          <p className="my-2">{c.description} · {c.location.address}</p>
          <p>{c.category[language]} · {c.subcategory[language]} · {c.officerNotes}</p>
          {c.needsIntervention && !c.assignedEmployee && <p className="my-2 rounded-lg bg-amber-50 p-3 text-amber-900">{t('tasks.review')}</p>}
          {(hotspots||all) && expanded[c.id] && !['resolved','closed','rejected'].includes(c.status) && !c.transferRequested &&
            <Hotspot key={[c.id,language,c.lastUpdatedAt,revision].join(':')} cid={c.id}/>}
          {(tasks||all) && <Tasks board={board} cid={c.id} team={officers} closed={['resolved','closed','rejected'].includes(c.status)}
            departments={Object.fromEntries(directory.map(d=>[d.code,title(d)]))}/>}
          {all && <>
          {!['closed','resolved','rejected'].includes(c.status) && <details open={c.transferRequested || !c.assignedEmployee} className="my-3">
          <summary className="cursor-pointer font-semibold text-teal-800">{t('staff.override')}</summary>
          <form className="my-3 flex flex-wrap gap-2" onSubmit={async e=>{
            e.preventDefault();
            const form=e.currentTarget;
            const fields=new FormData(form);
            const employee=fields.get('employee')||null;
            const reason=String(fields.get('reason')||'').trim();
            if(reason && await run(path+'/assign',{department,employee,reason})){
              (form.elements.namedItem('reason') as HTMLInputElement).value='';
            }
          }}>
            <select className={input} aria-label={t('staff.department')} required value={department} onChange={e=>setTarget({...target,[c.id]:e.target.value})}><option value="">—</option>{options}</select>
            <select key={department} name="employee" className={input} aria-label={t('staff.employee')} defaultValue={c.assignedEmployee||''}>
              <option value="">{t('staff.inbox')}</option>
              {officers.filter(o=>o.department===department&&o.active&&!o.pending).map(o=><option key={o.employee} value={o.employee}>{o.employee} · {o.name} · {t('sla.level'+o.level)}</option>)}
            </select>
            <label className="w-full">{t('staff.reason')} *
              <input name="reason" required maxLength={120} pattern=".*\S.*" className={input} placeholder={t('staff.reasonHint')}/>
            </label>
            <button className={button} disabled={busy}>{t('staff.assign')}</button>
            {c.transferRequested&&<button type="button" className={secondary} onClick={()=>run(path+'/assign',{department,decline:true})}>{t('staff.decline')}</button>}
          </form>
          </details>}
          <form className="space-y-2" onSubmit={e=>{
            e.preventDefault();
            const form=e.currentTarget;
            const data=Object.fromEntries(new FormData(form));
            void run(path+'/status',data,'PATCH').then(saved=>{if(saved)form.reset();});
          }}>
            <select key={c.status} name="status" className={input} required defaultValue="" aria-label={t('officer.updateStatus')}>
              <option value="" disabled>{t('status.'+c.status)}</option>
              {['submitted','under_review','in_progress','awaiting_citizen','rejected'].filter(s=>s!==c.status).map(s=><option key={s} value={s}
                disabled={s==='rejected'&&board.rows.some(r=>r.cid===c.id&&r.status!=='completed')}>{t('status.'+s)}</option>)}
            </select>
            <button className={secondary} disabled={busy||c.transferRequested}>{t('officer.saveUpdate')}</button>
          </form>
          </>}
          {(verify||all) && <>
            <ResolutionHistory cid={c.id} history={resolutions} submit={run}/>
            <EvidencePanel item={c} readOnly/>
          </>}
        </details>;
      })}
    </div>}
    {section==='security' && <SecurityIncidents revision={revision}/>}
    {section==='history' && <History initiallyOpen revision={revision} directory={directory}/>}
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
