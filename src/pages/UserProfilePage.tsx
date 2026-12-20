import React, { useMemo, useState } from 'react';
import {
  Edit3,
  FilePlus2,
  Search,
  UserCircle2,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router-dom';
import { EmptyState, SuccessBanner } from '../components/CommonStates';
import { StatusBadge, UrgencyBadge } from '../components/StatusBadge';
import { useApp } from '../context/AppContext';
import { DEPARTMENTS } from '../mock-data/departments';
import type { LanguageCode } from '../types/common';
import type { GenderOption } from '../types/user';

type ComplaintFilter = 'all' | 'pending' | 'in_progress' | 'resolved' | 'closed';

export const UserProfilePage: React.FC = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { user, language, complaints, updateProfile, loginDemoRole } = useApp();

  const [editing, setEditing] = useState(false);
  const [savedMsg, setSavedMsg] = useState('');
  const [fullName, setFullName] = useState(user?.fullName ?? '');
  const [mobileNumber, setMobileNumber] = useState(user?.mobileNumber ?? '');
  const [email, setEmail] = useState(user?.email ?? '');
  const [age, setAge] = useState(user?.age ? String(user.age) : '');
  const [gender, setGender] = useState<GenderOption>(user?.gender ?? 'prefer_not_to_say');
  const [residentialAddress, setResidentialAddress] = useState(
    user?.residentialAddress ?? ''
  );
  const [preferredLanguage, setPreferredLanguage] = useState<LanguageCode>(
    user?.preferredLanguage ?? language
  );

  const [filter, setFilter] = useState<ComplaintFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const startEdit = () => {
    if (!user) return;
    setFullName(user.fullName);
    setMobileNumber(user.mobileNumber);
    setEmail(user.email ?? '');
    setAge(user.age ? String(user.age) : '');
    setGender(user.gender ?? 'prefer_not_to_say');
    setResidentialAddress(user.residentialAddress ?? '');
    setPreferredLanguage(user.preferredLanguage);
    setSavedMsg('');
    setEditing(true);
  };

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    updateProfile({
      fullName: fullName.trim() || user?.fullName,
      mobileNumber: mobileNumber.trim() || user?.mobileNumber,
      email: email.trim() || undefined,
      age: age ? Number(age) : undefined,
      gender,
      residentialAddress: residentialAddress.trim(),
      preferredLanguage,
    });
    setEditing(false);
    setSavedMsg(t('profile.saveSuccess'));
  };

  const userComplaints = useMemo(() => {
    if (!user) return [];
    const mine =
      user.role === 'citizen'
        ? complaints.filter(
            (c) =>
              c.citizenId === user.id ||
              c.citizenSnapshot.mobileNumber === user.mobileNumber ||
              (user.isDemoAccount && c.citizenId === 'demo-citizen-1')
          )
        : complaints;

    return mine.filter((c) => {
      const matchesFilter =
        filter === 'all' ||
        (filter === 'pending' &&
          (c.status === 'submitted' ||
            c.status === 'under_review' ||
            c.status === 'assigned' ||
            c.status === 'awaiting_citizen')) ||
        (filter === 'in_progress' && c.status === 'in_progress') ||
        (filter === 'resolved' && c.status === 'resolved') ||
        (filter === 'closed' && (c.status === 'closed' || c.status === 'rejected'));

      if (!matchesFilter) return false;

      const q = searchQuery.trim().toLowerCase();
      if (!q) return true;
      const displayTitle = c.localizedTitle?.[language] ?? c.title;
      return (
        c.id.toLowerCase().includes(q) ||
        displayTitle.toLowerCase().includes(q)
      );
    });
  }, [user, complaints, filter, searchQuery, language]);

  if (!user) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-xs">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#E6F4F2] text-[#0D7A6F]">
            <UserCircle2 className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="mt-4 text-xl font-bold text-[#0F2942]">
            {t('profile.loginRequiredTitle')}
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            {t('profile.loginRequiredDesc')}
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link
              to="/login"
              className="rounded-xl bg-[#0F2942] px-5 py-2.5 text-sm font-semibold text-white"
            >
              {t('nav.login')}
            </Link>
            <button
              type="button"
              onClick={() => loginDemoRole('citizen')}
              className="rounded-xl bg-[#0D7A6F] px-5 py-2.5 text-sm font-semibold text-white"
            >
              {t('auth.loginAsCitizen')}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#0F2942] sm:text-3xl">
            {t('profile.title')}
          </h1>
          <p className="mt-1 text-sm text-slate-600">{t('profile.subtitle')}</p>
        </div>
        <Link
          to="/register-complaint"
          className="inline-flex items-center gap-2 rounded-xl bg-[#0D7A6F] px-4 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-[#095d54]"
        >
          <FilePlus2 className="h-4 w-4" aria-hidden="true" />
          {t('profile.newComplaintBtn')}
        </Link>
      </div>

      {savedMsg && (
        <div className="mt-5">
          <SuccessBanner message={savedMsg} />
        </div>
      )}

      {/* A. Profile Overview */}
      <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#0F2942] text-white">
              <UserCircle2 className="h-6 w-6" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-[#0F2942]">
                {t('profile.overviewTitle')}
              </h2>
              <p className="text-xs text-slate-500">
                {user.role.toUpperCase()} {user.isDemoAccount ? `· ${t('common.demoOnly')}` : ''}
              </p>
            </div>
          </div>

          {!editing && (
            <button
              type="button"
              onClick={startEdit}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
              {t('profile.editProfile')}
            </button>
          )}
        </div>

        {!editing ? (
          <dl className="mt-5 grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <dt className="text-xs text-slate-500">{t('complaintForm.fullName')}</dt>
              <dd className="mt-0.5 font-semibold text-slate-900">{user.fullName}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">{t('complaintForm.mobileNumber')}</dt>
              <dd className="mt-0.5 font-semibold text-slate-900">{user.mobileNumber}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Email</dt>
              <dd className="mt-0.5 font-medium text-slate-800">
                {user.email ?? t('common.notSpecified')}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">{t('complaintForm.preferredLanguage')}</dt>
              <dd className="mt-0.5 font-semibold text-[#0D7A6F]">
                {t(`languages.${user.preferredLanguage}`)}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">{t('complaintForm.age')}</dt>
              <dd className="mt-0.5 font-medium text-slate-800">
                {user.age ?? t('common.notSpecified')}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">{t('complaintForm.gender')}</dt>
              <dd className="mt-0.5 font-medium text-slate-800">
                {user.gender
                  ? t(`complaintForm.genders.${user.gender}`)
                  : t('common.notSpecified')}
              </dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-xs text-slate-500">{t('complaintForm.residentialAddress')}</dt>
              <dd className="mt-0.5 font-medium text-slate-800">
                {user.residentialAddress || t('common.notSpecified')}
              </dd>
            </div>
          </dl>
        ) : (
          <form onSubmit={handleSaveProfile} className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label htmlFor="prof-name" className="block text-xs font-semibold text-slate-700">
                {t('complaintForm.fullName')}
              </label>
              <input
                id="prof-name"
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="prof-mobile" className="block text-xs font-semibold text-slate-700">
                {t('complaintForm.mobileNumber')}
              </label>
              <input
                id="prof-mobile"
                type="tel"
                value={mobileNumber}
                onChange={(e) => setMobileNumber(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="prof-email" className="block text-xs font-semibold text-slate-700">
                Email
              </label>
              <input
                id="prof-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="prof-age" className="block text-xs font-semibold text-slate-700">
                {t('complaintForm.age')}
              </label>
              <input
                id="prof-age"
                type="number"
                value={age}
                onChange={(e) => setAge(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="prof-gender" className="block text-xs font-semibold text-slate-700">
                {t('complaintForm.gender')}
              </label>
              <select
                id="prof-gender"
                value={gender}
                onChange={(e) => setGender(e.target.value as GenderOption)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="male">{t('complaintForm.genders.male')}</option>
                <option value="female">{t('complaintForm.genders.female')}</option>
                <option value="other">{t('complaintForm.genders.other')}</option>
                <option value="prefer_not_to_say">
                  {t('complaintForm.genders.prefer_not_to_say')}
                </option>
              </select>
            </div>
            <div>
              <label htmlFor="prof-lang" className="block text-xs font-semibold text-slate-700">
                {t('complaintForm.preferredLanguage')}
              </label>
              <select
                id="prof-lang"
                value={preferredLanguage}
                onChange={(e) => setPreferredLanguage(e.target.value as LanguageCode)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="en">English</option>
                <option value="hi">हिंदी (Hindi)</option>
                <option value="mr">मराठी (Marathi)</option>
              </select>
            </div>
            <div className="sm:col-span-2 lg:col-span-3">
              <label htmlFor="prof-address" className="block text-xs font-semibold text-slate-700">
                {t('complaintForm.residentialAddress')}
              </label>
              <input
                id="prof-address"
                type="text"
                value={residentialAddress}
                onChange={(e) => setResidentialAddress(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="flex items-center gap-2 sm:col-span-2 lg:col-span-3">
              <button
                type="submit"
                className="rounded-lg bg-[#0D7A6F] px-4 py-2 text-xs font-semibold text-white hover:bg-[#095d54]"
              >
                {t('common.save')}
              </button>
              <button
                type="button"
                onClick={() => setEditing(false)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                {t('common.cancel')}
              </button>
            </div>
          </form>
        )}
      </section>

      {/* B. My Previous Complaints */}
      <section className="mt-8 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h2 className="text-lg font-bold text-[#0F2942]">
            {t('profile.complaintsTitle')}
          </h2>

          <div className="relative w-full sm:w-72">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t('profile.searchPlaceholder')}
              aria-label={t('profile.searchPlaceholder')}
              className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-xs focus:border-[#0D7A6F] focus:outline-none"
            />
          </div>
        </div>

        {/* Filter Pills */}
        <div className="mt-4 flex flex-wrap gap-2">
          {(['all', 'pending', 'in_progress', 'resolved', 'closed'] as ComplaintFilter[]).map(
            (key) => (
              <button
                key={key}
                type="button"
                onClick={() => setFilter(key)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                  filter === key
                    ? 'bg-[#0F2942] text-white'
                    : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                }`}
              >
                {t(`profile.filters.${key}`)}
              </button>
            )
          )}
        </div>

        {/* Table / Cards */}
        <div className="mt-5">
          {userComplaints.length === 0 ? (
            <EmptyState
              title={t('profile.emptyComplaints')}
              action={
                <button
                  type="button"
                  onClick={() => {
                    setFilter('all');
                    setSearchQuery('');
                  }}
                  className="rounded-lg bg-[#0F2942] px-4 py-2 text-xs font-semibold text-white"
                >
                  {t('common.clearFilters')}
                </button>
              }
            />
          ) : (
            <>
              {/* Desktop Table */}
              <div className="hidden overflow-x-auto lg:block">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                      <th className="px-3 py-3 font-semibold">{t('profile.columns.id')}</th>
                      <th className="px-3 py-3 font-semibold">{t('profile.columns.title')}</th>
                      <th className="px-3 py-3 font-semibold">{t('profile.columns.category')}</th>
                      <th className="px-3 py-3 font-semibold">{t('profile.columns.department')}</th>
                      <th className="px-3 py-3 font-semibold">{t('profile.columns.registeredDate')}</th>
                      <th className="px-3 py-3 font-semibold">{t('profile.columns.status')}</th>
                      <th className="px-3 py-3 font-semibold">{t('profile.columns.urgency')}</th>
                      <th className="px-3 py-3 font-semibold">{t('profile.columns.lastUpdated')}</th>
                      <th className="px-3 py-3" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {userComplaints.map((c) => {
                      const dept = DEPARTMENTS.find((d) => d.id === c.departmentId);
                      const displayTitle = c.localizedTitle?.[language] ?? c.title;
                      return (
                        <tr
                          key={c.id}
                          onClick={() => navigate(`/profile/complaints/${c.id}`)}
                          className="cursor-pointer transition hover:bg-slate-50"
                        >
                          <td className="px-3 py-3.5 font-mono font-bold text-[#0F2942]">
                            {c.id}
                          </td>
                          <td className="max-w-56 px-3 py-3.5 font-medium text-slate-900">
                            {displayTitle}
                          </td>
                          <td className="px-3 py-3.5 text-slate-600">
                            <span className="block font-medium text-slate-800">
                              {c.category[language]}
                            </span>
                            <span className="text-[11px] text-slate-500">
                              {c.subcategory[language]}
                            </span>
                          </td>
                          <td className="px-3 py-3.5 text-slate-700">
                            {dept?.name[language] ?? c.departmentId}
                          </td>
                          <td className="px-3 py-3.5 text-slate-600">
                            {new Date(c.registeredAt).toLocaleDateString()}
                          </td>
                          <td className="px-3 py-3.5">
                            <StatusBadge status={c.status} />
                          </td>
                          <td className="px-3 py-3.5">
                            <UrgencyBadge urgency={c.urgency} />
                          </td>
                          <td className="px-3 py-3.5 text-slate-600">
                            {new Date(c.lastUpdatedAt).toLocaleDateString()}
                          </td>
                          <td className="px-3 py-3.5 text-right">
                            <Link
                              to={`/profile/complaints/${c.id}`}
                              onClick={(e) => e.stopPropagation()}
                              className="font-semibold text-[#0D7A6F] hover:underline"
                            >
                              {t('common.viewDetails')}
                            </Link>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Mobile / Tablet Card List */}
              <div className="space-y-3 lg:hidden">
                {userComplaints.map((c) => {
                  const dept = DEPARTMENTS.find((d) => d.id === c.departmentId);
                  const displayTitle = c.localizedTitle?.[language] ?? c.title;
                  return (
                    <Link
                      key={c.id}
                      to={`/profile/complaints/${c.id}`}
                      className="block rounded-xl border border-slate-200 bg-[#F6F8FB] p-4 transition hover:border-[#0D7A6F]"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono text-xs font-bold text-[#0F2942]">
                          {c.id}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <StatusBadge status={c.status} />
                          <UrgencyBadge urgency={c.urgency} />
                        </div>
                      </div>
                      <h3 className="mt-2 text-sm font-bold text-slate-900">
                        {displayTitle}
                      </h3>
                      <p className="mt-1 text-xs text-slate-600">
                        {dept?.name[language]} · {c.subcategory[language]}
                      </p>
                      <div className="mt-3 flex items-center justify-between text-[11px] text-slate-500">
                        <span>
                          {t('profile.columns.registeredDate')}:{' '}
                          {new Date(c.registeredAt).toLocaleDateString()}
                        </span>
                        <span className="font-semibold text-[#0D7A6F]">
                          {t('common.viewDetails')} →
                        </span>
                      </div>
                    </Link>
                  );
                })}
              </div>
            </>
          )}
        </div>
      </section>
    </div>
  );
};
