import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { MapPin, LocateFixed, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { Map as LeafletMap, LatLng } from 'leaflet';
import type { LanguageCode } from '../types/common';
import { apiFetch, ApiError } from '../services/apiClient';

type Point = { lat:number; lon:number };
type Props = { language:LanguageCode; onApply:(address:string,point?:Point)=>void };
const outline = 'rounded-lg border border-teal-700 px-3 py-2 text-sm font-semibold text-teal-800 disabled:opacity-50';
const primary = 'rounded-lg bg-[#0D7A6F] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50';

export function AddressPicker({language,onApply}:Props) {
  const {t}=useTranslation(undefined,{lng:language});
  const [open,setOpen]=useState(false);
  return <>
    <button type="button" className="mt-2 inline-flex items-center gap-1 text-sm font-semibold text-teal-800 underline"
      onClick={()=>setOpen(true)}><MapPin size={16}/>{t('mapPicker.open')}</button>
    {open && createPortal(<PickerDialog language={language} onApply={onApply} close={()=>setOpen(false)}/>,document.body)}
  </>;
}

function PickerDialog({language,onApply,close}:Props & {close:()=>void}) {
  const {t}=useTranslation(undefined,{lng:language});
  const label=(key:string)=>t('mapPicker.'+key);
  const dialog=useRef<HTMLDialogElement>(null);
  const host=useRef<HTMLDivElement>(null);
  const map=useRef<LeafletMap|null>(null);
  const select=useRef<(p:LatLng)=>void>(()=>{});
  const generation=useRef(0);
  const [point,setPoint]=useState<Point>();
  const [ready,setReady]=useState(false);
  const [tileError,setTileError]=useState(false);
  const [busy,setBusy]=useState('');
  const [error,setError]=useState('');
  const [address,setAddress]=useState<string|null>(null);

  useEffect(()=>{
    const frame=dialog.current!;
    frame.showModal();
    let active=true;
    Promise.all([import('leaflet'),import('leaflet/dist/leaflet.css')]).then(([L])=>{
      if(!active) return;
      const m=L.map(host.current!,{scrollWheelZoom:false}).setView([19.1383,77.321],13);
      map.current=m;
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{
        attribution:'&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors',
        maxZoom:19,referrerPolicy:'origin'
      }).on('tileerror',()=>setTileError(true)).on('tileload',()=>setTileError(false)).addTo(m);
      const icon=L.divIcon({className:'',iconSize:[26,26],iconAnchor:[13,26],
        html:'<div style="height:26px;width:26px;background:#0d7a6f;border:3px solid white;box-shadow:0 2px 6px #334155;border-radius:50% 50% 0;transform:rotate(45deg)"></div>'});
      const marker=L.marker(m.getCenter(),{icon,draggable:true});
      select.current=p=>{
        generation.current++;
        marker.setLatLng(p).addTo(m);
        setPoint({lat:Number(p.lat.toFixed(4)),lon:Number(p.wrap().lng.toFixed(4))});
        setBusy('');setError('');setAddress(null);
      };
      marker.on('dragend',()=>select.current(marker.getLatLng()));
      m.on('click',e=>select.current(e.latlng));
      setReady(true);
    }).catch(()=>{if(active)setTileError(true);});
    return ()=>{
      active=false;
      generation.current++;
      map.current?.remove();
      map.current=null;
      frame.close();
    };
  },[]);

  function locate(){
    const token=++generation.current;
    setBusy('locating');setError('');
    const fail=()=>{
      if(token===generation.current){setError('gpsError');setBusy('');}
    };
    if(!navigator.geolocation) return fail();
    navigator.geolocation.getCurrentPosition(({coords})=>{
      if(token!==generation.current || !map.current) return;
      map.current.setView([coords.latitude,coords.longitude],17,{animate:false});
      select.current(map.current.getCenter());
    },fail,{timeout:10000,enableHighAccuracy:true});
  }

  async function lookup(){
    if(!point || busy) return;
    const token=++generation.current;
    setBusy('looking');setError('');
    try{
      const result=await apiFetch<{address:string}>('/api/maps/address',{
        method:'POST',body:JSON.stringify({...point,language})
      });
      if(token===generation.current) setAddress(result.address);
    }catch(e){
      if(token===generation.current) setError(e instanceof ApiError && e.status===429?'wait':'lookupError');
    }finally{
      if(token===generation.current) setBusy('');
    }
  }

  return <dialog ref={dialog} onCancel={close} aria-label={label('title')} translate="no"
    className="m-auto max-h-[92dvh] w-[94vw] max-w-xl space-y-3 overflow-y-auto rounded-2xl bg-white p-4 text-sm text-[#0F2942] shadow-xl backdrop:bg-slate-900/50">
    <div className="flex items-center justify-between">
      <h2 className="text-lg font-bold">{label('title')}</h2>
      <button type="button" aria-label={label('cancel')} onClick={close}><X/></button>
    </div>
    <p>{label('hint')}</p>
    <div ref={host} className="isolate h-[32dvh] min-h-48 rounded-xl"/>
    {tileError && <p role="alert">{label('mapError')}</p>}
    <div className="flex flex-wrap gap-2">
      <button type="button" className={outline} disabled={!ready||!!busy} onClick={locate}>
        <LocateFixed className="mr-1 inline" size={16}/>{label(busy==='locating'?'locating':'gps')}
      </button>
      <button type="button" className={outline} disabled={!ready} onClick={()=>select.current(map.current!.getCenter())}>{label('centre')}</button>
    </div>
    {point && <p role="status">{label('point')} · {point.lat}, {point.lon}</p>}
    <p className="text-xs text-slate-600">{label('privacy')}</p>
    {error && <p role="alert" className="text-rose-700">{label(error)}</p>}
    {address!==null && <label className="block font-semibold">{label('edit')}
      <textarea className="mt-1 block w-full rounded-lg border border-slate-300 p-2 font-normal" rows={3}
        value={address} onChange={e=>setAddress(e.target.value)}/>
      {address.length>200 && <span role="alert">{label('length')}</span>}
    </label>}
    <div className="flex flex-wrap justify-end gap-2">
      <button type="button" className={outline} onClick={close}>{label('cancel')}</button>
      {address===null ? <button type="button" className={primary} disabled={!point||!!busy} onClick={lookup}>
        {label(busy==='looking'?'looking':'lookup')}
      </button> : <button type="button" className={primary} disabled={!!busy||address.trim().length<3||address.length>200}
        onClick={()=>{onApply(address.trim(),point ?? undefined);close();}}>{label('use')}</button>}
    </div>
  </dialog>;
}
