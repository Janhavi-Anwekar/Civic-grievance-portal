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
import { History, EvidencePanel } from '../components/StaffTools';
import { ApiError, apiFetch } from '../services/apiClient';
import type { ComplaintStatus } from '../types/complaint';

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
  const [filter, setFilter] = useState('all');
  const [revision, setRevision] = useState(0);
  const resolutions = useResolutions(revision);
  const refresh = useRef(refreshComplaints);
  useEffect(() => { refresh.current = refreshComplaints; }, [refreshComplaints]);
  useEffect(() => {
    if (user?.role !== 'officer') return;
    apiFetch<{employee:string}>('/api/staff/activity').then(r => setEmployee(r.employee))
      .catch(() => setErrorMsg(t('staff.error')));
    const timer = window.setInterval(() => { void refresh.current(); }, 30000);
    return () => window.clearInterval(timer);
  }, [user?.id, user?.role, t]);
  const open = (status: string) => !['closed','resolved','rejected'].includes(status);
  const inbox = complaints.filter(c => !c.assignedEmployee && open(c.status));
  const mine = complaints.filter(c => c.assignedEmployee === employee);
  const groups = { all: complaints, inbox, mine, pending: complaints.filter(c => c.transferRequested) };
  const visible = groups[filter as keyof typeof groups];
  const selectedComplaint = visible.find(c => c.id === selectedId) ?? visible[0] ?? null;
  const owned = selectedComplaint?.assignedEmployee === employee;
  const draftId = selectedComplaint?.id ?? '';
  const note = draft?.id === draftId ? draft.note : '';
  const newStatus = draft?.id === draftId ? draft.status : 'in_progress';
  const [seen, setSeen] = useState<string[]>([]);
  const alerts = complaints.filter(c => open(c.status) && (!c.assignedEmployee || c.assignedEmployee === employee)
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
      await updateComplaintStatus(
        selectedComplaint.id,
        forward ? 'under_review' : newStatus,
        note.trim() || undefined,
        forward
      );
      setDraft(undefined);
      setRevision(n => n+1);
      setToast(t('officer.updatedToast'));
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMsg(err.validationMessages.join(' | ') || err.message);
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
          {employee} · {assignedDepartment?.name[language] ?? t('staff.women')}
        </div>
      </div>

      <div className="my-4 space-y-3">
        <div className="flex flex-wrap gap-2" aria-live="polite">
          {Object.entries(groups).map(([name,items]) => <button type="button" key={name}
            className={filter===name ? 'rounded-lg bg-[#0D7A6F] p-3 text-sm text-white' : 'rounded-lg border border-slate-200 bg-white p-3 text-sm'}
            onClick={()=>setFilter(name)}>{t('staff.'+name)} ({items.length})</button>)}
          <button className="p-2 text-sm underline" onClick={()=>{void refreshComplaints(); setRevision(v=>v+1);}}>{t('staff.refresh')}</button>
        </div>
        {alerts.length > 0 && <div role="status" className="rounded-lg bg-teal-50 p-3 text-sm">
          {t('staff.newCases')} ({alerts.length}) · {alerts.slice(0,3).map(c=>c.id).join(', ')}
          <button className="ml-2 underline" onClick={()=>setSeen(complaints.map(c=>c.id+c.lastUpdatedAt))}>{t('staff.close')}</button>
        </div>}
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
              {!selectedComplaint.assignedEmployee && open(selectedComplaint.status) &&
                <button type="button" disabled={saving} onClick={claim} className="mt-4 rounded-lg bg-[#0D7A6F] px-4 py-2 text-white">{t('staff.claim')}</button>}
              {selectedComplaint.transferRequested && <p>{t('staff.pending')}</p>}
              {owned && <Link className="mt-2 inline-block text-sm font-semibold text-teal-800 underline"
                to={'/profile/complaints/' + encodeURIComponent(selectedComplaint.id)}>View complaint details</Link>}
              {owned && open(selectedComplaint.status) && !selectedComplaint.transferRequested && (
                <>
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

                <div className="flex flex-wrap gap-3">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => handleSaveUpdate(false)}
                    className="inline-flex items-center gap-2 rounded-xl bg-[#0D7A6F] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#095d54] disabled:opacity-60"
                  >
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                    {t(['resolved','closed'].includes(newStatus) ? 'resolution.submit' : 'officer.saveUpdate')}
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
