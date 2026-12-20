import React, { useMemo, useState } from 'react';
import { CheckCircle2, Forward, UserCheck } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { EmptyState, SuccessBanner } from '../components/CommonStates';
import { StatusBadge, UrgencyBadge } from '../components/StatusBadge';
import { useApp } from '../context/AppContext';
import { DEPARTMENTS } from '../mock-data/departments';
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
  const { user, language, complaints, updateComplaintStatus, loginDemoRole } = useApp();

  const [deptFilter, setDeptFilter] = useState<string>(
    user?.departmentId ?? 'all'
  );
  const [selectedId, setSelectedId] = useState<string>(complaints[0]?.id ?? '');
  const [newStatus, setNewStatus] = useState<ComplaintStatus>('in_progress');
  const [note, setNote] = useState('');
  const [toast, setToast] = useState('');

  const filteredQueue = useMemo(() => {
    if (deptFilter === 'all') return complaints;
    return complaints.filter((c) => c.departmentId === deptFilter);
  }, [complaints, deptFilter]);

  const selectedComplaint =
    filteredQueue.find((c) => c.id === selectedId) ?? filteredQueue[0] ?? null;

  if (!user || user.role !== 'officer') {
    return (
      <div className="mx-auto max-w-2xl px-4 py-12 sm:px-6">
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-xs">
          <UserCheck className="mx-auto h-10 w-10 text-indigo-700" aria-hidden="true" />
          <h1 className="mt-3 text-xl font-bold text-[#0F2942]">
            {t('officer.title')}
          </h1>
          <p className="mt-2 text-sm text-slate-600">{t('officer.authWarning')}</p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => loginDemoRole('officer')}
              className="rounded-xl bg-[#0F2942] px-5 py-2.5 text-sm font-semibold text-white"
            >
              {t('auth.loginAsOfficer')}
            </button>
            <Link
              to="/login"
              className="rounded-xl border border-slate-300 px-5 py-2.5 text-sm font-semibold text-slate-700"
            >
              {t('nav.login')}
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const handleSaveUpdate = (forward = false) => {
    if (!selectedComplaint) return;
    updateComplaintStatus(
      selectedComplaint.id,
      forward ? 'under_review' : newStatus,
      note.trim() || undefined,
      forward
    );
    setNote('');
    setToast(t('officer.updatedToast'));
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#0F2942]">{t('officer.title')}</h1>
          <p className="mt-1 text-sm text-slate-600">{t('officer.subtitle')}</p>
        </div>

        <div>
          <select
            aria-label={t('departments.title')}
            value={deptFilter}
            onChange={(e) => setDeptFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800"
          >
            <option value="all">{t('common.all')}</option>
            {DEPARTMENTS.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name[language]}
              </option>
            ))}
          </select>
        </div>
      </div>

      {toast && (
        <div className="mt-4">
          <SuccessBanner message={toast} />
        </div>
      )}

      <div className="mt-6 grid gap-6 lg:grid-cols-12">
        {/* Queue */}
        <div className="space-y-3 lg:col-span-5">
          <h2 className="text-sm font-bold uppercase tracking-wide text-slate-500">
            {t('officer.assignedQueue')} ({filteredQueue.length})
          </h2>

          {filteredQueue.length === 0 ? (
            <EmptyState title={t('common.emptyTitle')} />
          ) : (
            filteredQueue.map((c) => {
              const isSelected = selectedComplaint?.id === c.id;
              const dept = DEPARTMENTS.find((d) => d.id === c.departmentId);
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => {
                    setSelectedId(c.id);
                    setNewStatus(c.status);
                    setToast('');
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
                    <span>{dept?.name[language]}</span>
                    <UrgencyBadge urgency={c.urgency} />
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Review & Action Panel */}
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
                    {selectedComplaint.location.address},{' '}
                    {selectedComplaint.location.area},{' '}
                    {selectedComplaint.location.city}
                  </p>
                </div>
                <div className="rounded-lg border border-slate-200 p-3">
                  <span className="font-semibold text-slate-500">
                    {t('complaintForm.citizenSection')}
                  </span>
                  <p className="mt-1 text-slate-800">
                    {selectedComplaint.citizenSnapshot.fullName} ·{' '}
                    {selectedComplaint.citizenSnapshot.mobileNumber}
                  </p>
                </div>
              </div>

              {/* Officer Controls */}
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
                    onChange={(e) => setNewStatus(e.target.value as ComplaintStatus)}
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
                    {t('officer.resolutionNoteLabel')}
                  </label>
                  <textarea
                    id="officer-note"
                    rows={3}
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder={t('officer.resolutionNotePlaceholder')}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm"
                  />
                </div>

                <div className="flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={() => handleSaveUpdate(false)}
                    className="inline-flex items-center gap-2 rounded-xl bg-[#0D7A6F] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#095d54]"
                  >
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                    {t('officer.saveUpdate')}
                  </button>

                  <button
                    type="button"
                    onClick={() => handleSaveUpdate(true)}
                    className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-[#0F2942] hover:bg-slate-50"
                  >
                    <Forward className="h-4 w-4" aria-hidden="true" />
                    {t('officer.forwardReview')}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
