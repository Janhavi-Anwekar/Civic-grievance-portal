import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Bot,
  CheckCircle2,
  Clock,
  Info,
  Mail,
  MapPin,
  Phone,
  ShieldCheck,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router-dom';
import { EmptyState, ErrorState, LoadingState } from '../components/CommonStates';
import { StatusBadge, UrgencyBadge } from '../components/StatusBadge';
import { useApp } from '../context/AppContext';
import { DEPARTMENTS } from '../mock-data/departments';
import { ApiError } from '../services/apiClient';
import { complaintService } from '../services/complaintService';
import type { Complaint } from '../types/complaint';

export const ComplaintDetailsPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const { t } = useTranslation();
  const { user, language, complaints } = useApp();

  const localMatch = complaints.find((c) => c.id === id) ?? null;
  const [fetchedComplaint, setFetchedComplaint] = useState<Complaint | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [fetchError, setFetchError] = useState<string>('');

  useEffect(() => {
    if (!id || !user) return;
    let active = true;
    setLoading(true);
    setFetchError('');
    complaintService
      .fetchComplaintDetails(id, user)
      .then((item) => {
        if (active) setFetchedComplaint(item);
      })
      .catch((err) => {
        if (!active) return;
        if (err instanceof ApiError) {
          setFetchError(err.validationMessages.join(' | ') || err.message);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id, user]);

  const complaint = fetchedComplaint ?? localMatch;

  if (loading && !complaint) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
        <LoadingState />
      </div>
    );
  }

  if (fetchError && !complaint) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
        <ErrorState message={fetchError} />
        <div className="mt-4">
          <Link
            to="/profile"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0F2942] hover:underline"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            {t('complaintDetail.backToProfile')}
          </Link>
        </div>
      </div>
    );
  }

  if (!complaint) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
        <EmptyState
          title={t('complaintDetail.notFound')}
          action={
            <Link
              to="/profile"
              className="rounded-lg bg-[#0F2942] px-4 py-2 text-xs font-semibold text-white"
            >
              {t('complaintDetail.backToProfile')}
            </Link>
          }
        />
      </div>
    );
  }

  const department = DEPARTMENTS.find((d) => d.id === complaint.departmentId);
  const displayTitle = complaint.localizedTitle?.[language] ?? complaint.title;
  const displayDescription =
    complaint.localizedDescription?.[language] ?? complaint.description;

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <Link
        to="/profile"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-[#0F2942] hover:text-[#0D7A6F]"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        {t('complaintDetail.backToProfile')}
      </Link>

      {/* Main Header Card */}
      <div className="mt-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-5">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-md bg-slate-100 px-2.5 py-0.5 font-mono text-xs font-bold text-[#0F2942]">
                {complaint.id}
              </span>
              <StatusBadge status={complaint.status} />
              <UrgencyBadge urgency={complaint.urgency} />
            </div>
            <h1 className="mt-3 text-xl font-bold text-[#0F2942] sm:text-2xl">
              {displayTitle}
            </h1>
          </div>

          <div className="text-left text-xs text-slate-600 sm:text-right">
            <p>
              <span className="font-semibold">{t('complaintDetail.registeredDate')}:</span>{' '}
              {new Date(complaint.registeredAt).toLocaleString()}
            </p>
            <p className="mt-1">
              <span className="font-semibold">{t('complaintDetail.originalLanguage')}:</span>{' '}
              {t(`languages.${complaint.originalLanguage}`)}
            </p>
          </div>
        </div>

        {/* Description & Translation */}
        <div className="mt-6 space-y-4">
          <div>
            <h2 className="text-sm font-bold text-[#0F2942]">
              {t('complaintDetail.fullDescription')}
            </h2>
            <p className="mt-2 rounded-xl border border-slate-200 bg-[#F6F8FB] p-4 text-sm leading-relaxed text-slate-800">
              {displayDescription}
            </p>
          </div>

          {complaint.englishTranslation && (
            <div className="rounded-xl border border-sky-200 bg-sky-50/70 p-4">
              <p className="text-xs font-bold uppercase tracking-wide text-sky-900">
                {t('complaintDetail.englishTranslation')}
              </p>
              <p className="mt-1.5 text-sm text-slate-800">
                {complaint.englishTranslation}
              </p>
            </div>
          )}

          <div className="grid gap-4 rounded-xl border border-slate-200 bg-white p-4 text-sm sm:grid-cols-3">
            <div>
              <span className="text-xs text-slate-500">
                {t('complaintDetail.assignedDepartment')}
              </span>
              <p className="mt-0.5 font-bold text-[#0F2942]">
                {department?.name[language] ?? complaint.departmentId}
              </p>
            </div>
            <div>
              <span className="text-xs text-slate-500">
                {t('complaintDetail.assignedOfficer')}
              </span>
              <p className="mt-0.5 font-medium text-slate-800">
                {complaint.assignedOfficerLabel?.[language] ?? t('common.placeholderContact')}
              </p>
            </div>
            <div>
              <span className="text-xs text-slate-500">
                {t('complaintForm.complaintLocation')}
              </span>
              <p className="mt-0.5 font-medium text-slate-800">
                {complaint.location.address}, {complaint.location.area},{' '}
                {complaint.location.city}
                {complaint.location.wardNumber ? ` (${complaint.location.wardNumber})` : ''}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Visual 6-Stage Timeline */}
      <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8">
        <h2 className="text-lg font-bold text-[#0F2942]">
          {t('complaintDetail.timelineTitle')}
        </h2>

        <ol className="mt-5 space-y-4">
          {complaint.timeline.map((event, idx) => (
            <li key={event.step} className="relative flex items-start gap-3.5">
              {idx < complaint.timeline.length - 1 && (
                <span
                  aria-hidden="true"
                  className={`absolute left-3.5 top-8 h-full w-0.5 ${
                    event.completed ? 'bg-[#0D7A6F]' : 'bg-slate-200'
                  }`}
                />
              )}
              <div
                className={`relative z-10 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border text-xs font-bold ${
                  event.completed
                    ? 'border-[#0D7A6F] bg-[#0D7A6F] text-white'
                    : 'border-slate-300 bg-white text-slate-400'
                }`}
              >
                {event.completed ? (
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                ) : (
                  idx + 1
                )}
              </div>
              <div className="flex-1 pb-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3
                    className={`text-sm font-bold ${
                      event.completed ? 'text-[#0F2942]' : 'text-slate-400'
                    }`}
                  >
                    {t(`timeline.${event.step}`)}
                  </h3>
                  <span className="text-xs text-slate-500">
                    {event.timestamp
                      ? new Date(event.timestamp).toLocaleString()
                      : t('complaintDetail.pendingStep')}
                  </span>
                </div>
                {event.note && (
                  <p className="mt-1 text-xs text-slate-600">
                    {event.note[language]}
                  </p>
                )}
              </div>
            </li>
          ))}
        </ol>
      </section>

      {/* AI Proposed Reference vs Officially Verified Resolution */}
      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        {complaint.aiProposedReference && (
          <section className="rounded-2xl border border-amber-200 bg-amber-50/70 p-5 sm:p-6">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <Bot className="h-5 w-5 text-amber-800" aria-hidden="true" />
                <h2 className="text-sm font-bold text-[#0F2942]">
                  {t('complaintDetail.aiProposalTitle')}
                </h2>
              </div>
              <span className="rounded-full bg-amber-200/80 px-2.5 py-0.5 text-[11px] font-semibold text-amber-950">
                {t('complaintDetail.aiProposalBadge')}
              </span>
            </div>
            <p className="mt-3 text-xs leading-relaxed text-slate-800">
              {complaint.aiProposedReference.summary[language]}
            </p>
            <p className="mt-2 text-xs text-slate-700">
              {complaint.aiProposedReference.resolutionSteps[language]}
            </p>
            <p className="mt-2 text-xs font-semibold text-amber-900">
              {complaint.aiProposedReference.averageDuration[language]}
            </p>
            <p className="mt-3 rounded-lg border border-amber-300 bg-white/80 p-2.5 text-[11px] font-medium text-amber-950">
              {complaint.aiProposedReference.verifiedSourceNote[language]}
            </p>
          </section>
        )}

        {/* Official Resolution OR Unresolved Status */}
        {complaint.verifiedResolution ? (
          <section className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-5 sm:p-6 lg:col-span-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-emerald-700" aria-hidden="true" />
                <h2 className="text-base font-bold text-[#0F2942]">
                  {t('complaintDetail.verifiedResolutionTitle')}
                </h2>
              </div>
              <span className="rounded-full bg-emerald-700 px-3 py-0.5 text-xs font-semibold text-white">
                {t('complaintDetail.verifiedResolutionBadge')}
              </span>
            </div>

            <dl className="mt-4 grid gap-4 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-xs font-semibold text-slate-500">
                  {t('complaintDetail.actionTaken')}
                </dt>
                <dd className="mt-1 font-medium text-slate-900">
                  {complaint.verifiedResolution.actionTaken[language]}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-semibold text-slate-500">
                  {t('complaintDetail.howResolved')}
                </dt>
                <dd className="mt-1 text-slate-800">
                  {complaint.verifiedResolution.howResolved[language]}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-semibold text-slate-500">
                  {t('complaintDetail.departmentResponsible')}
                </dt>
                <dd className="mt-1 font-semibold text-[#0F2942]">
                  {department?.name[language]} ·{' '}
                  {complaint.verifiedResolution.officerRoleLabel[language]}
                </dd>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <dt className="text-xs font-semibold text-slate-500">
                    {t('complaintDetail.resolutionDate')}
                  </dt>
                  <dd className="mt-1 text-slate-800">
                    {new Date(complaint.verifiedResolution.resolutionDate).toLocaleDateString()}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-semibold text-slate-500">
                    {t('complaintDetail.actualDuration')}
                  </dt>
                  <dd className="mt-1 font-semibold text-emerald-800">
                    {complaint.verifiedResolution.actualDuration[language]}
                  </dd>
                </div>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-xs font-semibold text-slate-500">
                  {t('complaintDetail.officialNotes')}
                </dt>
                <dd className="mt-1 rounded-lg border border-emerald-200 bg-white p-3 text-slate-800">
                  {complaint.verifiedResolution.officialNotes[language]}
                </dd>
              </div>
            </dl>
          </section>
        ) : (
          <section
            className={`rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 ${
              complaint.aiProposedReference ? '' : 'lg:col-span-2'
            }`}
          >
            <div className="flex items-center gap-2">
              <Clock className="h-5 w-5 text-[#0D7A6F]" aria-hidden="true" />
              <h2 className="text-base font-bold text-[#0F2942]">
                {t('complaintDetail.unresolvedStatusTitle')}
              </h2>
            </div>
            <p className="mt-3 text-sm text-slate-800">
              {complaint.nextActionNote?.[language] ?? t('status.' + complaint.status)}
            </p>
            <p className="mt-3 rounded-lg border border-slate-200 bg-[#F6F8FB] p-3 text-xs text-slate-600">
              {t('complaintDetail.noFakeHistoryNote')}
            </p>
          </section>
        )}
      </div>

      {/* Assigned Department Contact Details */}
      {department && (
        <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-[#0F2942]">
                {t('complaintDetail.contactTitle')} — {department.name[language]}
              </h2>
              <p className="mt-0.5 flex items-center gap-1.5 text-xs text-amber-800">
                <Info className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                {t('complaintDetail.contactDisclaimer')}
              </p>
            </div>
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-[#F6F8FB] p-3 text-xs">
              <Phone className="h-4 w-4 shrink-0 text-[#0D7A6F]" aria-hidden="true" />
              <span className="font-mono">{department.contactPlaceholder.phone}</span>
            </div>
            <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-[#F6F8FB] p-3 text-xs">
              <Mail className="h-4 w-4 shrink-0 text-[#0D7A6F]" aria-hidden="true" />
              <span className="truncate font-mono">{department.contactPlaceholder.email}</span>
            </div>
            <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-[#F6F8FB] p-3 text-xs">
              <MapPin className="h-4 w-4 shrink-0 text-[#0D7A6F]" aria-hidden="true" />
              <span>{department.contactPlaceholder.officeAddress[language]}</span>
            </div>
            <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-[#F6F8FB] p-3 text-xs">
              <Clock className="h-4 w-4 shrink-0 text-[#0D7A6F]" aria-hidden="true" />
              <span>{department.contactPlaceholder.workingHours[language]}</span>
            </div>
          </div>
        </section>
      )}
    </div>
  );
};
