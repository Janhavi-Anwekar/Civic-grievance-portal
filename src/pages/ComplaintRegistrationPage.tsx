import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Edit3,
  FileText,
  ImagePlus,
  Loader2,
  Mic,
  PenLine,
  Send,
  Trash2,
  UserCheck,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { ErrorState } from '../components/CommonStates';
import { StatusBadge } from '../components/StatusBadge';
import { VoiceInput } from '../components/VoiceInput';
import { useApp } from '../context/AppContext';
import { DEPARTMENTS } from '../mock-data/departments';
import { ComplaintApiError } from '../services/complaintService';
import type { LanguageCode } from '../types/common';
import type { Complaint, ComplaintAttachment } from '../types/complaint';
import type { GenderOption } from '../types/user';

interface NavigationPrefillState {
  prefillDescription?: string;
  prefillInputMethod?: 'text' | 'voice';
  prefillDepartmentId?: string;
}

export const ComplaintRegistrationPage: React.FC = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const { user, language, submitComplaint } = useApp();

  const navState = (location.state as NavigationPrefillState | null) ?? null;
  const queryDept = searchParams.get('dept') ?? '';

  const [step, setStep] = useState<'form' | 'review' | 'success'>('form');
  const [submittedRecord, setSubmittedRecord] = useState<Complaint | null>(null);
  const [ackMessage, setAckMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');

  // Citizen Fields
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

  // Complaint Fields
  const [inputMethod, setInputMethod] = useState<'text' | 'voice'>(
    navState?.prefillInputMethod ?? 'text'
  );
  const [inputLanguage, setInputLanguage] = useState<LanguageCode>(language);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState(
    navState?.prefillDescription ?? ''
  );
  const [voiceTranscript, setVoiceTranscript] = useState(
    navState?.prefillInputMethod === 'voice'
      ? navState.prefillDescription ?? ''
      : ''
  );
  const [complaintLocation, setComplaintLocation] = useState('');
  const [city, setCity] = useState('');
  const [area, setArea] = useState('');
  const [wardNumber, setWardNumber] = useState('');
  const [durationOfProblem, setDurationOfProblem] = useState('');
  const [affectedCount, setAffectedCount] = useState('');
  const [preferredDepartmentId, setPreferredDepartmentId] = useState(
    queryDept || navState?.prefillDepartmentId || ''
  );
  const [attachments, setAttachments] = useState<ComplaintAttachment[]>([]);

  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (user) {
      setFullName((prev) => prev || user.fullName);
      setMobileNumber((prev) => prev || user.mobileNumber);
      setEmail((prev) => prev || user.email || '');
      setAge((prev) => prev || (user.age ? String(user.age) : ''));
      setGender((prev) => (prev === 'prefer_not_to_say' && user.gender ? user.gender : prev));
      setResidentialAddress((prev) => prev || user.residentialAddress || '');
      setPreferredLanguage(user.preferredLanguage);
    }
  }, [user]);

  useEffect(() => {
    if (queryDept) {
      setPreferredDepartmentId(queryDept);
    }
  }, [queryDept]);

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files) return;
    Array.from(files).forEach((file) => {
      if (!file.type.startsWith('image/')) return;
      const previewUrl = URL.createObjectURL(file);
      const sizeKb = Math.max(1, Math.round(file.size / 1024));
      setAttachments((prev) => [
        ...prev,
        {
          id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          name: file.name,
          previewUrl,
          sizeLabel: `${sizeKb} KB`,
        },
      ]);
    });
    e.target.value = '';
  };

  const removeAttachment = (attId: string) => {
    setAttachments((prev) => prev.filter((a) => a.id !== attId));
  };

  const validateForm = (): boolean => {
    const nextErrors: Record<string, string> = {};
    if (!fullName.trim()) {
      nextErrors.fullName = t('complaintForm.validation.fullNameRequired');
    }
    const digits = mobileNumber.replace(/\D/g, '');
    if (digits.length !== 10) {
      nextErrors.mobileNumber = t('complaintForm.validation.mobileInvalid');
    }
    if (!residentialAddress.trim()) {
      nextErrors.residentialAddress = t('complaintForm.validation.addressRequired');
    }
    if (description.trim().length < 15) {
      nextErrors.description = t('complaintForm.validation.descriptionRequired');
    }
    if (!complaintLocation.trim()) {
      nextErrors.complaintLocation = t('complaintForm.validation.locationRequired');
    }
    if (!city.trim()) {
      nextErrors.city = t('complaintForm.validation.cityRequired');
    }
    if (!area.trim()) {
      nextErrors.area = t('complaintForm.validation.areaRequired');
    }
    if (!durationOfProblem.trim()) {
      nextErrors.durationOfProblem = t('complaintForm.validation.durationRequired');
    }

    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleProceedToReview = (e: React.FormEvent) => {
    e.preventDefault();
    if (validateForm()) {
      setSubmitError('');
      setStep('review');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleConfirmSubmit = async () => {
    if (isSubmitting) return;
    setIsSubmitting(true);
    setSubmitError('');

    try {
      const { complaint, acknowledgement } = await submitComplaint({
        citizenSnapshot: {
          fullName: fullName.trim(),
          mobileNumber: mobileNumber.replace(/\D/g, '').slice(-10),
          email: email.trim() || undefined,
          age: age ? Number(age) : undefined,
          gender,
          residentialAddress: residentialAddress.trim(),
          preferredLanguage,
        },
        title: title.trim() || undefined,
        description: description.trim(),
        inputLanguage,
        location: {
          address: complaintLocation.trim(),
          city: city.trim(),
          area: area.trim(),
          wardNumber: wardNumber.trim() || undefined,
        },
        durationOfProblem: durationOfProblem.trim(),
        affectedCount: affectedCount ? Number(affectedCount) : undefined,
        preferredDepartmentId: preferredDepartmentId || undefined,
        attachments,
        inputMethod,
        voiceTranscript: voiceTranscript || undefined,
      });

      setSubmittedRecord(complaint);
      setAckMessage(acknowledgement.acknowledgement);
      setStep('success');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      if (err instanceof ComplaintApiError) {
        if (err.isNetworkError) {
          setSubmitError(t('complaintForm.networkUnavailable'));
        } else if (err.validationMessages.length > 0) {
          setSubmitError(err.validationMessages.join(' | '));
        } else {
          setSubmitError(err.message);
        }
      } else {
        setSubmitError(t('complaintForm.networkUnavailable'));
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const resetFormForNew = () => {
    setTitle('');
    setDescription('');
    setVoiceTranscript('');
    setComplaintLocation('');
    setCity('');
    setArea('');
    setWardNumber('');
    setDurationOfProblem('');
    setAffectedCount('');
    setAttachments([]);
    setErrors({});
    setSubmitError('');
    setAckMessage('');
    setSubmittedRecord(null);
    setStep('form');
  };

  const selectedDepartmentObj = preferredDepartmentId
    ? DEPARTMENTS.find((d) => d.id === preferredDepartmentId)
    : undefined;

  if (step === 'success' && submittedRecord) {
    const assignedDept = DEPARTMENTS.find(
      (d) => d.id === submittedRecord.departmentId
    );
    return (
      <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
        <div className="rounded-2xl border border-emerald-200 bg-white p-6 shadow-xs sm:p-8">
          <div className="flex flex-col items-center text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
              <CheckCircle2 className="h-8 w-8" aria-hidden="true" />
            </div>
            <span className="mt-4 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800 border border-emerald-200">
              {t('complaintForm.success.badge')}
            </span>
            <h1 className="mt-3 text-2xl font-bold text-[#0F2942]">
              {t('complaintForm.success.title')}
            </h1>
            <p className="mt-2 max-w-lg text-sm text-slate-600">
              {t('complaintForm.success.subtitle')}
            </p>
          </div>

          <div className="mt-6 grid gap-4 rounded-xl border border-slate-200 bg-[#F6F8FB] p-5 sm:grid-cols-3">
            <div>
              <p className="text-xs font-medium text-slate-500">
                {t('complaintForm.success.complaintIdLabel')}
              </p>
              <p className="mt-1 font-mono text-base font-bold text-[#0F2942]">
                {submittedRecord.id}
              </p>
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500">
                {t('complaintForm.success.statusLabel')}
              </p>
              <div className="mt-1">
                <StatusBadge status={submittedRecord.status} />
              </div>
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500">
                {t('complaintForm.success.assignedNote')}
              </p>
              <p className="mt-1 text-sm font-semibold text-slate-800">
                {assignedDept ? assignedDept.name[language] : t('complaintForm.letAiDecide')}
              </p>
            </div>
            {ackMessage && (
              <div className="border-t border-slate-200 pt-3 sm:col-span-3">
                <p className="text-xs font-medium text-slate-500">
                  {t('complaintForm.success.acknowledgementLabel')}
                </p>
                <p className="mt-1 text-sm text-slate-700">{ackMessage}</p>
              </div>
            )}
          </div>

          <div className="mt-7 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() =>
                navigate(
                  `/track?id=${encodeURIComponent(submittedRecord.id)}&mobile=${encodeURIComponent(
                    submittedRecord.citizenSnapshot.mobileNumber
                  )}`
                )
              }
              className="rounded-xl bg-[#0F2942] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#173d61]"
            >
              {t('complaintForm.success.trackNow')}
            </button>
            {user && (
              <Link
                to={`/profile/complaints/${submittedRecord.id}`}
                className="rounded-xl bg-[#0D7A6F] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#095d54]"
              >
                {t('complaintForm.success.viewProfile')}
              </Link>
            )}
            <button
              type="button"
              onClick={resetFormForNew}
              className="rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              {t('complaintForm.success.registerAnother')}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-[#0F2942] sm:text-3xl">
          {t('complaintForm.title')}
        </h1>
        <p className="mt-1.5 text-sm text-slate-600">
          {t('complaintForm.subtitle')}
        </p>
      </div>

      {/* Stepper */}
      <div className="mt-6 grid grid-cols-3 gap-2 rounded-xl border border-slate-200 bg-white p-2 text-xs font-semibold">
        <div
          className={`rounded-lg px-3 py-2 text-center ${
            step === 'form'
              ? 'bg-[#0F2942] text-white'
              : 'bg-emerald-50 text-emerald-800'
          }`}
        >
          {t('complaintForm.step1')}
        </div>
        <div
          className={`rounded-lg px-3 py-2 text-center ${
            step === 'form'
              ? 'bg-[#0D7A6F]/15 text-[#0D7A6F]'
              : 'bg-emerald-50 text-emerald-800'
          }`}
        >
          {t('complaintForm.step2')}
        </div>
        <div
          className={`rounded-lg px-3 py-2 text-center ${
            step === 'review'
              ? 'bg-[#0F2942] text-white'
              : 'bg-slate-100 text-slate-500'
          }`}
        >
          {t('complaintForm.step3')}
        </div>
      </div>

      {step === 'form' ? (
        <form onSubmit={handleProceedToReview} noValidate className="mt-6 space-y-6">
          {user && (
            <div className="flex items-center gap-2.5 rounded-xl border border-teal-200 bg-[#E6F4F2] px-4 py-3 text-xs font-medium text-[#0F2942]">
              <UserCheck className="h-4 w-4 shrink-0 text-[#0D7A6F]" aria-hidden="true" />
              <span>{t('complaintForm.autofillBanner')}</span>
            </div>
          )}

          {/* Section A: Citizen Information */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
            <h2 className="border-b border-slate-100 pb-3 text-lg font-bold text-[#0F2942]">
              {t('complaintForm.citizenSection')}
            </h2>

            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="cf-fullname" className="block text-xs font-semibold text-slate-700">
                  {t('complaintForm.fullName')} *
                </label>
                <input
                  id="cf-fullname"
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-[#0D7A6F] focus:outline-none"
                />
                {errors.fullName && (
                  <p className="mt-1 text-xs text-rose-600">{errors.fullName}</p>
                )}
              </div>

              <div>
                <label htmlFor="cf-mobile" className="block text-xs font-semibold text-slate-700">
                  {t('complaintForm.mobileNumber')} *
                </label>
                <input
                  id="cf-mobile"
                  type="tel"
                  inputMode="numeric"
                  maxLength={10}
                  value={mobileNumber}
                  onChange={(e) => setMobileNumber(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-[#0D7A6F] focus:outline-none"
                />
                {errors.mobileNumber && (
                  <p className="mt-1 text-xs text-rose-600">{errors.mobileNumber}</p>
                )}
              </div>

              <div>
                <label htmlFor="cf-age" className="block text-xs font-semibold text-slate-700">
                  {t('complaintForm.age')}{' '}
                  <span className="font-normal text-slate-400">({t('common.optional')})</span>
                </label>
                <input
                  id="cf-age"
                  type="number"
                  min={1}
                  max={120}
                  value={age}
                  onChange={(e) => setAge(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-[#0D7A6F] focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="cf-gender" className="block text-xs font-semibold text-slate-700">
                  {t('complaintForm.gender')}
                </label>
                <select
                  id="cf-gender"
                  value={gender}
                  onChange={(e) => setGender(e.target.value as GenderOption)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm focus:border-[#0D7A6F] focus:outline-none"
                >
                  <option value="male">{t('complaintForm.genders.male')}</option>
                  <option value="female">{t('complaintForm.genders.female')}</option>
                  <option value="other">{t('complaintForm.genders.other')}</option>
                  <option value="prefer_not_to_say">
                    {t('complaintForm.genders.prefer_not_to_say')}
                  </option>
                </select>
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="cf-address" className="block text-xs font-semibold text-slate-700">
                  {t('complaintForm.residentialAddress')} *
                </label>
                <input
                  id="cf-address"
                  type="text"
                  value={residentialAddress}
                  onChange={(e) => setResidentialAddress(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-[#0D7A6F] focus:outline-none"
                />
                {errors.residentialAddress && (
                  <p className="mt-1 text-xs text-rose-600">{errors.residentialAddress}</p>
                )}
              </div>

              <div>
                <label htmlFor="cf-pref-lang" className="block text-xs font-semibold text-slate-700">
                  {t('complaintForm.preferredLanguage')}
                </label>
                <select
                  id="cf-pref-lang"
                  value={preferredLanguage}
                  onChange={(e) => setPreferredLanguage(e.target.value as LanguageCode)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm focus:border-[#0D7A6F] focus:outline-none"
                >
                  <option value="en">English</option>
                  <option value="hi">हिंदी (Hindi)</option>
                  <option value="mr">मराठी (Marathi)</option>
                </select>
              </div>

              <div>
                <label htmlFor="cf-email" className="block text-xs font-semibold text-slate-700">
                  {t('complaintForm.email')}{' '}
                  <span className="font-normal text-slate-400">({t('common.optional')})</span>
                </label>
                <input
                  id="cf-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-[#0D7A6F] focus:outline-none"
                />
              </div>
            </div>
          </section>

          {/* Section B & C: Complaint Details & Voice Input */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
              <h2 className="text-lg font-bold text-[#0F2942]">
                {t('complaintForm.complaintSection')}
              </h2>

              <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-1">
                <button
                  type="button"
                  onClick={() => setInputMethod('text')}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                    inputMethod === 'text'
                      ? 'bg-[#0F2942] text-white'
                      : 'text-slate-700 hover:bg-slate-200/60'
                  }`}
                >
                  <PenLine className="h-3.5 w-3.5" aria-hidden="true" />
                  {t('complaintForm.inputModeText')}
                </button>
                <button
                  type="button"
                  onClick={() => setInputMethod('voice')}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                    inputMethod === 'voice'
                      ? 'bg-[#0D7A6F] text-white'
                      : 'text-slate-700 hover:bg-slate-200/60'
                  }`}
                >
                  <Mic className="h-3.5 w-3.5" aria-hidden="true" />
                  {t('complaintForm.inputModeVoice')}
                </button>
              </div>
            </div>

            {inputMethod === 'voice' && (
              <div className="mt-4">
                <VoiceInput
                  defaultLanguage={inputLanguage}
                  initialTranscript={voiceTranscript}
                  onApplyTranscript={(transcriptText, voiceLang) => {
                    setVoiceTranscript(transcriptText);
                    setDescription(transcriptText);
                    setInputLanguage(voiceLang);
                  }}
                />
              </div>
            )}

            <div className="mt-5 space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="cf-input-lang" className="block text-xs font-semibold text-slate-700">
                    {t('complaintForm.complaintInputLanguage')}
                  </label>
                  <select
                    id="cf-input-lang"
                    value={inputLanguage}
                    onChange={(e) => setInputLanguage(e.target.value as LanguageCode)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm focus:border-[#0D7A6F] focus:outline-none"
                  >
                    <option value="en">English</option>
                    <option value="hi">हिंदी (Hindi)</option>
                    <option value="mr">मराठी (Marathi)</option>
                  </select>
                  <p className="mt-1 text-[11px] text-slate-500">
                    {t('complaintForm.complaintInputLanguageHint')}
                  </p>
                </div>

                <div>
                  <label htmlFor="cf-dept" className="block text-xs font-semibold text-slate-700">
                    {t('complaintForm.preferredDepartment')}{' '}
                    <span className="font-normal text-slate-400">({t('common.optional')})</span>
                  </label>
                  <select
                    id="cf-dept"
                    value={preferredDepartmentId}
                    onChange={(e) => setPreferredDepartmentId(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm focus:border-[#0D7A6F] focus:outline-none"
                  >
                    <option value="">{t('complaintForm.letAiDecide')}</option>
                    {DEPARTMENTS.map((dept) => (
                      <option key={dept.id} value={dept.id}>
                        {dept.number}. {dept.name[language]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="cf-title" className="block text-xs font-semibold text-slate-700">
                  {t('complaintForm.complaintTitle')}{' '}
                  <span className="font-normal text-slate-400">({t('common.optional')})</span>
                </label>
                <input
                  id="cf-title"
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={t('complaintForm.complaintTitlePlaceholder')}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-[#0D7A6F] focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="cf-desc" className="block text-xs font-semibold text-slate-700">
                  {t('complaintForm.complaintDescription')} *
                </label>
                <textarea
                  id="cf-desc"
                  rows={5}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder={t('complaintForm.complaintDescriptionPlaceholder')}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-[#0D7A6F] focus:outline-none"
                />
                {errors.description && (
                  <p className="mt-1 text-xs text-rose-600">{errors.description}</p>
                )}
              </div>

              {/* Location Sub-grid */}
              <div className="border-t border-slate-100 pt-4">
                <h3 className="text-sm font-bold text-[#0F2942]">
                  {t('complaintForm.locationSection')}
                </h3>
                <div className="mt-3 grid gap-4 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <label htmlFor="cf-loc" className="block text-xs font-semibold text-slate-700">
                      {t('complaintForm.complaintLocation')} *
                    </label>
                    <input
                      id="cf-loc"
                      type="text"
                      value={complaintLocation}
                      onChange={(e) => setComplaintLocation(e.target.value)}
                      placeholder={t('complaintForm.complaintLocationPlaceholder')}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-[#0D7A6F] focus:outline-none"
                    />
                    {errors.complaintLocation && (
                      <p className="mt-1 text-xs text-rose-600">
                        {errors.complaintLocation}
                      </p>
                    )}
                  </div>

                  <div>
                    <label htmlFor="cf-city" className="block text-xs font-semibold text-slate-700">
                      {t('complaintForm.city')} *
                    </label>
                    <input
                      id="cf-city"
                      type="text"
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-[#0D7A6F] focus:outline-none"
                    />
                    {errors.city && (
                      <p className="mt-1 text-xs text-rose-600">{errors.city}</p>
                    )}
                  </div>

                  <div>
                    <label htmlFor="cf-area" className="block text-xs font-semibold text-slate-700">
                      {t('complaintForm.area')} *
                    </label>
                    <input
                      id="cf-area"
                      type="text"
                      value={area}
                      onChange={(e) => setArea(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-[#0D7A6F] focus:outline-none"
                    />
                    {errors.area && (
                      <p className="mt-1 text-xs text-rose-600">{errors.area}</p>
                    )}
                  </div>

                  <div>
                    <label htmlFor="cf-ward" className="block text-xs font-semibold text-slate-700">
                      {t('complaintForm.wardNumber')}{' '}
                      <span className="font-normal text-slate-400">({t('common.optional')})</span>
                    </label>
                    <input
                      id="cf-ward"
                      type="text"
                      value={wardNumber}
                      onChange={(e) => setWardNumber(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-[#0D7A6F] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label htmlFor="cf-duration" className="block text-xs font-semibold text-slate-700">
                      {t('complaintForm.duration')} *
                    </label>
                    <input
                      id="cf-duration"
                      type="text"
                      value={durationOfProblem}
                      onChange={(e) => setDurationOfProblem(e.target.value)}
                      placeholder={t('complaintForm.durationPlaceholder')}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-[#0D7A6F] focus:outline-none"
                    />
                    {errors.durationOfProblem && (
                      <p className="mt-1 text-xs text-rose-600">
                        {errors.durationOfProblem}
                      </p>
                    )}
                  </div>

                  <div>
                    <label htmlFor="cf-affected" className="block text-xs font-semibold text-slate-700">
                      {t('complaintForm.affectedCount')}{' '}
                      <span className="font-normal text-slate-400">({t('common.optional')})</span>
                    </label>
                    <input
                      id="cf-affected"
                      type="number"
                      min={1}
                      value={affectedCount}
                      onChange={(e) => setAffectedCount(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-[#0D7A6F] focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              {/* Supporting Images */}
              <div className="border-t border-slate-100 pt-4">
                <label className="block text-xs font-semibold text-slate-700">
                  {t('complaintForm.uploadImages')}{' '}
                  <span className="font-normal text-slate-400">({t('common.optional')})</span>
                </label>
                <p className="mt-0.5 text-xs text-slate-500">
                  {t('complaintForm.uploadHint')}
                </p>

                <label className="mt-2.5 inline-flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-4 py-2.5 text-xs font-semibold text-[#0F2942] hover:bg-slate-100">
                  <ImagePlus className="h-4 w-4 text-[#0D7A6F]" aria-hidden="true" />
                  <span>{t('complaintForm.uploadImages')}</span>
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    onChange={handleImageUpload}
                    className="sr-only"
                  />
                </label>

                {attachments.length > 0 && (
                  <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
                    {attachments.map((att) => (
                      <div
                        key={att.id}
                        className="relative overflow-hidden rounded-lg border border-slate-200 bg-slate-50 p-1.5"
                      >
                        <img
                          src={att.previewUrl}
                          alt={att.name}
                          className="h-24 w-full rounded object-cover"
                        />
                        <div className="mt-1 flex items-center justify-between gap-1 px-1">
                          <span className="truncate text-[11px] text-slate-700">
                            {att.name}
                          </span>
                          <button
                            type="button"
                            onClick={() => removeAttachment(att.id)}
                            aria-label={`${t('complaintForm.removeImage')} ${att.name}`}
                            className="text-rose-600 hover:text-rose-800"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </section>

          <div className="flex justify-end">
            <button
              type="submit"
              className="inline-flex items-center gap-2 rounded-xl bg-[#0F2942] px-6 py-3 text-sm font-semibold text-white shadow-xs transition hover:bg-[#173d61]"
            >
              <FileText className="h-4 w-4" aria-hidden="true" />
              {t('complaintForm.reviewButton')}
            </button>
          </div>
        </form>
      ) : (
        /* Section D: Review & Confirmation */
        <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8">
          <h2 className="text-xl font-bold text-[#0F2942]">
            {t('complaintForm.reviewTitle')}
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            {t('complaintForm.reviewSubtitle')}
          </p>

          <div className="mt-6 space-y-5">
            <div className="rounded-xl border border-slate-200 bg-[#F6F8FB] p-4">
              <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">
                {t('complaintForm.citizenSection')}
              </h3>
              <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
                <div>
                  <dt className="text-xs text-slate-500">{t('complaintForm.fullName')}</dt>
                  <dd className="font-semibold text-slate-900">{fullName}</dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">{t('complaintForm.mobileNumber')}</dt>
                  <dd className="font-semibold text-slate-900">{mobileNumber}</dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">{t('complaintForm.residentialAddress')}</dt>
                  <dd className="font-medium text-slate-800">{residentialAddress}</dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">{t('complaintForm.preferredLanguage')}</dt>
                  <dd className="font-medium text-slate-800">
                    {t(`languages.${preferredLanguage}`)}
                  </dd>
                </div>
                {email.trim() && (
                  <div>
                    <dt className="text-xs text-slate-500">{t('complaintForm.email')}</dt>
                    <dd className="font-medium text-slate-800">{email.trim()}</dd>
                  </div>
                )}
              </dl>
            </div>

            <div className="rounded-xl border border-slate-200 bg-[#F6F8FB] p-4">
              <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">
                {t('complaintForm.complaintSection')}
              </h3>
              <dl className="mt-3 space-y-3 text-sm">
                <div>
                  <dt className="text-xs text-slate-500">{t('complaintForm.preferredDepartment')}</dt>
                  <dd className="font-semibold text-[#0D7A6F]">
                    {selectedDepartmentObj
                      ? selectedDepartmentObj.name[language]
                      : t('complaintForm.letAiDecide')}
                  </dd>
                </div>
                {title && (
                  <div>
                    <dt className="text-xs text-slate-500">{t('complaintForm.complaintTitle')}</dt>
                    <dd className="font-semibold text-slate-900">{title}</dd>
                  </div>
                )}
                <div>
                  <dt className="text-xs text-slate-500">{t('complaintForm.complaintDescription')}</dt>
                  <dd className="mt-1 whitespace-pre-line rounded-lg border border-slate-200 bg-white p-3 text-slate-800">
                    {description}
                  </dd>
                </div>
                <div className="grid gap-3 sm:grid-cols-3">
                  <div>
                    <dt className="text-xs text-slate-500">{t('complaintForm.complaintLocation')}</dt>
                    <dd className="font-medium text-slate-900">{complaintLocation}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500">
                      {t('complaintForm.area')} / {t('complaintForm.city')}
                    </dt>
                    <dd className="font-medium text-slate-900">
                      {area}, {city} {wardNumber ? `(${wardNumber})` : ''}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500">{t('complaintForm.duration')}</dt>
                    <dd className="font-medium text-slate-900">{durationOfProblem}</dd>
                  </div>
                </div>
                {attachments.length > 0 && (
                  <div>
                    <dt className="text-xs text-slate-500">{t('complaintForm.uploadImages')}</dt>
                    <dd className="mt-1.5 flex flex-wrap gap-2">
                      {attachments.map((att) => (
                        <span
                          key={att.id}
                          className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs text-slate-700"
                        >
                          {att.name} ({att.sizeLabel})
                        </span>
                      ))}
                    </dd>
                  </div>
                )}
              </dl>
            </div>
          </div>

          {submitError && (
            <div className="mt-5">
              <ErrorState
                title={t('complaintForm.submitErrorTitle')}
                message={submitError}
              />
            </div>
          )}

          <div className="mt-7 flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => {
                setSubmitError('');
                setStep('form');
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <Edit3 className="h-4 w-4" aria-hidden="true" />
              {t('complaintForm.editButton')}
            </button>

            <button
              type="button"
              disabled={isSubmitting}
              onClick={handleConfirmSubmit}
              className="inline-flex items-center gap-2 rounded-xl bg-[#0D7A6F] px-6 py-3 text-sm font-semibold text-white shadow-xs transition hover:bg-[#095d54] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isSubmitting ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Send className="h-4 w-4" aria-hidden="true" />
              )}
              {isSubmitting
                ? t('complaintForm.submittingButton')
                : t('complaintForm.confirmSubmitButton')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
