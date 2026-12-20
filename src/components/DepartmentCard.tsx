import React from 'react';
import { ArrowRight, Eye } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import type { Department } from '../types/department';
import { DepartmentIcon } from './DepartmentIcon';

export const DepartmentCard: React.FC<{ department: Department }> = ({
  department,
}) => {
  const { t } = useTranslation();
  const { language } = useApp();

  return (
    <article className="flex h-full flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-xs transition hover:border-slate-300 hover:shadow-sm">
      <div>
        <div className="flex items-start justify-between gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#E6F4F2] text-[#0D7A6F]">
            <DepartmentIcon iconName={department.iconName} className="h-5 w-5" />
          </div>
          <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-600">
            #{String(department.number).padStart(2, '0')} · {department.code}
          </span>
        </div>

        <h3 className="mt-3.5 text-base font-bold text-[#0F2942]">
          {department.name[language]}
        </h3>
        <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
          {department.shortDescription[language]}
        </p>

        <div className="mt-4">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            {t('departments.commonComplaintsLabel')}
          </p>
          <ul className="mt-1.5 space-y-1 text-xs text-slate-700">
            {department.commonGrievances[language].slice(0, 3).map((item, idx) => (
              <li key={idx} className="flex items-start gap-1.5">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#0D7A6F]" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4">
        <Link
          to={`/departments/${department.id}`}
          className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
        >
          <Eye className="h-3.5 w-3.5" aria-hidden="true" />
          {t('departments.viewDetails')}
        </Link>
        <Link
          to={`/register-complaint?dept=${department.id}`}
          className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#0F2942] px-3 py-2 text-xs font-semibold text-white transition hover:bg-[#173d61]"
        >
          {t('departments.registerWithDept')}
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </div>
    </article>
  );
};
