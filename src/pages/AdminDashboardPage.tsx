import React, { useEffect, useState } from 'react';
import { Building2, Layers, Shield, Users } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { ErrorState, LoadingState } from '../components/CommonStates';
import { useApp } from '../context/AppContext';
import { DEPARTMENTS } from '../mock-data/departments';
import { ApiError } from '../services/apiClient';
import { complaintService } from '../services/complaintService';
import type { UserProfile } from '../types/user';

type AdminTab = 'overview' | 'users' | 'departments' | 'categories';

export const AdminDashboardPage: React.FC = () => {
  const { t } = useTranslation();
  const { user, authLoading, language, complaints } = useApp();
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [registeredUsers, setRegisteredUsers] = useState<UserProfile[]>([]);
  const [usersError, setUsersError] = useState('');

  useEffect(() => {
    if (!user || user.role !== 'admin') return;
    let active = true;
    complaintService
      .fetchAdminUsers()
      .then((list) => {
        if (active) setRegisteredUsers(list);
      })
      .catch((err) => {
        if (!active) return;
        if (err instanceof ApiError) {
          setUsersError(err.validationMessages.join(' | ') || err.message);
        }
      });
    return () => {
      active = false;
    };
  }, [user]);

  if (authLoading) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-12 sm:px-6">
        <LoadingState />
      </div>
    );
  }

  if (!user || user.role !== 'admin') {
    return (
      <div className="mx-auto max-w-2xl px-4 py-12 sm:px-6">
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-xs">
          <Shield className="mx-auto h-10 w-10 text-[#0D7A6F]" aria-hidden="true" />
          <h1 className="mt-3 text-xl font-bold text-[#0F2942]">
            {t('admin.title')}
          </h1>
          <p className="mt-2 text-sm text-slate-600">{t('admin.authRequiredDesc')}</p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link
              to="/login"
              className="rounded-xl bg-[#0F2942] px-5 py-2.5 text-sm font-semibold text-white"
            >
              {t('nav.login')}
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const policyRules = t('admin.policyRules', { returnObjects: true }) as string[];

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <div>
        <h1 className="text-2xl font-bold text-[#0F2942]">{t('admin.title')}</h1>
        <p className="mt-1 text-sm text-slate-600">{t('admin.subtitle')}</p>
      </div>

      <div className="mt-6 flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        {(['overview', 'users', 'departments', 'categories'] as AdminTab[]).map(
          (tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setActiveTab(tab)}
              className={`rounded-lg px-4 py-2 text-xs font-semibold transition ${
                activeTab === tab
                  ? 'bg-[#0F2942] text-white'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              {t(`admin.tabs.${tab}`)}
            </button>
          )
        )}
      </div>

      {usersError && (
        <div className="mt-4">
          <ErrorState message={usersError} />
        </div>
      )}

      <div className="mt-6">
        {activeTab === 'overview' && (
          <div className="space-y-6">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                  <span>{t('home.stats.total')}</span>
                  <Layers className="h-4 w-4 text-[#0F2942]" aria-hidden="true" />
                </div>
                <p className="mt-2 text-2xl font-bold text-[#0F2942]">
                  {complaints.length}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                  <span>{t('home.stats.departments')}</span>
                  <Building2 className="h-4 w-4 text-[#0D7A6F]" aria-hidden="true" />
                </div>
                <p className="mt-2 text-2xl font-bold text-[#0D7A6F]">
                  {DEPARTMENTS.length}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                  <span>{t('admin.tabs.users')}</span>
                  <Users className="h-4 w-4 text-indigo-700" aria-hidden="true" />
                </div>
                <p className="mt-2 text-2xl font-bold text-indigo-700">
                  {registeredUsers.length}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                  <span>{t('home.stats.resolved')}</span>
                  <Shield className="h-4 w-4 text-emerald-700" aria-hidden="true" />
                </div>
                <p className="mt-2 text-2xl font-bold text-emerald-700">
                  {
                    complaints.filter(
                      (c) => c.status === 'resolved' || c.status === 'closed'
                    ).length
                  }
                </p>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
              <h2 className="text-base font-bold text-[#0F2942]">
                {t('admin.policyTitle')}
              </h2>
              <ul className="mt-3 space-y-2 text-sm text-slate-700">
                {Array.isArray(policyRules) &&
                  policyRules.map((rule, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-[#0D7A6F]" />
                      <span>{rule}</span>
                    </li>
                  ))}
              </ul>
            </div>
          </div>
        )}

        {activeTab === 'users' && (
          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <th className="px-3 py-3 font-semibold">{t('admin.usersTable.name')}</th>
                  <th className="px-3 py-3 font-semibold">{t('admin.usersTable.role')}</th>
                  <th className="px-3 py-3 font-semibold">{t('admin.usersTable.contact')}</th>
                  <th className="px-3 py-3 font-semibold">{t('admin.usersTable.language')}</th>
                  <th className="px-3 py-3 font-semibold">{t('admin.usersTable.status')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {registeredUsers.map((u) => (
                  <tr key={u.id}>
                    <td className="px-3 py-3 font-semibold text-[#0F2942]">
                      {u.fullName}
                    </td>
                    <td className="px-3 py-3 font-semibold uppercase text-[#0D7A6F]">
                      {u.role}
                      {u.departmentId ? ` (${u.departmentId})` : ''}
                    </td>
                    <td className="px-3 py-3 text-slate-600">
                      {u.mobileNumber}
                      {u.email ? ` · ${u.email}` : ''}
                    </td>
                    <td className="px-3 py-3">{t(`languages.${u.preferredLanguage}`)}</td>
                    <td className="px-3 py-3">
                      <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
                        {u.isMobileVerified
                          ? t('auth.otp.verifiedBadge')
                          : t('complaintDetail.pendingStep')}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {activeTab === 'departments' && (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {DEPARTMENTS.map((d) => (
              <Link
                key={d.id}
                to={`/departments/${d.id}`}
                className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs hover:border-[#0D7A6F]"
              >
                <p className="font-mono text-[11px] font-semibold text-slate-500">
                  #{d.number} · {d.code}
                </p>
                <h3 className="mt-1 text-sm font-bold text-[#0F2942]">
                  {d.name[language]}
                </h3>
                <p className="mt-1 text-xs text-slate-600">
                  {d.contactPlaceholder.phone}
                </p>
              </Link>
            ))}
          </div>
        )}

        {activeTab === 'categories' && (
          <div className="space-y-3">
            {DEPARTMENTS.map((d) => (
              <div
                key={d.id}
                className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs"
              >
                <h3 className="text-sm font-bold text-[#0F2942]">
                  {d.number}. {d.name[language]} ({d.code})
                </h3>
                <div className="mt-2 flex flex-wrap gap-2">
                  {d.subcategories.map((sub) => (
                    <span
                      key={sub.id}
                      className={`rounded-lg border px-2.5 py-1 text-xs font-medium ${
                        sub.requiresHumanReview
                          ? 'border-amber-200 bg-amber-50 text-amber-900'
                          : 'border-teal-200 bg-teal-50 text-teal-900'
                      }`}
                    >
                      {sub.name[language]} ·{' '}
                      {sub.requiresHumanReview
                        ? t('departments.details.humanReview')
                        : t('departments.details.autoEligible')}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
