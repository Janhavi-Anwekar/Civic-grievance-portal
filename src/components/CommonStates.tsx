import React from 'react';
import { AlertCircle, CheckCircle2, Inbox, Loader2, Info } from 'lucide-react';
import { useTranslation } from 'react-i18next';

export const LoadingState: React.FC<{ message?: string }> = ({ message }) => {
  const { t } = useTranslation();
  return (
    <div
      className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-white p-10 text-center shadow-xs"
      role="status"
      aria-live="polite"
    >
      <Loader2 className="h-8 w-8 animate-spin text-[#0D7A6F]" aria-hidden="true" />
      <p className="mt-3 text-sm font-medium text-slate-700">
        {message ?? t('common.loading')}
      </p>
    </div>
  );
};

export const EmptyState: React.FC<{
  title?: string;
  description?: string;
  action?: React.ReactNode;
}> = ({ title, description, action }) => {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-500">
        <Inbox className="h-6 w-6" aria-hidden="true" />
      </div>
      <h3 className="mt-3 text-base font-semibold text-slate-800">
        {title ?? t('common.emptyTitle')}
      </h3>
      {description && (
        <p className="mt-1 max-w-md text-sm text-slate-600">{description}</p>
      )}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
};

export const ErrorState: React.FC<{
  title?: string;
  message: string;
  onRetry?: () => void;
}> = ({ title, message, onRetry }) => {
  const { t } = useTranslation();
  return (
    <div
      className="flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-rose-900"
      role="alert"
    >
      <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" aria-hidden="true" />
      <div className="flex-1">
        <h4 className="text-sm font-semibold">{title ?? t('common.errorTitle')}</h4>
        <p className="mt-0.5 text-sm text-rose-800">{message}</p>
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="mt-2 inline-flex items-center rounded-md bg-rose-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-rose-800"
          >
            {t('common.retry')}
          </button>
        )}
      </div>
    </div>
  );
};

export const SuccessBanner: React.FC<{ message: string }> = ({ message }) => (
  <div
    className="flex items-center gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900"
    role="status"
  >
    <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" aria-hidden="true" />
    <span>{message}</span>
  </div>
);

export const PrototypeNoticeBanner: React.FC<{ text?: string }> = ({ text }) => {
  const { t } = useTranslation();
  return (
    <div className="border-b border-amber-200 bg-amber-50/90 px-4 py-2 text-xs text-amber-950">
      <div className="mx-auto flex max-w-7xl items-center gap-2">
        <Info className="h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
        <p className="leading-snug">
          <span className="mr-1.5 inline-block rounded bg-amber-200/80 px-1.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-amber-950">
            {t('brand.prototypeBadge')}
          </span>
          {text ?? t('brand.prototypeNotice')}
        </p>
      </div>
    </div>
  );
};
