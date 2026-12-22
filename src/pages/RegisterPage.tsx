import React, { useEffect, useState } from 'react';
import { CheckCircle2, Loader2, RefreshCw, Smartphone } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router-dom';
import { ErrorState, SuccessBanner } from '../components/CommonStates';
import { useApp } from '../context/AppContext';
import { ApiError } from '../services/apiClient';
import { authService } from '../services/authService';
import type { LanguageCode } from '../types/common';

export const RegisterPage: React.FC = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { language, setAuthenticatedSession } = useApp();

  const [step, setStep] = useState<'form' | 'otp'>('form');
  const [fullName, setFullName] = useState('');
  const [mobileNumber, setMobileNumber] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [preferredLanguage, setPreferredLanguage] = useState<LanguageCode>(language);
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // OTP state
  const [otp, setOtp] = useState('');
  const [otpError, setOtpError] = useState('');
  const [resentMessage, setResentMessage] = useState('');
  const [deliveryMode, setDeliveryMode] = useState<'sms' | 'dev_local_file'>('sms');
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [cooldown]);

  const normalizedMobile = mobileNumber.replace(/\D/g, '').slice(-10);

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError('');
    if (!fullName.trim()) {
      setError(t('auth.errors.nameRequired'));
      return;
    }
    if (!/^[6-9]\d{9}$/.test(normalizedMobile)) {
      setError(t('auth.errors.mobileInvalid'));
      return;
    }
    if (password && password.length < 6) {
      setError(t('auth.errors.passwordMin'));
      return;
    }
    if (password && password !== confirmPassword) {
      setError(t('auth.errors.passwordMismatch'));
      return;
    }
    if (!consent) {
      setError(t('auth.errors.consentRequired'));
      return;
    }

    setSubmitting(true);
    try {
      const dispatch = await authService.registerStart({
        fullName,
        mobileNumber: normalizedMobile,
        email,
        password: password || undefined,
        address,
        preferredLanguage,
        consentAccepted: consent,
      });
      setDeliveryMode(dispatch.deliveryMode);
      setCooldown(dispatch.resendCooldownSeconds);
      setOtp('');
      setOtpError('');
      setResentMessage('');
      setStep('otp');
    } catch (err) {
      if (err instanceof ApiError) {
        setError(
          err.isNetworkError
            ? t('complaintForm.networkUnavailable')
            : err.validationMessages.join(' | ') || err.message
        );
      } else {
        setError(t('complaintForm.networkUnavailable'));
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setOtpError('');
    const cleanedOtp = otp.trim();
    if (!/^\d{6}$/.test(cleanedOtp)) {
      setOtpError(t('auth.otp.invalidFormat'));
      return;
    }

    setSubmitting(true);
    try {
      const verifiedUser = await authService.verifyRegistrationOtp(
        normalizedMobile,
        cleanedOtp
      );
      await setAuthenticatedSession(verifiedUser);
      navigate('/profile');
    } catch (err) {
      if (err instanceof ApiError) {
        setOtpError(
          err.isNetworkError
            ? t('complaintForm.networkUnavailable')
            : err.validationMessages.join(' | ') || err.message
        );
      } else {
        setOtpError(t('complaintForm.networkUnavailable'));
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleResendOtp = async () => {
    if (submitting || cooldown > 0) return;
    setOtpError('');
    setResentMessage('');
    setSubmitting(true);
    try {
      const dispatch = await authService.resendOtp(normalizedMobile, 'register');
      setDeliveryMode(dispatch.deliveryMode);
      setCooldown(dispatch.resendCooldownSeconds);
      setResentMessage(t('auth.otp.resentSuccess'));
    } catch (err) {
      if (err instanceof ApiError) {
        setOtpError(
          err.isNetworkError
            ? t('complaintForm.networkUnavailable')
            : err.validationMessages.join(' | ') || err.message
        );
      } else {
        setOtpError(t('complaintForm.networkUnavailable'));
      }
    } finally {
      setSubmitting(false);
    }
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

              <div>
                <label htmlFor="reg-address" className="block text-xs font-semibold text-slate-700">
                  {t('complaintForm.residentialAddress')}{' '}
                  <span className="font-normal text-slate-400">({t('common.optional')})</span>
                </label>
                <input
                  id="reg-address"
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-[#0D7A6F] focus:outline-none"
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="reg-pass" className="block text-xs font-semibold text-slate-700">
                    {t('auth.passwordLabel')}{' '}
                    <span className="font-normal text-slate-400">({t('common.optional')})</span>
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
                    {t('auth.confirmPasswordLabel')}{' '}
                    <span className="font-normal text-slate-400">({t('common.optional')})</span>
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
                disabled={submitting}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#0D7A6F] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#095d54] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {submitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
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
                  {t('auth.otp.subtitle')} ({normalizedMobile})
                </p>
              </div>
            </div>

            {deliveryMode === 'dev_local_file' && (
              <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-900">
                {t('auth.otp.devLogHint')}
              </div>
            )}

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
                  placeholder="••••••"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-4 py-3 text-center font-mono text-lg tracking-[0.4em] focus:border-[#0D7A6F] focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#0F2942] px-5 py-3 text-sm font-semibold text-white hover:bg-[#173d61] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {submitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                )}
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
                  disabled={submitting || cooldown > 0}
                  onClick={handleResendOtp}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#0D7A6F] hover:underline disabled:cursor-not-allowed disabled:text-slate-400"
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  {cooldown > 0
                    ? `${t('auth.otp.resendIn')} ${cooldown}s`
                    : t('auth.otp.resendButton')}
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    </div>
  );
};
