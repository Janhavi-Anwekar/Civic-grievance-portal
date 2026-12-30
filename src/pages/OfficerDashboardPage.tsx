import { DemoHistoryPanel } from '../components/DemoHistoryPanel';
import { HistoricalSuggestions } from '../components/HistoricalSuggestions';
import { useResolutions } from '../services/useResolutions';
import { ResolutionHistory } from '../components/ResolutionReview';
import React, { useMemo, useState, useEffect, useRef } from 'react';
import { CheckCircle2, Forward, UserCheck } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import {
  EmptyState,
  ErrorState,
  LoadingState,
  SuccessBanner,
} from '../components/CommonStates';
import { StatusBadge, UrgencyBadge } from '../components/StatusBadge';
import { useApp } from '../context/AppContext';
import { DEPARTMENTS } from '../mock-data/departments';
import { Escalations } from '../components/Escalations';
import { IncidentPanel } from '../components/IncidentPanel';
import { Hotspot, HotspotDemo } from '../components/Hotspot';
import { Tasks, useTasks } from '../components/Tasks';
import { History, EvidencePanel } from '../components/StaffTools';
import { ApiError, apiFetch } from '../services/apiClient';
import type { ComplaintStatus } from '../types/complaint';

type DuplicatePreview = {
  primaryUpdatedAt:string;
  items:{id:string; updatedAt:string; submittedAt:string; unassigned:boolean}[];
};

const OFFICER_STATUS_OPTIONS: ComplaintStatus[] = [
  'under_review',
  'assigned',
  'in_progress',
  'awaiting_citizen',
  'resolved',
  'closed',
  'rejected',
];

