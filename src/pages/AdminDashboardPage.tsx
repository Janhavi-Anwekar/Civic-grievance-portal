import { StaffManagement, Directory, type Department } from '../components/StaffTools';
import React, { useEffect, useState } from 'react';
import { Building2, Layers, Shield, Users, LayoutDashboard, ClipboardList, UserRoundCog,
  ListChecks, AlarmClock, MessagesSquare, MapPinned, BadgeCheck, ShieldAlert,
  History, Tags, Menu, ChevronDown } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router-dom';
import { ErrorState, LoadingState } from '../components/CommonStates';
import { useApp } from '../context/AppContext';
import { DEPARTMENTS } from '../mock-data/departments';
import { ApiError, apiFetch } from '../services/apiClient';
import { complaintService } from '../services/complaintService';
import type { UserProfile } from '../types/user';


const operations = [
  ['overview','admin.workspace.overview',LayoutDashboard],
  ['complaints','staff.all',ClipboardList],
  ['officers','staff.team',UserRoundCog],
  ['tasks','tasks.title',ListChecks],
  ['deadlines','sla.title',AlarmClock],
  ['followups','admin.workspace.followups',MessagesSquare],
  ['hotspots','hotspot.title',MapPinned],
  ['verification','admin.workspace.verification',BadgeCheck],
  ['security','guard.title',ShieldAlert],
  ['history','staff.history',History],
] as const;

const directoryTabs = [
  ['users','admin.tabs.users',Users],
  ['departments','admin.tabs.departments',Building2],
  ['categories','admin.tabs.categories',Tags],
] as const;

const tabs = [...operations, ...directoryTabs];
export type AdminTab = typeof tabs[number][0];

export const AdminDashboardPage: React.FC = () => {
  const { t } = useTranslation();
  const { user, authLoading, staffSessionEnded, language, complaints } = useApp();
  const [params, setParams] = useSearchParams();
  const [menuOpen, setMenuOpen] = useState(false);
  const [activeTab, sectionLabel] = tabs.find(([id]) => id === params.get('section')) ?? tabs[0];
  function selectSection(section: AdminTab) {
    setParams({ section });
    setMenuOpen(false);
    window.scrollTo(0, 0);
  }
  const [registeredUsers, setRegisteredUsers] = useState<UserProfile[]>([]);
  const [version, setVersion] = useState(0);
  const [directory, setDirectory] = useState<Department[]>([]);
  const updated = () => setVersion(n => n + 1);
  const [usersError, setUsersError] = useState('');

  useEffect(() => {
    if (!user || user.role !== 'admin') return;
    let active = true;
    apiFetch<Department[]>('/api/staff/directory')
      .then(data => { if (active) setDirectory(data); })
      .catch(() => { if (active) setUsersError(t('staff.error')); });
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
  }, [user, version, t]);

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
          <p className="mt-2 text-sm text-slate-600">{t(staffSessionEnded ? 'staff.sessionEnded' : 'admin.authRequiredDesc')}</p>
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

  const policyRules = t('admin.policyRules', { returnObjects: true }) as string[];

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
      <h1 className="text-2xl font-bold text-[#0F2942]">{t('admin.title')}</h1>
      <p className="mt-1 text-sm text-slate-600">{t('admin.subtitle')}</p>
      <div className="mt-5 grid items-start gap-5 lg:grid-cols-[17rem_minmax(0,1fr)]">
        <aside className="rounded-2xl border border-slate-200 bg-white p-2 shadow-xs lg:sticky lg:top-24 lg:max-h-[calc(100dvh-7rem)] lg:overflow-y-auto">
          <button type="button" className="flex w-full items-center gap-3 rounded-lg bg-[#0F2942] px-3 py-3 text-left text-sm font-semibold text-white lg:hidden"
            aria-controls="admin-navigation" aria-expanded={menuOpen} onClick={()=>setMenuOpen(!menuOpen)}>
            <Menu size={18} aria-hidden="true"/>{t('admin.workspace.menu')}
            <ChevronDown size={16} aria-hidden="true" className={`ml-auto ${menuOpen?'rotate-180':''}`}/>
          </button>
          <nav id="admin-navigation" aria-label={t('admin.workspace.menu')} className={menuOpen?'block':'hidden lg:block'}>
            {[operations,directoryTabs].map((group,i)=>
              <div key={i} className={i?'mt-2 border-t border-slate-200 pt-1':''}>
                <p className="px-3 pb-2 pt-3 text-xs font-bold text-slate-500">
                  {t(i?'admin.workspace.directory':'admin.workspace.operations')}
                </p>
                {group.map(([id,label,Icon])=>
                  <button type="button" key={id} onClick={()=>selectSection(id)}
                    aria-current={activeTab===id?'page':undefined}
                    className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm font-semibold transition-colors focus-visible:outline-teal-700 ${activeTab===id
                      ? 'bg-[#0D7A6F] text-white' : 'text-[#0F2942] hover:bg-teal-50'}`}>
                    <Icon size={18} aria-hidden="true" className="shrink-0"/>{t(label)}
                  </button>)}
              </div>)}
          </nav>
        </aside>
        <section className="min-w-0 space-y-4 [overflow-wrap:anywhere]" aria-labelledby="admin-section">
          <h2 id="admin-section" className="text-xl font-bold text-[#0F2942]" aria-live="polite">{t(sectionLabel)}</h2>
          {usersError && <ErrorState message={usersError} />}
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
                  {directory.length}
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

          </div>
        )}

        <StaffManagement updated={updated} section={activeTab} selectSection={selectSection} />
        {activeTab === 'overview' && (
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
                      {t('admin.workspace.' + u.role)}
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

        {activeTab === 'departments' && <Directory rows={directory} updated={updated} />}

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
        </section>
      </div>
    </div>
  );
};
