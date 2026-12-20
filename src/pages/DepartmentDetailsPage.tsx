import React from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Clock,
  Info,
  Mail,
  MapPin,
  Phone,
  ShieldAlert,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router-dom';
import { EmptyState } from '../components/CommonStates';
import { DepartmentIcon } from '../components/DepartmentIcon';
import { useApp } from '../context/AppContext';
import { departmentService } from '../services/departmentService';

export const DepartmentDetailsPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const { t } = useTranslation();
  const { language } = useApp();

  const department = id ? departmentService.getById(id) : undefined;

  if (!department) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
        <EmptyState
          title={t('common.emptyTitle')}
          action={
            <Link
              to="/departments"
              className="rounded-lg bg-[#0F2942] px-4 py-2 text-xs font-semibold text-white"
            >
              {t('departments.details.backToDirectory')}
            </Link>
          }
        />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <Link
        to="/departments"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-[#0F2942] hover:text-[#0D7A6F]"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        {t('departments.details.backToDirectory')}
      </Link>

      <div className="mt-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-6">
          <div className="flex items-start gap-4">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-[#E6F4F2] text-[#0D7A6F]">
              <DepartmentIcon iconName={department.iconName} className="h-7 w-7" />
            </div>
            <div>
              <span className="inline-block rounded-md bg-slate-100 px-2.5 py-0.5 font-mono text-xs font-semibold text-slate-700">
                {t('departments.details.codeLabel')}: {department.code}
              </span>
              <h1 className="mt-2 text-2xl font-bold text-[#0F2942]">
                {department.name[language]}
              </h1>
            </div>
          </div>

          <Link
            to={`/register-complaint?dept=${department.id}`}
            className="inline-flex items-center gap-2 rounded-xl bg-[#0D7A6F] px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-[#095d54]"
          >
            {t('departments.registerWithDept')}
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>

        {/* Overview */}
        <div className="mt-6">
          <h2 className="text-base font-bold text-[#0F2942]">
            {t('departments.details.overviewTitle')}
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-slate-700">
            {department.detailedDescription[language]}
          </p>
        </div>

        {/* Services & Common Grievances */}
        <div className="mt-8 grid gap-6 md:grid-cols-2">
          <div className="rounded-xl border border-slate-200 bg-[#F6F8FB] p-5">
            <h3 className="text-sm font-bold text-[#0F2942]">
              {t('departments.details.servicesTitle')}
            </h3>
            <ul className="mt-3 space-y-2 text-sm text-slate-700">
              {department.servicesHandled[language].map((srv, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-[#0D7A6F]" />
                  <span>{srv}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-xl border border-slate-200 bg-[#F6F8FB] p-5">
            <h3 className="text-sm font-bold text-[#0F2942]">
              {t('departments.details.grievancesTitle')}
            </h3>
            <ul className="mt-3 space-y-2 text-sm text-slate-700">
              {department.commonGrievances[language].map((item, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-[#0F2942]" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* Subcategories */}
        <div className="mt-8">
          <h2 className="text-base font-bold text-[#0F2942]">
            {t('departments.details.subcategoriesTitle')}
          </h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {department.subcategories.map((sub) => (
              <div
                key={sub.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3"
              >
                <span className="text-sm font-medium text-slate-800">
                  {sub.name[language]}
                </span>
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                    sub.requiresHumanReview
                      ? 'bg-amber-50 text-amber-900 border border-amber-200'
                      : 'bg-teal-50 text-teal-900 border border-teal-200'
                  }`}
                >
                  {sub.requiresHumanReview && (
                    <ShieldAlert className="h-3 w-3" aria-hidden="true" />
                  )}
                  {sub.requiresHumanReview
                    ? t('departments.details.humanReview')
                    : t('departments.details.autoEligible')}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Contact Info (Explicitly Marked Placeholder) */}
        <div className="mt-8 rounded-xl border border-amber-200 bg-amber-50/60 p-5">
          <div className="flex items-start gap-2.5">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-800" aria-hidden="true" />
            <div>
              <h2 className="text-sm font-bold text-[#0F2942]">
                {t('departments.details.contactTitle')}
              </h2>
              <p className="mt-0.5 text-xs text-amber-900">
                {t('departments.details.contactNotice')}
              </p>
            </div>
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <div className="flex items-center gap-2.5 rounded-lg bg-white px-3.5 py-2.5 text-xs text-slate-700 border border-amber-200/70">
              <Phone className="h-4 w-4 text-[#0D7A6F]" aria-hidden="true" />
              <div>
                <span className="block font-semibold text-slate-500">
                  {t('departments.details.phone')}
                </span>
                <span className="font-mono text-slate-900">
                  {department.contactPlaceholder.phone}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2.5 rounded-lg bg-white px-3.5 py-2.5 text-xs text-slate-700 border border-amber-200/70">
              <Mail className="h-4 w-4 text-[#0D7A6F]" aria-hidden="true" />
              <div>
                <span className="block font-semibold text-slate-500">
                  {t('departments.details.email')}
                </span>
                <span className="font-mono text-slate-900">
                  {department.contactPlaceholder.email}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2.5 rounded-lg bg-white px-3.5 py-2.5 text-xs text-slate-700 border border-amber-200/70">
              <MapPin className="h-4 w-4 text-[#0D7A6F]" aria-hidden="true" />
              <div>
                <span className="block font-semibold text-slate-500">
                  {t('departments.details.office')}
                </span>
                <span className="text-slate-900">
                  {department.contactPlaceholder.officeAddress[language]}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2.5 rounded-lg bg-white px-3.5 py-2.5 text-xs text-slate-700 border border-amber-200/70">
              <Clock className="h-4 w-4 text-[#0D7A6F]" aria-hidden="true" />
              <div>
                <span className="block font-semibold text-slate-500">
                  {t('departments.details.hours')}
                </span>
                <span className="text-slate-900">
                  {department.contactPlaceholder.workingHours[language]}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
