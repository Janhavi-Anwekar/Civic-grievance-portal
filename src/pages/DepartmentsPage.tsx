import React, { useMemo, useState } from 'react';
import { ArrowRight, Cpu, Search } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { EmptyState } from '../components/CommonStates';
import { DepartmentCard } from '../components/DepartmentCard';
import { useApp } from '../context/AppContext';
import { departmentService } from '../services/departmentService';
import type { DepartmentDomain } from '../types/department';

const DOMAINS: Array<DepartmentDomain | 'all'> = [
  'all',
  'infrastructure',
  'utilities',
  'health_sanitation',
  'social_welfare',
  'governance_safety',
  'agriculture_food',
];

export const DepartmentsPage: React.FC = () => {
  const { t } = useTranslation();
  const { language } = useApp();

  const [query, setQuery] = useState('');
  const [selectedDomain, setSelectedDomain] = useState<DepartmentDomain | 'all'>('all');

  const filteredDepartments = useMemo(
    () => departmentService.search(query, selectedDomain, language),
    [query, selectedDomain, language]
  );

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#0F2942] sm:text-3xl">
            {t('departments.title')}
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-slate-600">
            {t('departments.subtitle')}
          </p>
        </div>
      </div>

      {/* Unsure Department Guidance */}
      <div className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#0D7A6F]/30 bg-[#E6F4F2]/70 p-4 sm:p-5">
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#0D7A6F] text-white">
            <Cpu className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-[#0F2942]">
              {t('departments.notSureTitle')}
            </h2>
            <p className="mt-0.5 text-xs leading-relaxed text-slate-700">
              {t('departments.notSureDesc')}
            </p>
          </div>
        </div>
        <Link
          to="/register-complaint"
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F2942] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#173d61]"
        >
          {t('departments.notSureCta')}
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </div>

      {/* Search and Domain Filters */}
      <div className="mt-6 space-y-4">
        <div className="relative">
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('departments.searchPlaceholder')}
            aria-label={t('departments.searchPlaceholder')}
            className="w-full rounded-xl border border-slate-300 bg-white py-3 pl-10 pr-4 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0D7A6F] focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap gap-2">
          {DOMAINS.map((domain) => (
            <button
              key={domain}
              type="button"
              onClick={() => setSelectedDomain(domain)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                selectedDomain === domain
                  ? 'bg-[#0F2942] text-white'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              {domain === 'all'
                ? t('departments.allDomains')
                : t(`departments.domains.${domain}`)}
            </button>
          ))}
        </div>
      </div>

      {/* Directory Grid */}
      <div className="mt-6">
        {filteredDepartments.length === 0 ? (
          <EmptyState
            title={t('departments.emptySearch')}
            action={
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setSelectedDomain('all');
                }}
                className="rounded-lg bg-[#0F2942] px-4 py-2 text-xs font-semibold text-white"
              >
                {t('common.clearFilters')}
              </button>
            }
          />
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {filteredDepartments.map((dept) => (
              <DepartmentCard key={dept.id} department={dept} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
