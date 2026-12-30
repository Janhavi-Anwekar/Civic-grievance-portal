import {useEffect,useState} from 'react';
import {useTranslation} from 'react-i18next';
import {apiFetch} from '../services/apiClient';

type Evidence = {
  score?:number; semantic:number; method:string; geo:number; location:string;
  distanceM:number|null; temporal:number; minutes:number; basis:string; reference:string; sameAsset:boolean;
};
type Incident = {
  incident:string; state:string; revision:number; ids:string[]; candidate:string|null; candidateIds:string[];
  links?:{id:string; evidence:Evidence}[];
  area:string|null; start:string|null; department:string; category:string|null; description:string;
  active:boolean; evidence:Evidence;
  history:{at:string; action:string; incident:string; evidence:Evidence}[];
};

export function IncidentPanel({cid,onChange}:{cid:string;onChange:()=>void}) {
  const {t,i18n}=useTranslation();
  const [data,setData]=useState<Incident>();
  const [tick,refresh]=useState(0);
  const [failed,fail]=useState(false);
  const [busy,setBusy]=useState(false);
  const path='/api/staff/cases/'+encodeURIComponent(cid)+'/incident';
  const label=(key:string)=>t('incident.'+key,{defaultValue:key});
  const date=(s:string)=>new Date(s).toLocaleString(i18n.language);
  const percent=(n:number)=>Math.round(n*100)+'%';
  useEffect(()=>{
    let active=true;
    let timer:number|undefined;
    apiFetch<Incident>(path).then(row=>{
      if(!active)return;
      setData(row);
      if(row.state==='pending' && tick<4) timer=window.setTimeout(()=>refresh(v=>v+1),3000);
    }).catch(()=>{if(active)fail(true);});
    return ()=>{active=false;window.clearTimeout(timer);};
  },[path,tick]);
  const reload=()=>{fail(false);refresh(v=>v+1);};
  async function decide(action:string){
    if(!data||busy||!window.confirm(label(action)+'?'))return;
    setBusy(true);
    try {
      const {incident,candidate,revision}=data;
      await apiFetch(path,{method:'POST',body:JSON.stringify({action,incident,candidate,revision})});
      onChange();reload();
    } catch {fail(true);} finally {setBusy(false);}
  }
  function evidence(e:Evidence){
    if(e.score==null)return null;
    return <div className="space-y-1 rounded-lg bg-slate-50 p-3">
      <strong>{label('score')} {percent(e.score)}</strong>
      <p>{label('semantic')} {percent(e.semantic)} · {label(e.method)}</p>
      <p>{label('geo')} {percent(e.geo)} · {label(e.location==='asset'?'utility':e.location)}
        {e.distanceM!=null && ' · '+e.distanceM+' m'} {e.sameAsset && label('sameAsset')}</p>
      <p>{label('time')} {percent(e.temporal)} · {e.minutes} {label('minutes')} · {label(e.basis)} / {label(e.reference)}</p>
    </div>;
  }
  const btn='rounded-lg bg-teal-800 px-3 py-2 font-semibold text-white disabled:opacity-60';
  if(failed)return <button type="button" className={btn} onClick={reload}>{label('error')}</button>;
  if(!data||data.state==='unavailable')return null;
  if(data.ids.length<2 && !(data.state==='review' && data.candidateIds.length))return null;
  return <section className="my-4 space-y-3 break-words rounded-xl border border-teal-200 bg-white p-4 text-sm text-slate-800">
    <div className="flex flex-wrap justify-between gap-2">
      <strong>{label('title')} · {data.ids.length} {label('reports')}</strong>
      <button type="button" disabled={busy} className="underline" onClick={reload}>{t('staff.refresh')}</button>
    </div>
    <p>{label(data.state==='separate'?'independent':data.state)} · {label(data.active?'active':'ended')}</p>
    <p className="font-mono text-xs">{data.incident}</p>
    <p>{data.department} · {data.category} {label(data.description||'')} {data.area}
      {data.start && ' · '+date(data.start)}</p>
    <details><summary className="cursor-pointer">{label('reports')}</summary><p>{data.ids.join(', ')}</p>
      {data.links?.filter(row=>row.id!==cid).map(row=><details key={row.id}>
        <summary className="cursor-pointer">{row.id} · {label('score')} {percent(row.evidence.score ?? 0)}</summary>
        {evidence(row.evidence)}
      </details>)}
    </details>
    {evidence(data.evidence)}
    {data.state==='review' && <p>{label('candidate')} · {data.candidate} · {data.candidateIds.join(', ')}</p>}
    <div className="flex flex-wrap gap-2">
      {(data.state==='review'?(data.candidateIds.length?['link','dismiss']:['dismiss']):data.ids.length>1?['separate']:[]).map(action=>
        <button key={action} type="button" disabled={busy} className={btn} onClick={()=>decide(action)}>{label(action)}</button>)}
    </div>
    <details><summary className="cursor-pointer">{label('history')}</summary>
      {data.history.map((row,i)=><div key={i} className="mt-2 text-xs">{date(row.at)} · {label(row.action==='separate'?'independent':row.action)} · {row.incident}{evidence(row.evidence)}</div>)}
    </details>
  </section>;
}
