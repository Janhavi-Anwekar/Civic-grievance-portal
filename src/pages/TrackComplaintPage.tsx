import React, { useEffect, useState } from 'react';
import { CheckCircle2, Lock, SearchCheck } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router-dom';
import { ErrorState } from '../components/CommonStates';
import { StatusBadge } from '../components/StatusBadge';
import { useApp } from '../context/AppContext';
import { DEPARTMENTS } from '../mock-data/departments';
import { complaintService } from '../services/complaintService';
import type { Complaint } from '../types/complaint';

export const TrackComplaintPage: React.FC = () => {
  const { t } = useTranslation();
  const [searchParams] = useSearchParams();
  const { complaints, language } = useApp();

  const [trackingId, setTrackingId] = useState(searchParams.get('id') ?? '');
  const [mobileNumber, setMobileNumber] = useState(searchParams.get('mobile') ?? '');
  const [error, setError] = useState('');
  const [verifiedComplaint, setVerifiedComplaint] = useState<Complaint | null>(null);

  const runVerification = (idValue: string, mobileValue: string) => {
    setError('');
    setVerifiedComplaint(null);

    const result = complaintService.verifyPublicTracking(
      complaints,
      idValue,
      mobileValue
    );

    if (!result.found) {
      setError(t('track.notFoundError'));
      return;
    }
    if (!result.verified || !result.complaint) {
      setError(t('track.mismatchError'));
      return;
    }
    setVerifiedComplaint(result.complaint);
  };

  useEffect(() => {
    const qId = searchParams.get('id');
    const qMob = searchParams.get('mobile');
    if (qId && qMob) {
      setTrackingId(qId);
      setMobileNumber(qMob);
      const res = complaintService.verifyPublicTracking(complaints, qId, qMob);
      if (res.verified && res.complaint) {
        setVerifiedComplaint(res.complaint);
      }
    }
  }, [searchParams, complaints]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    runVerification(trackingId, mobileNumber);
  };

  const assignedDept = verifiedComplaint
    ? DEPARTMENTS.find((d) => d.id === verifiedComplaint.departmentId)
    : undefined;

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
      <div>
        <h1 className="text-2xl font-bold text-[#0F2942] sm:text-3xl">
          {t('track.title')}
        </h1>
        <p className="mt-1.5 text-sm text-slate-600">{t('track.subtitle')}</p>
      </div>

      {/* Privacy Notice */}
      <div className="mt-5 flex items-center gap-2.5 rounded-xl border border-teal-200 bg-[#E6F4F2] px-4 py-3 text-xs font-medium text-[#0F2942]">
        <Lock className="h-4 w-4 shrink-0 text-[#0D7A6F]" aria-hidden="true" />
        <span>{t('track.privacyNote')}</span>
      </div>

      {/* Verification Form */}
      <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8">
        <form onSubmit={handleSubmit} className="grid gap-4 sm:grid-cols-12">
          <div className="sm:col-span-5">
            <label htmlFor="track-id" className="block text-xs font-semibold text-slate-700">
              {t('track.idLabel')}
            </label>
            <input
              id="track-id"
              type="text"
              value={trackingId}
              onChange={(e) => setTrackingId(e.target.value)}
              placeholder={t('track.idPlaceholder')}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 font-mono text-sm focus:border-[#0D7A6F] focus:outline-none"
            />
          </div>

          <div className="sm:col-span-4">
            <label htmlFor="track-mobile" className="block text-xs font-semibold text-slate-700">
              {t('track.mobileLabel')}
            </label>
            <input
              id="track-mobile"
              type="tel"
              maxLength={10}
              value={mobileNumber}
              onChange={(e) => setMobileNumber(e.target.value)}
              placeholder={t('track.mobilePlaceholder')}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-[#0D7A6F] focus:outline-none"
            />
          </div>

          <div className="flex items-end sm:col-span-3">
            <button
              type="submit"
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#0F2942] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#173d61]"
            >
              <SearchCheck className="h-4 w-4" aria-hidden="true" />
              {t('track.verifyButton')}
            </button>
          </div>
        </form>

        {/* Demo Helpers */}
        <div className="mt-5 border-t border-slate-100 pt-4">
          <p className="text-xs font-semibold text-slate-500">
            {t('track.sampleHelpersTitle')}:
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            {complaints.slice(0, 3).map((sample) => (
              <button
                key={sample.id}
                type="button"
                onClick={() => {
                  setTrackingId(sample.id);
                  setMobileNumber(sample.citizenSnapshot.mobileNumber);
                  runVerification(sample.id, sample.citizenSnapshot.mobileNumber);
                }}
                className="rounded-lg border border-slate-200 bg-[#F6F8FB] px-3 py-1.5 font-mono text-xs font-semibold text-[#0F2942] hover:border-[#0D7A6F]"
              >
                {sample.id} ({sample.citizenSnapshot.mobileNumber})
              </button>
            ))}
          </div>
        </div>
      </div>

      {error && (
        <div className="mt-6">
          <ErrorState message={error} />
        </div>
      )}

      {/* Sanitized Verified Result */}
      {verifiedComplaint && (
        <div className="mt-6 rounded-2xl border border-emerald-200 bg-white p-6 shadow-xs sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div>
              <span className="text-xs font-semibold uppercase tracking-wide text-[#0D7A6F]">
                {t('track.verifiedResultTitle')}
              </span>
              <h2 className="mt-1 font-mono text-xl font-bold text-[#0F2942]">
                {verifiedComplaint.id}
              </h2>
            </div>
            <StatusBadge status={verifiedComplaint.status} />
          </div>

          <dl className="mt-5 grid gap-4 text-sm sm:grid-cols-3">
            <div>
              <dt className="text-xs text-slate-500">{t('track.assignedDepartment')}</dt>
              <dd className="mt-1 font-bold text-[#0F2942]">
                {assignedDept?.name[language] ?? verifiedComplaint.departmentId}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">{t('track.currentStatus')}</dt>
              <dd className="mt-1 font-semibold text-slate-900">
                {t(`status.${verifiedComplaint.status}`)}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">{t('track.lastUpdated')}</dt>
              <dd className="mt-1 font-medium text-slate-800">
                {new Date(verifiedComplaint.lastUpdatedAt).toLocaleString()}
              </dd>
            </div>
          </dl>

          {verifiedComplaint.nextActionNote && (
            <div className="mt-5 rounded-xl border border-slate-200 bg-[#F6F8FB] p-4">
              <p className="text-xs font-semibold text-slate-500">
                {t('track.nextAction')}
              </p>
              <p className="mt-1 text-sm text-slate-800">
                {verifiedComplaint.nextActionNote[language]}
              </p>
            </div>
          )}

          {/* Sanitized Timeline */}
          <div className="mt-6">
            <h3 className="text-sm font-bold text-[#0F2942]">
              {t('complaintDetail.timelineTitle')}
            </h3>
            <div className="mt-3 grid gap-2 sm:grid-cols-3">
              {verifiedComplaint.timeline.map((step) => (
                <div
                  key={step.step}
                  className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs ${
                    step.completed
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                      : 'border-slate-200 bg-slate-50 text-slate-400'
                  }`}
                >
                  <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <div>
                    <p className="font-semibold">{t(`timeline.${step.step}`)}</p>
                    {step.timestamp && (
                      <p className="text-[10px]">
                        {new Date(step.timestamp).toLocaleDateString()}
                      </p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-6 flex justify-end">
            <Link
              to="/login"
              className="text-xs font-semibold text-[#0D7A6F] hover:underline"
            >
              {t('track.viewFullInProfile')} →
            </Link>
          </div>
        </div>
      )}
    </div>
  );
};
