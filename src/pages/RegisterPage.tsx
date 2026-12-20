import React, { useState } from 'react';
import { CheckCircle2, RefreshCw, Smartphone } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router-dom';
import { ErrorState, SuccessBanner } from '../components/CommonStates';
import { useApp } from '../context/AppContext';
import type { LanguageCode } from '../types/common';

export const RegisterPage: React.FC = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { language, registerCitizen } = useApp();

  const [step, setStep] = useState<'form' | 'otp'>('form');
  const [fullName, setFullName] = useState('');
  const [mobileNumber, setMobileNumber] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [preferredLanguage, setPreferredLanguage] = useState<LanguageCode>(language);
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState('');

  // OTP state
  const [otp, setOtp] = useState('');
  const [otpError, setOtpError] = useState('');
  const [resentMessage, setResentMessage] = useState('');

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!fullName.trim()) {
      setError(t('auth.errors.nameRequired'));
      return;
    }
    if (mobileNumber.replace(/\D/g, '').length !== 10) {
      setError(t('auth.errors.mobileInvalid'));
      return;
    }
    if (password.length < 6) {
      setError(t('auth.errors.passwordMin'));
      return;
    }
    if (password !== confirmPassword) {
      setError(t('auth.errors.passwordMismatch'));
      return;
    }
    if (!consent) {
      setError(t('auth.errors.consentRequired'));
      return;
    }

    setStep('otp');
  };

  const handleVerifyOtp = (e: React.FormEvent) => {
    e.preventDefault();
    setOtpError('');
    if (otp.trim() !== '123456') {
      setOtpError(t('auth.otp.invalidOtp'));
      return;
    }

    registerCitizen({
      fullName,
      mobileNumber: mobileNumber.replace(/\D/g, '').slice(-10),
      email,
      password,
      preferredLanguage,
      consentAccepted: consent,
    });
    navigate('/profile');
  };

  return (
    <div className="mx-auto max-w-xl px-4 py-10 sm:px-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8">
        {step === 'form' ? (
          <>
            <h1 className="text-2xl font-bold text-[#0F2942]">
              {t('auth.registerTitle')}
            </h1>
            <p className="mt-1.5 text-sm text-slate-600">
              {t('auth.registerSubtitle')}
            </p>

            {error && (
              <div className="mt-4">
                <ErrorState message={error} />
              </div>
            )}

            <form onSubmit={handleFormSubmit} noValidate className="mt-6 space-y-4">
              <div>
                <label htmlFor="reg-name" className="block text-xs font-semibold text-slate-700">
                  {t('complaintForm.fullName')} *
                </label>
                <input
                  id="reg-name"
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-[#0D7A6F] focus:outline-none"
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="reg-mobile" className="block text-xs font-semibold text-slate-700">
                    {t('complaintForm.mobileNumber')} *
                  </label>
                  <input
                    id="reg-mobile"
                    type="tel"
                    inputMode="numeric"
                    maxLength={10}
                    value={mobileNumber}
                    onChange={(e) => setMobileNumber(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-[#0D7A6F] focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="reg-email" className="block text-xs font-semibold text-slate-700">
                    Email <span className="font-normal text-slate-400">({t('common.optional')})</span>
                  </label>
                  <input
                    id="reg-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-[#0D7A6F] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="reg-pass" className="block text-xs font-semibold text-slate-700">
                    {t('auth.passwordLabel')} *
                  </label>
                  <input
                    id="reg-pass"
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-[#0D7A6F] focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="reg-confirm" className="block text-xs font-semibold text-slate-700">
                    {t('auth.confirmPasswordLabel')} *
                  </label>
                  <input
                    id="reg-confirm"
                    type="password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-[#0D7A6F] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="reg-lang" className="block text-xs font-semibold text-slate-700">
                  {t('complaintForm.preferredLanguage')}
                </label>
                <select
                  id="reg-lang"
                  value={preferredLanguage}
                  onChange={(e) => setPreferredLanguage(e.target.value as LanguageCode)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm focus:border-[#0D7A6F] focus:outline-none"
                >
                  <option value="en">English</option>
                  <option value="hi">हिंदी (Hindi)</option>
                  <option value="mr">मराठी (Marathi)</option>
                </select>
              </div>

              <label className="flex items-start gap-2.5 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
                <input
                  type="checkbox"
                  checked={consent}
                  onChange={(e) => setConsent(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#0D7A6F]"
                />
                <span>{t('auth.consentText')}</span>
              </label>

              <button
                type="submit"
                className="w-full rounded-xl bg-[#0D7A6F] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#095d54]"
              >
                {t('auth.registerButton')}
              </button>
            </form>

            <p className="mt-5 text-center text-sm text-slate-600">
              {t('auth.alreadyHaveAccount')}{' '}
              <Link to="/login" className="font-semibold text-[#0F2942] hover:underline">
                {t('auth.loginLink')}
              </Link>
            </p>
          </>
        ) : (
          /* OTP Verification Interface */
          <div>
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#E6F4F2] text-[#0D7A6F]">
                <Smartphone className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <h1 className="text-xl font-bold text-[#0F2942]">
                  {t('auth.otp.title')}
                </h1>
                <p className="text-xs text-slate-600">
                  {t('auth.otp.subtitle')} ({mobileNumber})
                </p>
              </div>
            </div>

            <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-900">
              {t('auth.otp.demoHint')}
            </div>

            {otpError && (
              <div className="mt-4">
                <ErrorState message={otpError} />
              </div>
            )}
            {resentMessage && (
              <div className="mt-4">
                <SuccessBanner message={resentMessage} />
              </div>
            )}

            <form onSubmit={handleVerifyOtp} className="mt-5 space-y-4">
              <div>
                <label htmlFor="otp-code" className="block text-xs font-semibold text-slate-700">
                  {t('auth.otp.inputLabel')}
                </label>
                <input
                  id="otp-code"
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={otp}
                  onChange={(e) => setOtp(e.target.value)}
                  placeholder="123456"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-4 py-3 text-center font-mono text-lg tracking-[0.4em] focus:border-[#0D7A6F] focus:outline-none"
                />
              </div>

              <button
                type="submit"
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#0F2942] px-5 py-3 text-sm font-semibold text-white hover:bg-[#173d61]"
              >
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                {t('auth.otp.verifyButton')}
              </button>

              <div className="flex items-center justify-between pt-1">
                <button
                  type="button"
                  onClick={() => setStep('form')}
                  className="text-xs font-semibold text-slate-600 hover:underline"
                >
                  ← {t('common.back')}
                </button>
                <button
                  type="button"
                  onClick={() => setResentMessage(t('auth.otp.resentMessage'))}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#0D7A6F] hover:underline"
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  {t('auth.otp.resendButton')}
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    </div>
  );
};
