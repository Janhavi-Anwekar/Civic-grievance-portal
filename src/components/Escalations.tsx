import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { apiFetch, ApiError } from '../services/apiClient';

const box='my-4 space-y-3 rounded-xl border border-slate-200 bg-white p-4 text-sm text-[#0F2942]';
const button='rounded-lg bg-[#0D7A6F] px-3 py-2 font-semibold text-white disabled:opacity-50';
const field='block w-full rounded-lg border border-slate-300 p-2';
type Event = {cause:string; at:string; previous?:number; level?:number; owner?:string;
  priorOwner?:string; before?:string; due?:string; reason?:string; intervention?:boolean};
import {Notice,SilenceDemo,type Check} from './CitizenCheck';
type Entry = {cid:string; followup?:Check; now?:string; level:number; owner?:string; created:string;
  due?:string; intervention:boolean; active:boolean; events:Event[]};

function Timeline({item}:{item:Entry}) {
  const {t,i18n}=useTranslation();
  const label=(k:string)=>t('sla.'+k);
  const date=(v:string)=>new Date(v).toLocaleString(i18n.language);
  const age=Math.max(0,Math.floor(((item.now?Date.parse(item.now):Date.now())-Date.parse(item.created))/86400000));
  return <div className="space-y-2">
    <p><strong>{item.cid}</strong> · {label('created')} {date(item.created)} · {label('days')} {age}</p>
    {item.now && <p className="font-semibold text-teal-800">{label('clock')} {date(item.now)}</p>}
    {item.active && item.intervention && <p role="alert" className="bg-amber-50 p-2 font-bold text-amber-900">{label('intervention')}</p>}
    <ol className="space-y-3 border-l-2 border-teal-600 pl-3">
      {item.events.map((e,i)=><li key={i} className="space-y-1 break-words">
        <strong>{label(e.cause)}</strong> · {date(e.at)}
        {e.level!==undefined && <p>
          {e.previous!==undefined && <>{label('level'+e.previous)} {e.priorOwner} → </>}
          {e.intervention?label('admin'):label('level'+e.level)} {e.owner}
        </p>}
        {e.reason && <p>{e.reason}</p>}
        {item.now && e.cause==='dispute' && <p>{label('example')}</p>}
        {e.before && <p>{label('before')} {date(e.before)}</p>}
        {e.due && <p>{label('due')} {date(e.due)}</p>}
      </li>)}
    </ol>
  </div>;
}

