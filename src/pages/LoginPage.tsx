import React, { useState } from 'react';
import { KeyRound, Shield, UserCheck, UserCircle2, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router-dom';
import { ErrorState, SuccessBanner } from '../components/CommonStates';
import { useApp } from '../context/AppContext';
import type { UserRole } from '../types/user';

export const LoginPage: React.FC = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { loginCredentials, loginDemoRole } = useApp();

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  // Forgot Password modal state
  const [forgotOpen, setForgotOpen] = useState(false);
  const [resetIdentifier, setResetIdentifier] = useState('');
  const [resetSent, setResetSent] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!identifier.trim()) {
      setError(t('auth.errors.identifierRequired'));
      return;
    }
    if (!password.trim()) {
      setError(t('auth.errors.passwordRequired'));
      return;
    }
    const logged = loginCredentials(identifier, password);
    if (!logged) {
      setError(t('auth.errors.identifierRequired'));
      return;
    }
    if (logged.role === 'officer') {
      navigate('/officer');
    } else if (logged.role === 'admin') {
      navigate('/admin');
    } else {
      navigate('/profile');
    }
  };

  const handleDemoLogin = (role: UserRole) => {
    loginDemoRole(role);
    if (role === 'officer') {
      navigate('/officer');
    } else if (role === 'admin') {
      navigate('/admin');
    } else {
      navigate('/profile');
    }
  };

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Main Login Form */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8 lg:col-span-7">
          <h1 className="text-2xl font-bold text-[#0F2942]">
            {t('auth.loginTitle')}
          </h1>
          <p className="mt-1.5 text-sm text-slate-600">
            {t('auth.loginSubtitle')}
          </p>

          {error && (
            <div className="mt-4">
              <ErrorState message={error} />
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-4">
            <div>
              <label htmlFor="login-id" className="block text-xs font-semibold text-slate-700">
                {t('auth.identifierLabel')}
              </label>
              <input
                id="login-id"
                type="text"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder={t('auth.identifierPlaceholder')}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-[#0D7A6F] focus:outline-none"
              />
            </div>

            <div>
              <div className="flex items-center justify-between">
                <label htmlFor="login-pass" className="block text-xs font-semibold text-slate-700">
                  {t('auth.passwordLabel')}
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setForgotOpen(true);
                    setResetSent(false);
                  }}
                  className="text-xs font-semibold text-[#0D7A6F] hover:underline"
                >
                  {t('auth.forgotPassword')}
                </button>
              </div>
              <input
                id="login-pass"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={t('auth.passwordPlaceholder')}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-[#0D7A6F] focus:outline-none"
              />
            </div>

            <button
              type="submit"
              className="w-full rounded-xl bg-[#0F2942] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#173d61]"
            >
              {t('auth.loginButton')}
            </button>
          </form>

          <p className="mt-5 text-center text-sm text-slate-600">
            {t('auth.noAccount')}{' '}
            <Link to="/register" className="font-semibold text-[#0D7A6F] hover:underline">
              {t('auth.registerLink')}
            </Link>
          </p>
        </div>

        {/* Role-Based Demonstration Accounts */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-5">
          <div className="flex items-center gap-2 text-[#0F2942]">
            <KeyRound className="h-5 w-5 text-[#0D7A6F]" aria-hidden="true" />
            <h2 className="text-base font-bold">{t('auth.demoAccountsTitle')}</h2>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-slate-600">
            {t('auth.demoAccountsNote')}
          </p>

          <div className="mt-5 space-y-2.5">
            <button
              type="button"
              onClick={() => handleDemoLogin('citizen')}
              className="flex w-full items-center gap-3 rounded-xl border border-slate-200 bg-[#F6F8FB] px-4 py-3 text-left transition hover:border-[#0D7A6F] hover:bg-[#E6F4F2]/60"
            >
              <UserCircle2 className="h-5 w-5 text-[#0D7A6F]" aria-hidden="true" />
              <div>
                <p className="text-sm font-bold text-[#0F2942]">
                  {t('auth.loginAsCitizen')}
                </p>
                <p className="text-[11px] text-slate-600">9800000001 · /profile</p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => handleDemoLogin('officer')}
              className="flex w-full items-center gap-3 rounded-xl border border-slate-200 bg-[#F6F8FB] px-4 py-3 text-left transition hover:border-indigo-400 hover:bg-indigo-50/50"
            >
              <UserCheck className="h-5 w-5 text-indigo-700" aria-hidden="true" />
              <div>
                <p className="text-sm font-bold text-[#0F2942]">
                  {t('auth.loginAsOfficer')}
                </p>
                <p className="text-[11px] text-slate-600">9800000002 · /officer</p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => handleDemoLogin('admin')}
              className="flex w-full items-center gap-3 rounded-xl border border-slate-200 bg-[#F6F8FB] px-4 py-3 text-left transition hover:border-teal-500 hover:bg-teal-50/50"
            >
              <Shield className="h-5 w-5 text-teal-800" aria-hidden="true" />
              <div>
                <p className="text-sm font-bold text-[#0F2942]">
                  {t('auth.loginAsAdmin')}
                </p>
                <p className="text-[11px] text-slate-600">9800000003 · /admin</p>
              </div>
            </button>
          </div>
        </div>
      </div>

      {/* Forgot Password Modal */}
      {forgotOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="forgot-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between">
              <h2 id="forgot-title" className="text-lg font-bold text-[#0F2942]">
                {t('auth.forgotModal.title')}
              </h2>
              <button
                type="button"
                onClick={() => setForgotOpen(false)}
                aria-label={t('common.cancel')}
                className="rounded-lg p-1 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <p className="mt-1.5 text-sm text-slate-600">
              {t('auth.forgotModal.subtitle')}
            </p>

            {resetSent ? (
              <div className="mt-4 space-y-4">
                <SuccessBanner message={t('auth.forgotModal.successMessage')} />
                <button
                  type="button"
                  onClick={() => setForgotOpen(false)}
                  className="w-full rounded-xl bg-[#0F2942] px-4 py-2.5 text-sm font-semibold text-white"
                >
                  {t('auth.loginButton')}
                </button>
              </div>
            ) : (
              <div className="mt-4 space-y-4">
                <input
                  type="text"
                  value={resetIdentifier}
                  onChange={(e) => setResetIdentifier(e.target.value)}
                  placeholder={t('auth.identifierPlaceholder')}
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-[#0D7A6F] focus:outline-none"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setForgotOpen(false)}
                    className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
                  >
                    {t('common.cancel')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setResetSent(true)}
                    className="rounded-lg bg-[#0D7A6F] px-4 py-2 text-xs font-semibold text-white"
                  >
                    {t('auth.forgotModal.sendButton')}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
