import {useEffect,useState} from 'react';
import {useTranslation} from 'react-i18next';
import {Link} from 'react-router-dom';
import {apiFetch} from '../services/apiClient';

export type Check = {id:number;due:string;reminded?:string;attention:boolean;answer?:string};
const box='my-3 space-y-2 rounded-xl border border-teal-200 bg-teal-50 p-4 text-sm';
const btn='rounded-lg bg-teal-700 px-3 py-2 text-white disabled:opacity-50';

export function Notice({row}:{row:Check}){
  const {t,i18n}=useTranslation();
  return row.answer ? <p>{t('continuity.reply')} · {t('continuity.'+row.answer)}</p> :
    <div>
      <strong>{t('continuity.question')}</strong>
      <p>{t(row.reminded?'continuity.reminder':'continuity.due')} · {new Date(row.reminded||row.due).toLocaleString(i18n.language)}</p>
      {row.attention && <p className="font-bold text-red-800">{t('continuity.attention')}</p>}
    </div>;
}

export function ReminderInbox(){
  const [rows,setRows]=useState<{cid:string;check:Check}[]>([]);
  useEffect(()=>{
    let active=true;
    const load=()=>apiFetch<typeof rows>('/api/followups/inbox')
      .then(data=>{if(active)setRows(data);}).catch(()=>{if(active)setRows([]);});
    void load();
    const timer=window.setInterval(load,30000);
    return ()=>{active=false;window.clearInterval(timer);};
  },[]);
  return <>{rows.map(r=><Link className={'block '+box} key={r.cid} to={'/profile/complaints/'+r.cid}>
    <strong className="underline">{r.cid}</strong><Notice row={r.check}/>
  </Link>)}</>;
}

export function CitizenCheck({cid,mobile}:{cid:string;mobile?:string}){
  const {t}=useTranslation();
  const [row,setRow]=useState<Check|null>(null);
  const [answer,choose]=useState('');
  const [code,type]=useState('');
  const [sent,mark]=useState(false);
  const [busy,lock]=useState(false);
  const [failed,error]=useState(false);
  const path='/api/followups/';
  useEffect(()=>{
    let active=true;
    const load=()=>apiFetch<Check|null>(path+(mobile?'track':cid),mobile?{method:'POST',
      body:JSON.stringify({complaintId:cid,mobileNumber:mobile})}:{}).then(data=>{
        if(active){setRow(data);error(false);}
      }).catch(()=>{if(active) error(true);});
    void load();
    const timer=!mobile?window.setInterval(load,30000):undefined;
    return ()=>{active=false;window.clearInterval(timer);};
  },[cid,mobile]);
  async function send(request:boolean){
    if(!row || busy) return;
    lock(true);error(false);
    const base=mobile?{complaintId:cid,mobileNumber:mobile,id:row.id}:{id:row.id};
    try{
      const result=await apiFetch<Check>(path+(mobile?(request?'otp':'confirm'):cid+'/reply'),
        {method:'POST',body:JSON.stringify(request?base:{...base,answer,...(mobile?{otp:code}:{})})});
      if(request) mark(true);
      else setRow(result);
    }catch{error(true);}finally{lock(false);}
  }
  if(!row) return failed?<p role="alert">{t('continuity.failed')}</p>:null;
  return <section className={box}>
    <Notice row={row}/>
    {!row.answer && <div className="flex flex-wrap gap-2">
      {['persists','improved','fixed'].map(a=><label key={a}>
        <input type="radio" name="condition" checked={answer===a} onChange={()=>choose(a)}/> {t('continuity.'+a)}
      </label>)}
      {sent && <input className="border p-2" placeholder={t('sla.code')} value={code} inputMode="numeric" maxLength={6} onChange={e=>type(e.target.value)}/>}
      <button type="button" className={btn} disabled={!answer||busy||(sent&&code.length!==6)} onClick={()=>send(!!mobile&&!sent)}>
        {t(mobile&&!sent?'sla.send':'continuity.send')}
      </button>
      {sent && <button type="button" disabled={busy} onClick={()=>send(true)}>{t('sla.resend')}</button>}
    </div>}
    {failed && <p role="alert">{t('continuity.failed')}</p>}
  </section>;
}

export function SilenceDemo(){
  const {t,i18n}=useTranslation();
  const [hours,set]=useState(0);
  const [urgent,toggle]=useState(true);
  const [demo,show]=useState<{now:string;status:string;followup:Check}>();
  const [failed,error]=useState(false);
  useEffect(()=>{
    let active=true;show(undefined);error(false);
    apiFetch<typeof demo>('/api/followups/demo/'+hours+'?urgent='+urgent)
      .then(d=>{if(active)show(d);}).catch(()=>{if(active)error(true);});
    return ()=>{active=false;};
  },[hours,urgent]);
  return <section className={box}>
    <strong>{t('continuity.demo')}</strong>
    <p>{t('sla.safe')}</p>
    <label><input type="checkbox" checked={urgent} onChange={e=>{toggle(e.target.checked);set(0);}}/> {t('continuity.urgent')}</label>
    {demo && <div role="status">
      <p>{t('sla.clock')} {new Date(demo.now).toLocaleString(i18n.language)} · {t('status.'+demo.status)}</p>
      <Notice row={demo.followup}/>
    </div>}
    {failed && <p>{t('staff.error')}</p>}
    <div className="flex gap-2">
      {[4,24].map(n=><button type="button" key={n} className={btn} disabled={hours+n>720} onClick={()=>set(hours+n)}>+{n} {t('continuity.hours')}</button>)}
      <button type="button" onClick={()=>set(0)}>{t('sla.reset')}</button>
    </div>
  </section>;
}
