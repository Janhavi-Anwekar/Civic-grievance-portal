import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { apiFetch } from '../services/apiClient';

type Reference = {
  nearby?:boolean; complaint_id:string; category_id:string; department_id:string; submitted_at:string; resolved_at:string|null;
};
type Finding = {
  classification:string; groups:Reference[][]; related:Reference[]; report_count:number;
  distinct_incident_count:number|null; fingerprint:string; decision?:string; demo?:boolean;
  truncated:boolean; pipe:boolean; unavailable?:boolean;
  explanation?:{summary:string; uncertainty:string; causes:{cause:string; supporting_complaint_ids:string[]}[];
    recommendations:string[]; status:string};
};

const button = 'rounded-lg border border-teal-700 bg-white px-3 py-2 text-sm font-semibold text-teal-800 disabled:opacity-50';
const card = 'my-3 rounded-xl border border-slate-200 bg-white p-4 text-sm text-[#0F2942] space-y-3';

function Evidence({item}: {item:Finding}) {
  const {t,i18n} = useTranslation();
  const label = (key:string)=>t('hotspot.'+key);
  const date = (value:string)=>new Date(value).toLocaleDateString(i18n.language,{day:'numeric',month:'short',year:'numeric'});
  const warning = ['recurring_problem','possible_hotspot'].includes(item.classification);
  const cite = (r:Reference)=><li key={r.complaint_id} className="break-words">
    {r.nearby && <span>{label('nearby')} · </span>}{r.complaint_id} · {date(r.submitted_at)} · {r.category_id} / {r.department_id}
    {r.resolved_at && <span className="block text-teal-800">{label('repair')} {date(r.resolved_at)}</span>}
  </li>;
  const ai = item.explanation;
  return <div className="space-y-2">
    <h4 className={'rounded-lg p-2 font-semibold '+(warning?'bg-amber-50 text-amber-900':'bg-teal-50 text-teal-900')}>
      {label(item.classification)}
    </h4>
    {item.report_count>0 && <>
      <p>{item.demo ? label('place') : label('site')}</p>
      <p>{label('reports')} {item.report_count} · {label('incidents')} {item.distinct_incident_count ?? '—'}</p>
      {item.groups.map((group,i)=><div className="border-l-2 border-teal-600 pl-3" key={i}>
        <strong>{label('group')} {i+1}</strong>
        <ul>{group.map(cite)}</ul>
      </div>)}
      {item.related.length>0 && <div><strong>{label('related')}</strong><ul>{item.related.map(cite)}</ul></div>}
    </>}
    <p>{label(item.truncated?'limit':warning?'repeat':item.classification+'Reason')}</p>
    {warning && <div className="space-y-1">
      <strong>{label('possible')}</strong>
      <p>{label(item.pipe?'pipe':'general')}</p>
      <p>{label('uncertain')}</p>
    </div>}
    {item.unavailable && <p role="status">{label('offline')}</p>}
    {ai && <div className="space-y-1 rounded-lg bg-slate-50 p-3">
      <strong>{label(ai.status==='unavailable'?'confirmed':ai.status==='fallback'?'fallback':'ai')}</strong>
      <p>{ai.summary}</p>
      {ai.causes.map((c,i)=><p key={i}>{c.cause} · {c.supporting_complaint_ids.join(', ')}</p>)}
      <p>{ai.uncertainty}</p>
      <ul className="list-disc pl-5">{ai.recommendations.map((s,i)=><li key={i}>{s}</li>)}</ul>
    </div>}
    {item.decision && <p className="font-semibold text-teal-800">{label('saved')} · {label(item.decision)}</p>}
  </div>;
}

export function HotspotDemo() {
  const {t}=useTranslation();
  const [items,setItems]=useState<Finding[]>();
  const [failed,setFailed]=useState(false);
  return <details className={card} onToggle={e=>{
    if(e.currentTarget.open && !items) apiFetch<Finding[]>('/api/staff/hotspots/demo')
      .then(data=>{setItems(data);setFailed(false);}).catch(()=>setFailed(true));
  }}>
    <summary className="cursor-pointer font-semibold">{t('hotspot.demo')}</summary>
    {failed && <p role="alert">{t('staff.error')}</p>}
    <div className="grid gap-4 md:grid-cols-2">{items?.map(item=><Evidence key={item.classification} item={item}/>)}</div>
  </details>;
}

export function Hotspot({cid}: {cid:string}) {
  const {t,i18n}=useTranslation();
  const [item,setItem]=useState<Finding>();
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState(false);
  const [revision,refresh]=useState(0);
  const path='/api/staff/cases/'+encodeURIComponent(cid)+'/hotspot';
  const language=i18n.language.split('-')[0];
  useEffect(()=>{
    let active=true;
    setItem(undefined);setError(false);
    apiFetch<Finding>(path).then(data=>{if(active)setItem(data);}).catch(()=>{if(active)setError(true);});
    return ()=>{active=false;};
  },[path,revision]);
  async function submit(decision?:string) {
    if(!item || busy) return;
    setBusy(true);
    try {
      const result=await apiFetch<Finding>(path+(decision?'/review':'/analyze?language='+language),{
        method:'POST',body:decision?JSON.stringify({fingerprint:item.fingerprint,decision}):undefined
      });
      setItem(result);
    } catch {setError(true);}
    finally {setBusy(false);}
  }
  return <section className={card} aria-busy={busy}>
    <div className="flex flex-wrap justify-between gap-2">
      <strong>{t('hotspot.title')}</strong>
      <button type="button" className="underline" disabled={busy} onClick={()=>refresh(n=>n+1)}>{t('staff.refresh')}</button>
    </div>
    {error ? <p role="alert">{t('hotspot.refresh')}</p> : !item ? <p>{t('hotspot.loading')}</p> : <>
      <Evidence item={item}/>
      <div className="flex flex-wrap gap-2">
        {item.report_count>1 && item.classification!=='insufficient_evidence' && !item.explanation &&
          <button type="button" className={button} disabled={busy} onClick={()=>submit()}>{t('hotspot.ask')}</button>}
        {!item.decision && ['recurring_problem','possible_hotspot'].includes(item.classification) &&
          ['inspect','dismiss'].map(key=><button type="button" className={button} disabled={busy} key={key}
            onClick={()=>submit(key)}>{t('hotspot.'+key)}</button>)}
      </div>
      {busy && <p role="status">{t('hotspot.loading')}</p>}
    </>}
  </section>;
}
