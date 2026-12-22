import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  KeyRound,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router-dom';
import { ErrorState, SuccessBanner } from '../components/CommonStates';
import { useApp } from '../context/AppContext';
import { ApiError } from '../services/apiClient';
import { authService } from '../services/authService';

export const LoginPage: React.FC = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { setAuthenticatedSession } = useApp();

  const [step, setStep] = useState<'mobile' | 'otp'>('mobile');
  const [mobileNumber, setMobileNumber] = useState('');
  const [otp, setOtp] = useState('');
  const [error, setError] = useState('');
  const [infoMsg, setInfoMsg] = useState('');
  const [deliveryMode, setDeliveryMode] = useState<'sms' | 'dev_local_file'>('sms');
  const [cooldown, setCooldown] = useState(0);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [cooldown]);

  const normalizedMobile = mobileNumber.replace(/\D/g, '').slice(-10);

  const handleRequestOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError('');
    setInfoMsg('');

    if (!/^[6-9]\d{9}$/.test(normalizedMobile)) {
      setError(t('auth.errors.mobileInvalid'));
      return;
    }

    setSubmitting(true);
    try {
      const dispatch = await authService.requestLoginOtp(normalizedMobile);
      setDeliveryMode(dispatch.deliveryMode);
      setCooldown(dispatch.resendCooldownSeconds);
      setOtp('');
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

  const handleVerifyLoginOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError('');
    setInfoMsg('');

    const cleanedOtp = otp.trim();
    if (!/^\d{6}$/.test(cleanedOtp)) {
      setError(t('auth.otp.invalidFormat'));
      return;
    }

    setSubmitting(true);
    try {
      const user = await authService.verifyLoginOtp(normalizedMobile, cleanedOtp);
      await setAuthenticatedSession(user);
      if (user.role === 'officer') {
        navigate('/officer');
      } else if (user.role === 'admin') {
        navigate('/admin');
      } else {
        navigate('/profile');
      }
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

  const handleResend = async () => {
    if (submitting || cooldown > 0) return;
    setError('');
    setInfoMsg('');
    setSubmitting(true);
    try {
      const dispatch = await authService.resendOtp(normalizedMobile, 'login');
      setDeliveryMode(dispatch.deliveryMode);
      setCooldown(dispatch.resendCooldownSeconds);
      setInfoMsg(t('auth.otp.resentSuccess'));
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

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Real OTP Login Card */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8 lg:col-span-7">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#E6F4F2] text-[#0D7A6F]">
              <Smartphone className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-[#0F2942]">
                {t('auth.loginTitle')}
              </h1>
              <p className="text-xs text-slate-600">{t('auth.loginOtpSubtitle')}</p>
            </div>
          </div>

          {error && (
            <div className="mt-4">
              <ErrorState message={error} />
            </div>
          )}

          {infoMsg && (
            <div className="mt-4">
              <SuccessBanner message={infoMsg} />
            </div>
          )}

          {step === 'mobile' ? (
            <form onSubmit={handleRequestOtp} noValidate className="mt-6 space-y-4">
              <div>
                <label htmlFor="login-mobile" className="block text-xs font-semibold text-slate-700">
                  {t('complaintForm.mobileNumber')} *
                </label>
                <input
                  id="login-mobile"
                  type="tel"
                  inputMode="numeric"
                  maxLength={10}
                  value={mobileNumber}
                  onChange={(e) => setMobileNumber(e.target.value)}
                  placeholder={t('track.mobilePlaceholder')}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-[#0D7A6F] focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#0F2942] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#173d61] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {submitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                {t('auth.sendLoginOtpButton')}
              </button>
            </form>
          ) : (
            <form onSubmit={handleVerifyLoginOtp} noValidate className="mt-6 space-y-4">
              <p className="text-xs text-slate-600">
                {t('auth.otp.subtitle')} (<strong>{normalizedMobile}</strong>)
              </p>

              {deliveryMode === 'dev_local_file' && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-900">
                  {t('auth.otp.devLogHint')}
                </div>
              )}

              <div>
                <label htmlFor="login-otp" className="block text-xs font-semibold text-slate-700">
                  {t('auth.otp.inputLabel')}
                </label>
                <input
                  id="login-otp"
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
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#0D7A6F] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#095d54] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {submitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                )}
                {t('auth.verifyLoginButton')}
              </button>

              <div className="flex items-center justify-between pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setStep('mobile');
                    setError('');
                    setInfoMsg('');
                  }}
                  className="text-xs font-semibold text-slate-600 hover:underline"
                >
                  ← {t('common.back')}
                </button>
                <button
                  type="button"
                  disabled={submitting || cooldown > 0}
                  onClick={handleResend}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#0D7A6F] hover:underline disabled:cursor-not-allowed disabled:text-slate-400"
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  {cooldown > 0
                    ? `${t('auth.otp.resendIn')} ${cooldown}s`
                    : t('auth.otp.resendButton')}
                </button>
              </div>
            </form>
          )}

          <p className="mt-5 text-center text-sm text-slate-600">
            {t('auth.noAccount')}{' '}
            <Link to="/register" className="font-semibold text-[#0D7A6F] hover:underline">
              {t('auth.registerLink')}
            </Link>
          </p>
        </div>

        {/* Security & Role Info Card */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-5">
          <div className="flex items-center gap-2 text-[#0F2942]">
            <ShieldCheck className="h-5 w-5 text-[#0D7A6F]" aria-hidden="true" />
            <h2 className="text-base font-bold">{t('auth.rbacInfoTitle')}</h2>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-slate-600">
            {t('auth.rbacInfoDesc')}
          </p>

          <div className="mt-4 space-y-2.5 rounded-xl border border-slate-200 bg-[#F6F8FB] p-4 text-xs">
            <div className="flex items-center gap-2 font-semibold text-[#0F2942]">
              <KeyRound className="h-4 w-4 text-[#0D7A6F]" aria-hidden="true" />
              <span>{t('auth.seededStaffTitle')}</span>
            </div>
            <p className="text-slate-600">
              {t('auth.loginAsOfficer')}:{' '}
              <button
                type="button"
                onClick={() => {
                  setMobileNumber('9800000002');
                  setStep('mobile');
                }}
                className="font-mono font-bold text-[#0F2942] underline"
              >
                9800000002
              </button>
            </p>
            <p className="text-slate-600">
              {t('auth.loginAsAdmin')}:{' '}
              <button
                type="button"
                onClick={() => {
                  setMobileNumber('9800000003');
                  setStep('mobile');
                }}
                className="font-mono font-bold text-[#0F2942] underline"
              >
                9800000003
              </button>
            </p>
            <p className="text-[11px] text-slate-500">{t('auth.seededStaffNote')}</p>
          </div>
        </div>
      </div>
    </div>
  );
};
