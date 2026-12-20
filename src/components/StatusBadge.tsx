import React from 'react';
import { useTranslation } from 'react-i18next';
import type { ComplaintStatus, UrgencyLevel } from '../types/complaint';

const STATUS_STYLES: Record<ComplaintStatus, string> = {
  submitted: 'bg-slate-100 text-slate-800 border-slate-300',
  under_review: 'bg-sky-50 text-sky-800 border-sky-200',
  assigned: 'bg-indigo-50 text-indigo-800 border-indigo-200',
  in_progress: 'bg-amber-50 text-amber-900 border-amber-200',
  awaiting_citizen: 'bg-orange-50 text-orange-900 border-orange-200',
  resolved: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  closed: 'bg-teal-50 text-teal-900 border-teal-200',
  rejected: 'bg-rose-50 text-rose-800 border-rose-200',
};

const URGENCY_STYLES: Record<UrgencyLevel, string> = {
  low: 'bg-slate-100 text-slate-700 border-slate-200',
  medium: 'bg-blue-50 text-blue-800 border-blue-200',
  high: 'bg-amber-50 text-amber-900 border-amber-200',
  critical: 'bg-rose-50 text-rose-800 border-rose-200',
};

export const StatusBadge: React.FC<{ status: ComplaintStatus }> = ({ status }) => {
  const { t } = useTranslation();
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${STATUS_STYLES[status]}`}
    >
      {t(`status.${status}`)}
    </span>
  );
};

export const UrgencyBadge: React.FC<{ urgency: UrgencyLevel }> = ({ urgency }) => {
  const { t } = useTranslation();
  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium ${URGENCY_STYLES[urgency]}`}
    >
      {t(`urgency.${urgency}`)}
    </span>
  );
};