export const OfficerDashboardPage: React.FC = () => {
  const { t } = useTranslation();
  const { user, authLoading, staffSessionEnded, language, complaints, refreshComplaints, updateComplaintStatus } = useApp();

  const [selectedId, setSelectedId] = useState<string>(complaints[0]?.id ?? '');
  const [draft, setDraft] = useState<{id:string; note:string; status:ComplaintStatus}>();
  const [toast, setToast] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [saving, setSaving] = useState(false);

  const assignedDepartment = useMemo(
    () => DEPARTMENTS.find((d) => d.id === user?.departmentId),
    [user?.departmentId]
  );

  const [employee, setEmployee] = useState('');
  const [level,setLevel] = useState<number>();
  const [filter, setFilter] = useState('all');
  const [revision, setRevision] = useState(0);
  const resolutions = useResolutions(revision);
  const board = useTasks(revision, user?.role==='officer');
  const refresh = useRef(refreshComplaints);
  useEffect(() => { refresh.current = refreshComplaints; }, [refreshComplaints]);
  useEffect(() => {
    if (user?.role !== 'officer') return;
    let active=true;
    const loadRank=()=>apiFetch<{employee:string;level:number}>('/api/staff/activity')
      .then(r=>{if(active){setEmployee(r.employee);setLevel(r.level);}})
      .catch(()=>{if(active)setErrorMsg(t('staff.error'));});
    void loadRank();
    const timer = window.setInterval(() => { void refresh.current(); void loadRank(); }, 30000);
    return () => { active=false;window.clearInterval(timer); };
  }, [user?.id, user?.role, t, revision]);
  const open = (status: string) => !['closed','resolved','rejected'].includes(status);
  const escalated = level===1 || level===2;
  const mine = complaints.filter(c => c.assignedEmployee === employee);
  const scoped = level===0 ? complaints : escalated ? mine : [];
  const inbox = scoped.filter(c => open(c.status) && (escalated || !c.assignedEmployee || c.assignedEmployee===employee));
  const groups = { all: scoped, inbox, mine, pending: scoped.filter(c => c.transferRequested) };
  const visible = groups[filter as keyof typeof groups];
  const selectedComplaint = visible.find(c => c.id === selectedId) ?? visible[0] ?? null;
  const owned = selectedComplaint?.assignedEmployee === employee;
  const draftId = selectedComplaint?.id ?? '';
  const note = draft?.id === draftId ? draft.note : '';
  const newStatus = draft?.id === draftId ? draft.status : 'in_progress';
  const [duplicates,setDuplicates] = useState<DuplicatePreview>();
  const [confirmed,setConfirmed] = useState<string[]>([]);
  const [previewFailed,setPreviewFailed] = useState(false);
  const [retry,setRetry] = useState(0);
  const groupId = owned && selectedComplaint && open(selectedComplaint.status) && !selectedComplaint.transferRequested
    && ['resolved','closed'].includes(newStatus) ? selectedComplaint.id : '';
  useEffect(()=>{
    let active=true;
    setDuplicates(undefined); setConfirmed([]); setPreviewFailed(false);
    if(groupId) apiFetch<DuplicatePreview>('/api/staff/cases/'+groupId+'/duplicates')
      .then(result=>{if(active)setDuplicates(result);})
      .catch(()=>{if(active)setPreviewFailed(true);});
    return ()=>{active=false;};
  },[groupId,retry]);
  const [seen, setSeen] = useState<string[]>([]);
  const alerts = scoped.filter(c => open(c.status) && (!c.assignedEmployee || c.assignedEmployee === employee)
    && !seen.includes(c.id + c.lastUpdatedAt));

  const claim = async () => {
    if (!selectedComplaint || saving) return;
    setSaving(true);
    setErrorMsg('');
    try {
      await apiFetch('/api/staff/cases/' + selectedComplaint.id + '/claim', {method:'POST'});
      setFilter('mine');
      setSelectedId(selectedComplaint.id);
      setRevision(n => n+1);
    } catch { setErrorMsg(t('staff.error')); }
    finally { await refreshComplaints(); setSaving(false); }
  };

  if (authLoading) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-12 sm:px-6">
        <LoadingState />
      </div>
    );
  }

  if (!user || user.role !== 'officer') {
    return (
      <div className="mx-auto max-w-2xl px-4 py-12 sm:px-6">
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-xs">
          <UserCheck className="mx-auto h-10 w-10 text-indigo-700" aria-hidden="true" />
          <h1 className="mt-3 text-xl font-bold text-[#0F2942]">
            {t('officer.title')}
          </h1>
          <p className="mt-2 text-sm text-slate-600">{t(staffSessionEnded ? 'staff.sessionEnded' : 'officer.authRequiredDesc')}</p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link
              to="/staff"
              className="rounded-xl bg-[#0F2942] px-5 py-2.5 text-sm font-semibold text-white"
            >
              {t('nav.login')}
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const handleSaveUpdate = async (forward = false) => {
    if (!selectedComplaint || saving) return;
    setSaving(true);
    setErrorMsg('');
    setToast('');
    try {
      if (!forward && ['resolved','closed'].includes(newStatus) && !note.trim()) {
        setErrorMsg(t('staff.remarks'));
        return;
      }
      if (!forward && groupId && duplicates && confirmed.length) {
        const selected=duplicates.items.filter(row=>confirmed.includes(row.id));
        if (!window.confirm(t('group.confirm')+'\n'+[groupId,...confirmed].join(', '))) return;
        await apiFetch('/api/staff/cases/'+groupId+'/resolve-group',{
          method:'POST',body:JSON.stringify({
            status:newStatus, resolutionDescription:note.trim(), primaryUpdatedAt:duplicates.primaryUpdatedAt,
            confirmed:Object.fromEntries(selected.map(row=>[row.id,row.updatedAt]))
          })
        });
        await refreshComplaints();
      } else {
        await updateComplaintStatus(
          selectedComplaint.id,
          forward ? 'under_review' : newStatus,
          note.trim() || undefined,
          forward
        );
      }
      setDraft(undefined);
      setRevision(n => n+1);
      setToast(!forward && groupId && confirmed.length ? t('group.saved',{count:confirmed.length+1}) : t('officer.updatedToast'));
    } catch (err) {
      if (err instanceof ApiError) {
        if(err.message==='DEADLINE_PASSED'){
          setErrorMsg(t('sla.deadline'));return;
        }
        if(err.message==='DUPLICATES_CHANGED'){
          setErrorMsg(t('group.changed'));setRetry(n=>n+1);return;
        }
        setErrorMsg(err.message==='TASKS_INCOMPLETE' ? t('tasks.required') : err.validationMessages.join(' | ') || err.message);
      } else {
        setErrorMsg(t('complaintForm.networkUnavailable'));
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#0F2942]">{t('officer.title')}</h1>
          <p className="mt-1 text-sm text-slate-600">{t('officer.subtitle')}</p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-[#0F2942]">
          {employee} {level!==undefined && <>· {t('sla.level'+level)}</>} · {assignedDepartment?.name[language] ?? t('staff.women')}
        </div>
      </div>

      <div className="my-4 space-y-3">
        <div className="flex flex-wrap gap-2" aria-live="polite">
          {Object.entries(groups).filter(([name])=>!escalated || name!=='mine' || filter==='mine').map(([name,items]) => <button type="button" key={name}
            className={filter===name ? 'rounded-lg bg-[#0D7A6F] p-3 text-sm text-white' : 'rounded-lg border border-slate-200 bg-white p-3 text-sm'}
            onClick={()=>setFilter(name)}>{t(escalated && name==='inbox'?'sla.inbox':'staff.'+name)} ({items.length})</button>)}
          <button className="p-2 text-sm underline" onClick={()=>{void refreshComplaints(); setRevision(v=>v+1);}}>{t('staff.refresh')}</button>
        </div>
        {alerts.length > 0 && <div role="status" className="rounded-lg bg-teal-50 p-3 text-sm">
          {t('staff.newCases')} ({alerts.length}) · {alerts.slice(0,3).map(c=>c.id).join(', ')}
          <button className="ml-2 underline" onClick={()=>setSeen(complaints.map(c=>c.id+c.lastUpdatedAt))}>{t('staff.close')}</button>
        </div>}
        <Escalations revision={revision}/>
        <HotspotDemo/>
        <Tasks board={board}/>
        <History revision={revision}/>
        {resolutions.failed && <p role="alert">{t('staff.error')}</p>}
      </div>
      {toast && (
        <div className="mt-4">
          <SuccessBanner message={toast} />
        </div>
      )}
      {errorMsg && (
        <div className="mt-4">
          <ErrorState message={errorMsg} />
        </div>
      )}

      <div className="mt-6 grid gap-6 lg:grid-cols-12">
        <div className="space-y-3 lg:col-span-5">
          <h2 className="text-sm font-bold uppercase tracking-wide text-slate-500">
            {t('officer.assignedQueue')} ({visible.length})
          </h2>

          {visible.length === 0 ? (
            <EmptyState title={t('common.emptyTitle')} />
          ) : (
            visible.map((c) => {
              const isSelected = selectedComplaint?.id === c.id;
              const dept = DEPARTMENTS.find((d) => d.id === c.departmentId);
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => {
                    setSelectedId(c.id);
                    setToast('');
                    setErrorMsg('');
                  }}
                  className={`block w-full rounded-xl border p-4 text-left transition ${
                    isSelected
                      ? 'border-[#0D7A6F] bg-[#E6F4F2]/50 shadow-xs'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-bold text-[#0F2942]">
                      {c.id}
                    </span>
                    <StatusBadge status={c.status} />
                  </div>
                  <p className="mt-2 text-sm font-bold text-slate-900">
                    {c.localizedTitle?.[language] ?? c.title}
                  </p>
                  <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500">
                    <span>{dept?.name[language] ?? t('staff.women')}</span>
                    <UrgencyBadge urgency={c.urgency} />
                  </div>
                </button>
              );
            })
          )}
        </div>

        <div className="lg:col-span-7">
          {!selectedComplaint ? (
            <EmptyState title={t('officer.selectPrompt')} />
          ) : (
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
                <div>
                  <span className="font-mono text-xs font-bold text-[#0D7A6F]">
                    {selectedComplaint.id}
                  </span>
                  <h2 className="mt-1 text-lg font-bold text-[#0F2942]">
                    {selectedComplaint.localizedTitle?.[language] ??
                      selectedComplaint.title}
                  </h2>
                </div>
                <StatusBadge status={selectedComplaint.status} />
              </div>

              <p className="mt-4 rounded-xl border border-slate-200 bg-[#F6F8FB] p-4 text-sm text-slate-800">
                {selectedComplaint.localizedDescription?.[language] ??
                  selectedComplaint.description}
              </p>

              <div className="mt-4 grid gap-3 text-xs sm:grid-cols-2">
                <div className="rounded-lg border border-slate-200 p-3">
                  <span className="font-semibold text-slate-500">
                    {t('complaintForm.complaintLocation')}
                  </span>
                  <p className="mt-1 text-slate-800">
                    {selectedComplaint.location.address}
                  </p>
                </div>
                <div className="rounded-lg border border-slate-200 p-3">
                  <span className="font-semibold text-slate-500">
                    {t('complaintForm.citizenSection')}
                  </span>
                  <p className="mt-1 text-slate-800">
                    {selectedComplaint.citizenSnapshot.fullName}
                  </p>
                </div>
              </div>

              <p className="mt-4 text-sm">{selectedComplaint.assignedEmployee || t('common.notAssigned')} · {selectedComplaint.category[language]} · {selectedComplaint.subcategory[language]}</p>
              <p className="text-sm">{selectedComplaint.officerNotes}</p>
              {level===0 && !selectedComplaint.needsIntervention && !selectedComplaint.assignedEmployee && open(selectedComplaint.status) &&
                <button type="button" disabled={saving} onClick={claim} className="mt-4 rounded-lg bg-[#0D7A6F] px-4 py-2 text-white">{t('staff.claim')}</button>}
              {selectedComplaint.transferRequested && <p>{t('staff.pending')}</p>}
              {owned && <Link className="mt-2 inline-block text-sm font-semibold text-teal-800 underline"
                to={'/profile/complaints/' + encodeURIComponent(selectedComplaint.id)}>View complaint details</Link>}
              {owned && !selectedComplaint.transferRequested &&
                <IncidentPanel key={`incident:${selectedComplaint.id}`} cid={selectedComplaint.id} onChange={()=>setRetry(n=>n+1)}/>}
              {owned && open(selectedComplaint.status) && !selectedComplaint.transferRequested && (
                <>
                <Hotspot key={[user.id,selectedComplaint.id,language,selectedComplaint.lastUpdatedAt,revision].join(':')} cid={selectedComplaint.id}/>
                <DemoHistoryPanel key={[user.id, selectedComplaint.id, selectedComplaint.categoryId,
                  selectedComplaint.departmentId, selectedComplaint.status, revision].join(':')} cid={selectedComplaint.id} />
                <HistoricalSuggestions key={[user.id, selectedComplaint.id, selectedComplaint.categoryId,
                  selectedComplaint.departmentId, selectedComplaint.status].join(':')} cid={selectedComplaint.id} />
                </>
              )}
              {owned && <ResolutionHistory history={resolutions} cid={selectedComplaint.id}/>}
              {owned && <EvidencePanel key={selectedComplaint.id} item={selectedComplaint}/>}
              {owned && !selectedComplaint.transferRequested && (
              <div className="mt-6 space-y-4 border-t border-slate-100 pt-5">
                <div>
                  <label
                    htmlFor="officer-status"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    {t('officer.updateStatus')}
                  </label>
                  <select
                    id="officer-status"
                    value={newStatus}
                    onChange={(e) => setDraft({id:draftId,note,status:e.target.value as ComplaintStatus})}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm"
                  >
                    {OFFICER_STATUS_OPTIONS.map((st) => (
                      <option key={st} value={st}>
                        {t(`status.${st}`)}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="officer-note"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    {t(['resolved','closed'].includes(newStatus) ? 'resolution.details' : 'officer.resolutionNoteLabel')}
                  </label>
                  <textarea
                    id="officer-note" maxLength={1500}
                    rows={3}
                    value={note}
                    onChange={(e) => setDraft({id:draftId,status:newStatus,note:e.target.value})}
                    placeholder={t('officer.resolutionNotePlaceholder')}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm"
                  />
                </div>

                {groupId && !duplicates && <p role="status">{previewFailed ? t('group.failed') : t('hotspot.loading')}
                  {previewFailed && <button type="button" className="ml-2 underline" onClick={()=>setRetry(n=>n+1)}>{t('staff.refresh')}</button>}
                </p>}
                {groupId && !!duplicates?.items.length && <fieldset className="space-y-2 rounded-lg border border-teal-200 p-3 text-sm">
                  <legend className="font-semibold">{t('group.title')}</legend>
                  <p>{t('group.hint')}</p>
                  {duplicates.items.map(row=>{
                    const other=complaints.find(c=>c.id===row.id);
                    if(!other)return null;
                    return <label key={row.id} className="flex items-start gap-2 border-t border-slate-200 pt-2">
                      <input type="checkbox" className="mt-1" checked={confirmed.includes(row.id)}
                        disabled={saving || (!confirmed.includes(row.id) && confirmed.length>=30)}
                        onChange={e=>setConfirmed(e.target.checked?[...confirmed,row.id]:confirmed.filter(id=>id!==row.id))}/>
                      <span className="min-w-0 break-words">
                        <strong>{row.id}</strong> · {new Date(row.submittedAt).toLocaleString(language)}
                        {row.unassigned && <span className="block text-teal-800">{t('group.claim')}</span>}
                        <span className="block">{other.description}</span>
                      </span>
                    </label>;
                  })}
                </fieldset>}
                <div className="flex flex-wrap gap-3">
                  <button
                    type="button"
                    disabled={saving || (!!groupId && !duplicates && !previewFailed)}
                    onClick={() => handleSaveUpdate(false)}
                    className="inline-flex items-center gap-2 rounded-xl bg-[#0D7A6F] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#095d54] disabled:opacity-60"
                  >
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                    {groupId && confirmed.length ? t('group.submit',{count:confirmed.length+1}) :
                        t(['resolved','closed'].includes(newStatus) ? 'resolution.submit' : 'officer.saveUpdate')}
                  </button>

                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => handleSaveUpdate(true)}
                    className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-[#0F2942] hover:bg-slate-50 disabled:opacity-60"
                  >
                    <Forward className="h-4 w-4" aria-hidden="true" />
                    {t('staff.request')}
                  </button>
                </div>
              </div>)}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