export function Escalations({revision,admin=false,followupsOnly=false}:{revision:number;admin?:boolean;followupsOnly?:boolean}) {
  const {t}=useTranslation();
  const label=(k:string)=>t('sla.'+k);
  const [rows,setRows]=useState<Entry[]>([]);
  const [failed,setFailed]=useState(false);
  const [step,setStep]=useState(-1);
  const [demo,setDemo]=useState<Entry>();
  const [busy,setBusy]=useState(false);
  const [demoError,setDemoError]=useState(false);
  const [refresh,reload]=useState(0);
  const path='/api/staff/escalations';
  useEffect(()=>{
    let active=true;
    const load=()=>apiFetch<Entry[]>(path).then(data=>{
      if(active){setRows(data);setFailed(false);}
    }).catch(()=>{if(active)setFailed(true);});
    void load();
    const timer=window.setInterval(load,30000);
    return ()=>{active=false;window.clearInterval(timer);};
  },[revision,refresh]);
  async function simulate(n:number){
    setBusy(true);setDemoError(false);
    try{setDemo(await apiFetch<Entry>(path+'/demo/'+n));setStep(n);}
    catch{setDemoError(true);}
    finally{setBusy(false);}
  }
  const alerts=rows.filter(r=>r.active && (r.intervention || r.level>0));
  return <section className={box} translate="no">
    <div className="flex flex-wrap justify-between gap-2"><strong>{followupsOnly?t('admin.workspace.followups'):label('title')}</strong>
      <button className="underline" onClick={()=>reload(n=>n+1)}>{t('staff.refresh')}</button>
    </div>
    {failed && <p role="alert">{t('staff.error')}</p>}
    {followupsOnly && <SilenceDemo/>}
    {followupsOnly && !failed && !rows.some(r=>r.active && r.followup) && <p>{t('admin.workspace.noFollowups')}</p>}
    {(!admin||followupsOnly) && rows.map(r=>r.active && r.followup && <div className="rounded-lg bg-amber-50 p-3" key={r.cid}>
      <strong>{r.cid}</strong><Notice row={r.followup}/>
    </div>)}
    {!followupsOnly && <>
    {alerts.length>0 && <div className="rounded-lg bg-amber-50 p-3 text-amber-900" role="status">
      <strong>{label('attention')}</strong>
      {alerts.map(r=><p key={r.cid}>{r.cid} · {r.intervention?label('intervention'):label('level'+r.level)}
        {' '}{r.owner} {r.due && !r.intervention && new Date(r.due).toLocaleString()}</p>)}
    </div>}
    {admin && <div className="space-y-2 rounded-lg border border-teal-200 p-3">
      <strong>{label('demo')}</strong>
      <p>{label('safe')}</p>
      {demo && <Timeline item={demo}/>}
      {demoError && <p role="alert">{t('staff.error')}</p>}
      <div className="flex flex-wrap gap-3">
        {step<3 && <button type="button" disabled={busy} className={button} onClick={()=>simulate(step+1)}>
          {label(['start','simulate','miss1','miss2'][step+1])}
        </button>}
        {demo && <button type="button" className="underline" disabled={busy} onClick={()=>simulate(0)}>{label('reset')}</button>}
      </div>
    </div>}
    <details>
      <summary className="cursor-pointer font-semibold">{label('timeline')} ({rows.length})</summary>
      {rows.map(r=><details key={r.cid} className="mt-2 border-t border-slate-200 py-2">
        <summary className="cursor-pointer">{r.cid} · {label('level'+r.level)} {r.owner}
          {r.active && r.due && <> · {label('due')} {new Date(r.due).toLocaleString()}</>}</summary>
        <Timeline item={r}/>
      </details>)}
    </details>
    </>}
  </section>;
}

export function Dispute({cid,version,mobile,done}:{cid:string;version:string;mobile?:string;done:()=>void}) {
  const {t}=useTranslation();
  const label=(k:string)=>t('sla.'+k);
  const [reason,setReason]=useState('');
  const [code,setCode]=useState('');
  const [sent,setSent]=useState(false);
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  async function send(requestCode:boolean){
    if(busy)return;
    setBusy(true);setError('');
    const path=mobile?('dispute/'+(requestCode?'request-otp':'confirm')):cid+'/dispute';
    const fields=mobile?{complaintId:cid,mobileNumber:mobile,version}:{version};
    try {
      await apiFetch('/api/complaints/'+path,{method:'POST',body:JSON.stringify(
        requestCode?fields:{...fields,reason:reason.trim(),...(mobile?{otp:code}:{})})});
      if(requestCode){setSent(true);setCode('');}
      else done();
    } catch(err){setError(err instanceof ApiError && err.status===429?'wait':'error');}
    finally{setBusy(false);}
  }
  return <details className={box}>
    <summary className="cursor-pointer font-semibold text-teal-800">{label('challenge')}</summary>
    <form className="space-y-3" onSubmit={e=>{e.preventDefault();void send(!!mobile&&!sent);}}>
      <label>{label('reason')}
        <textarea className={field} required minLength={5} maxLength={600} value={reason}
          onChange={e=>setReason(e.target.value)}/>
      </label>
      {mobile && sent && <label>{label('code')}
        <input required className={field} inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}"
          maxLength={6} value={code} onChange={e=>setCode(e.target.value)}/>
      </label>}
      {error && <p role="alert" className="text-red-800">{label(error)}</p>}
      <button disabled={busy||reason.trim().length<5} className={button}>{label(mobile&&!sent?'send':'submit')}</button>
      {mobile && sent && <button type="button" className="ml-3 underline" disabled={busy} onClick={()=>send(true)}>{label('resend')}</button>}
    </form>
  </details>;
}
