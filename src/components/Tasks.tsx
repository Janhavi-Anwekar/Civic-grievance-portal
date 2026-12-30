import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { apiFetch } from '../services/apiClient';

interface EventRow {
  action:string; actor:string; department:string; employee:string; note:string; at:string;
}
interface Task {
  id:number; cid:string; title:string; employee:string; department:string; deadline:string;
  primary?:boolean | null; sequence?:number; prerequisites?:number[];
  revision:number; status:string; escalated:boolean; waiting:number[]; history:EventRow[];
}
interface Member { employee:string; department:string; name:string; active:boolean; pending:boolean }
const field = 'min-w-0 rounded-lg border border-slate-300 bg-white p-2 text-sm';
const button = 'rounded-lg bg-[#0D7A6F] px-3 py-2 text-sm font-semibold text-white disabled:opacity-50';

export function useTasks(revision:number, enabled=true) {
  const [rows,setRows] = useState<Task[]>([]);
  const [failed,setFailed] = useState(false);
  const [tick,refresh] = useState(0);
  useEffect(()=>{
    if (!enabled) { setRows([]); return; }
    let active = true;
    const load = () => apiFetch<Task[]>('/api/staff/tasks')
      .then(data=>{ if(active){ setRows(data); setFailed(false); } })
      .catch(()=>{ if(active) setFailed(true); });
    void load();
    const timer = window.setInterval(load,30000);
    return ()=>{active=false; window.clearInterval(timer);};
  },[revision,tick,enabled]);
  return {rows,failed,reload:()=>refresh(n=>n+1)};
}

export function Tasks({board,cid,team,departments={},closed=false}:{
  board:ReturnType<typeof useTasks>; cid?:string; team?:Member[];
  departments?:Record<string,string>; closed?:boolean;
}) {
  const {t,i18n} = useTranslation();
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState(false);
  const [actions,setActions] = useState<Record<number,string>>({});
  const rows = board.rows.filter(r=>!cid || r.cid===cid);
  if (cid) rows.sort((a,b)=>(a.sequence ?? 1)-(b.sequence ?? 1) || a.id-b.id);
  const label = (key:string)=>t('tasks.'+key);
  const owners = (exclude?:string)=><select className={field} aria-label={label('owner')} required name="employee">
    <option value="">{label('owner')}</option>
    {team?.filter(m=>m.active && !m.pending && m.employee!==exclude).map(m=>
      <option key={m.employee} value={m.employee}>{departments[m.department]} · {m.name} ({m.employee})</option>)}
  </select>;
  async function save(form:HTMLFormElement, row?:Task) {
    if(busy) return;
    const data = new FormData(form);
    const body = row ? {...Object.fromEntries(data),revision:row.revision} : {
      title:data.get('title'), employee:data.get('employee'),
      deadline:new Date(String(data.get('deadline'))).toISOString(),
      prerequisites:data.getAll('needs').map(Number)
    };
    setBusy(true); setError(false);
    try {
      await apiFetch('/api/staff/cases/'+(row?.cid ?? cid)+'/tasks'+(row?'/'+row.id:''),{
        method:row?'PATCH':'POST',body:JSON.stringify(body)
      });
      form.reset();
      if(row) setActions(prev=>({...prev,[row.id]:''}));
    } catch { setError(true); }
    finally { board.reload(); setBusy(false); }
  }
  if(closed && !rows.length) return null;
  return <section className="my-4 w-full space-y-3 rounded-xl border border-slate-200 bg-white p-4 text-sm text-[#0F2942]">
    <div className="flex justify-between gap-3">
      <strong>{label('title')} ({rows.length})</strong>
      <button type="button" className="underline" onClick={board.reload}>{t('staff.refresh')}</button>
    </div>
    {(board.failed||error) && <p role="alert" className="text-red-800">{label('error')}</p>}
    {!team && !rows.length && !board.failed && <p>{label('empty')}</p>}
    {team && !closed && <details>
      <summary className="cursor-pointer font-semibold text-teal-800">{label('new')}</summary>
      <form className="mt-2 grid gap-2" onSubmit={e=>{e.preventDefault();void save(e.currentTarget);}}>
        <label>{label('work')}<input className={field+' block w-full'} name="title" required minLength={3} maxLength={240}/></label>
        {owners()}
        <label>{label('deadline')} <input type="datetime-local" className={field} name="deadline" required/></label>
        {rows.some(r=>r.status!=='completed') && <fieldset>
          <legend>{label('depends')}</legend>
          {rows.filter(r=>r.status!=='completed').map(r=><label className="block" key={r.id}>
            <input type="checkbox" name="needs" value={r.id}/> #{r.id} · {r.title}
          </label>)}
        </fieldset>}
        <button className={button} disabled={busy}>{label('new')}</button>
      </form>
    </details>}
    {rows.map(r=>{
      const action = actions[r.id]||'';
      const done = r.status==='completed';
      return <article key={r.id} className="space-y-2 break-words border-t border-slate-200 pt-3">
        <p className="font-semibold text-teal-800">
          {label('step')} {r.sequence ?? 1}
          {r.primary != null && <span> · {label(r.primary ? 'lead' : 'support')}</span>}
          {!!r.prerequisites?.length && <span> · {label('after')} {r.prerequisites.map(id=>'#'+id).join(', ')}</span>}
        </p>
        <p><strong>{!cid && r.cid+' · '}#{r.id} {r.title}</strong> · {departments[r.department]||r.department} · {r.employee}</p>
        <p className={r.status==='blocked'?'text-amber-800':'text-teal-800'}>
          {label(r.status)} {r.waiting.map(id=>'#'+id).join(', ')} · {label('deadline')} {new Date(r.deadline).toLocaleString(i18n.language)}
        </p>
        {r.escalated && <p role="alert" className="rounded-lg bg-amber-50 p-2 text-amber-900">{label('alert')}</p>}
        {!closed && !done && (team || (!r.escalated && !r.waiting.length)) &&
          <form key={r.revision} className="grid gap-2" onSubmit={e=>{e.preventDefault();void save(e.currentTarget,r);}}>
            <select aria-label={label('action')} className={field} name="action" value={action} required
              onChange={e=>setActions({...actions,[r.id]:e.target.value})}>
              <option value="">{label('action')}</option>
              {(r.escalated?['retain']:[
                ...(r.status==='ready' && !r.waiting.length?['start']:[]),...(!r.waiting.length?['complete']:[]),...(team?['transfer']:[])
              ]).map(k=><option key={k} value={k}>{label(k)}</option>)}
            </select>
            {action==='transfer' && owners(r.employee)}
            {action && <>
              <input className={field} required name="note" minLength={3} maxLength={500} aria-label={label('note')} placeholder={label('note')}/>
              <button className={button} disabled={busy}>{label(action)}</button>
            </>}
          </form>}
        {team && <details><summary className="cursor-pointer underline">{label('history')}</summary>
          {r.history.map((e,i)=><p key={i} className="my-2">
            {new Date(e.at).toLocaleString(i18n.language)} · {e.actor==='SYSTEM'?t('staff.system'):e.actor} · {label(e.action)} → {departments[e.department]} ({e.employee}) {e.note}
          </p>)}
        </details>}
      </article>;
    })}
    {team && rows.some(r=>r.status!=='completed') && <p>{label('required')}</p>}
  </section>;
}
