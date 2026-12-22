import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Edit3,
  FileText,
  ImagePlus,
  KeyRound,
  Loader2,
  Mic,
  PenLine,
  RefreshCw,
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
import {
  ComplaintApiError,
  complaintService,
} from '../services/complaintService';
import type { VoiceExtractResult } from '../services/voiceService';
import type { LanguageCode } from '../types/common';
import type { Complaint, ComplaintAttachment } from '../types/complaint';
import type { GenderOption } from '../types/user';

function createDraftIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `draft-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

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

  const [step, setStep] = useState<'choose' | 'voice' | 'form' | 'review' | 'otp' | 'success'>(() => {
    if (user) return 'form';
    if (navState?.prefillInputMethod === 'voice') return 'voice';
    if (navState?.prefillInputMethod === 'text') return 'form';
    return 'choose';
  });
  const [submittedRecord, setSubmittedRecord] = useState<Complaint | null>(null);
  const [ackMessage, setAckMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');

  // Guest / Logged-out OTP state
  const [guestSubmissionToken, setGuestSubmissionToken] = useState('');
  const [otpDeliveryMode, setOtpDeliveryMode] = useState<'sms' | 'dev_local_file'>('dev_local_file');
  const [guestOtp, setGuestOtp] = useState('');
  const [otpCooldown, setOtpCooldown] = useState(0);
  const [otpInfoMessage, setOtpInfoMessage] = useState('');
  const [missingVoiceFields, setMissingVoiceFields] = useState<string[]>([]);
  const [voiceValidationErrors, setVoiceValidationErrors] = useState<Record<string, string>>({});
  const [voiceExtractedOnce, setVoiceExtractedOnce] = useState(false);
  const [showFollowupVoice, setShowFollowupVoice] = useState(false);
  const [showDirectFill, setShowDirectFill] = useState(false);
  const [correctionFields, setCorrectionFields] = useState<string[]>([]);
  const [isEditingReview, setIsEditingReview] = useState(false);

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
  const [category, setCategory] = useState('');
  const [subcategory, setSubcategory] = useState('');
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
  const [idempotencyKey, setIdempotencyKey] = useState<string>(() =>
    createDraftIdempotencyKey()
  );

  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (user) {
      setFullName(user.fullName);
      setMobileNumber(user.mobileNumber);
      setEmail(user.email || '');
      setAge(user.age ? String(user.age) : '');
      setGender(user.gender ?? 'prefer_not_to_say');
      setResidentialAddress(user.residentialAddress || '');
      setPreferredLanguage(user.preferredLanguage);
      setStep((prev) => (prev === 'choose' || prev === 'voice' ? 'form' : prev));
    }
  }, [user]);

  useEffect(() => {
    if (queryDept) {
      setPreferredDepartmentId(queryDept);
    }
  }, [queryDept]);

  useEffect(() => {
    if (otpCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setOtpCooldown((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [otpCooldown]);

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

  const computeValidationState = (): {
    nextErrors: Record<string, string>;
    missingKeys: string[];
  } => {
    const nextErrors: Record<string, string> = {};
    const missingKeys: string[] = [];

    if (!user) {
      if (fullName.trim().length < 2) {
        nextErrors.fullName = t('complaintForm.validation.fullNameRequired');
        missingKeys.push('fullName');
      }
      const digits = mobileNumber.replace(/\D/g, '');
      const normalized = digits.length === 12 && digits.startsWith('91') ? digits.slice(2) : digits;
      if (!/^[6-9]\d{9}$/.test(normalized)) {
        nextErrors.mobileNumber = t('complaintForm.validation.mobileInvalid');
        missingKeys.push('mobileNumber');
      }
      if (email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
        nextErrors.email = t('complaintForm.validation.emailInvalid');
      }
      if (residentialAddress.trim().length < 5) {
        nextErrors.residentialAddress = t('complaintForm.validation.addressRequired');
        missingKeys.push('residentialAddress');
      }
      if (category.trim().length < 2) {
        nextErrors.category = t('complaintForm.validation.categoryRequired');
        missingKeys.push('category');
      }
      if (subcategory.trim().length < 2) {
        nextErrors.subcategory = t('complaintForm.validation.subcategoryRequired');
        missingKeys.push('subcategory');
      }
    }
    if (description.trim().length < 15) {
      nextErrors.description = t('complaintForm.validation.descriptionRequired');
      missingKeys.push('description');
    }
    if (complaintLocation.trim().length < 3) {
      nextErrors.complaintLocation = t('complaintForm.validation.locationRequired');
      missingKeys.push('locationAddress');
    }
    if (city.trim().length < 2) {
      nextErrors.city = t('complaintForm.validation.cityRequired');
      missingKeys.push('city');
    }
    if (area.trim().length < 2) {
      nextErrors.area = t('complaintForm.validation.areaRequired');
      missingKeys.push('area');
    }
    if (!durationOfProblem.trim()) {
      nextErrors.durationOfProblem = t('complaintForm.validation.durationRequired');
      missingKeys.push('durationOfProblem');
    }

    return { nextErrors, missingKeys };
  };

  const validateForm = (): boolean => {
    const { nextErrors, missingKeys } = computeValidationState();
    setErrors(nextErrors);
    setMissingVoiceFields(missingKeys);
    return Object.keys(nextErrors).length === 0;
  };

  const liveMissingFields = (() => {
    const { missingKeys } = computeValidationState();
    return Array.from(new Set([...missingKeys]));
  })();

  const getFieldLabel = (key: string): string => {
    const translated = t(`complaintForm.fieldLabels.${key}`);
    return translated.startsWith('complaintForm.fieldLabels.') ? key : translated;
  };

  const buildCurrentVoiceContext = (
    targetFields?: string[],
    overwriteFields?: string[]
  ) => ({
    existingCitizen: user
      ? undefined
      : {
          fullName: fullName.trim() || null,
          mobileNumber: mobileNumber.trim() || null,
          email: email.trim() || null,
          age: age ? Number(age) : null,
          gender,
          residentialAddress: residentialAddress.trim() || null,
        },
    existingComplaint: {
      title: title.trim() || null,
      description: description.trim() || null,
      category: category.trim() || null,
      subcategory: subcategory.trim() || null,
      locationAddress: complaintLocation.trim() || null,
      city: city.trim() || null,
      area: area.trim() || null,
      wardNumber: wardNumber.trim() || null,
      durationOfProblem: durationOfProblem.trim() || null,
      affectedCount: affectedCount ? Number(affectedCount) : null,
      preferredDepartmentId: preferredDepartmentId || null,
    },
    targetFields,
    overwriteFields,
  });

  const handleProceedToReview = (e: React.FormEvent) => {
    e.preventDefault();
    if (validateForm()) {
      setSubmitError('');
      setStep('review');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const buildPayloadObject = () => ({
    citizenSnapshot: user
      ? undefined
      : {
          fullName: fullName.trim(),
          mobileNumber: mobileNumber.replace(/\D/g, '').slice(-10),
          email: email.trim() || undefined,
          age: age ? Number(age) : undefined,
          gender,
          residentialAddress: residentialAddress.trim(),
          preferredLanguage,
        },
    title: title.trim() || undefined,
    category: category.trim() || undefined,
    subcategory: subcategory.trim() || undefined,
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
    idempotencyKey,
  });

  const handleApiError = (err: unknown) => {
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
  };

  const handleConfirmSubmit = async () => {
    if (isSubmitting) return;
    if (!validateForm()) {
      setIsEditingReview(true);
      setSubmitError(t('complaintForm.missingExtractedTitle'));
      return;
    }
    setIsSubmitting(true);
    setSubmitError('');
    setIsEditingReview(false);
    const payload = buildPayloadObject();

    try {
      if (user) {
        const { complaint, acknowledgement } = await submitComplaint(payload);
        setSubmittedRecord(complaint);
        setAckMessage(acknowledgement.acknowledgement);
        setStep('success');
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else {
        const dispatch = await complaintService.initiateGuestComplaint({
          ...payload,
          citizenSnapshot: payload.citizenSnapshot!,
          idempotencyKey,
        });
        setGuestSubmissionToken(dispatch.submissionToken);
        setOtpDeliveryMode(dispatch.deliveryMode);
        setOtpCooldown(dispatch.resendCooldownSeconds);
        setGuestOtp('');
        setOtpInfoMessage('');
        setStep('otp');
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    } catch (err) {
      handleApiError(err);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleVerifyGuestOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    const cleanedOtp = guestOtp.trim();
    if (!/^\d{6}$/.test(cleanedOtp)) {
      setSubmitError(t('complaintForm.otpStep.invalidFormat'));
      return;
    }

    setIsSubmitting(true);
    setSubmitError('');
    const payload = buildPayloadObject();
    try {
      const ack = await complaintService.verifyGuestComplaintOtp(
        guestSubmissionToken,
        cleanedOtp
      );
      const created = complaintService.buildComplaintFromApiAck(payload, ack, null);
      setSubmittedRecord(created);
      setAckMessage(ack.acknowledgement);
      setStep('success');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      handleApiError(err);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResendGuestOtp = async () => {
    if (otpCooldown > 0 || !guestSubmissionToken || isSubmitting) return;
    setSubmitError('');
    setOtpInfoMessage('');
    try {
      const res = await complaintService.resendGuestComplaintOtp(guestSubmissionToken);
      setOtpCooldown(res.resendCooldownSeconds);
      setOtpDeliveryMode(res.deliveryMode);
      setOtpInfoMessage(t('complaintForm.otpStep.resentMessage'));
    } catch (err) {
      handleApiError(err);
    }
  };

  const handleApplyVoiceExtraction = (
    extracted: VoiceExtractResult,
    transcriptText: string,
    voiceLang: LanguageCode
  ) => {
    setVoiceTranscript((prev) =>
      prev && voiceExtractedOnce ? `${prev}\n${transcriptText}` : transcriptText
    );
    setInputLanguage(voiceLang);

    const { citizenFields, complaintFields, missingFields, validationErrors } = extracted;

    // Never overwrite authenticated DB user profile from voice extraction.
    // Backend already merges existing valid fields and updates only missing or explicitly targeted fields.
    if (!user) {
      if (citizenFields.fullName) setFullName(citizenFields.fullName);
      if (citizenFields.mobileNumber) setMobileNumber(citizenFields.mobileNumber);
      if (citizenFields.email) setEmail(citizenFields.email);
      if (citizenFields.age) setAge(String(citizenFields.age));
      if (citizenFields.gender) {
        setGender(citizenFields.gender as GenderOption);
      }
      if (citizenFields.residentialAddress) {
        setResidentialAddress(citizenFields.residentialAddress);
      }
    }

    if (complaintFields.title) setTitle(complaintFields.title);
    if (complaintFields.description) setDescription(complaintFields.description);
    if (complaintFields.category) setCategory(complaintFields.category);
    if (complaintFields.subcategory) setSubcategory(complaintFields.subcategory);
    if (complaintFields.locationAddress) {
      setComplaintLocation(complaintFields.locationAddress);
    }
    if (complaintFields.city) setCity(complaintFields.city);
    if (complaintFields.area) setArea(complaintFields.area);
    if (complaintFields.wardNumber) setWardNumber(complaintFields.wardNumber);
    if (complaintFields.durationOfProblem) {
      setDurationOfProblem(complaintFields.durationOfProblem);
    }
    if (complaintFields.affectedCount) {
      setAffectedCount(String(complaintFields.affectedCount));
    }
    if (complaintFields.preferredDepartmentId) {
      setPreferredDepartmentId(complaintFields.preferredDepartmentId);
    }

    setMissingVoiceFields(missingFields);
    setVoiceValidationErrors(validationErrors);
    setVoiceExtractedOnce(true);
    setCorrectionFields([]);
    setErrors({});
    if (missingFields.length === 0) {
      setShowFollowupVoice(false);
      setShowDirectFill(false);
      if (!user && extracted.validated) {
        setSubmitError('');
        setStep('review');
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    }
  };

  const toggleCorrectionField = (key: string) => {
    setCorrectionFields((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const isFieldFlagged = (field: string) => missingVoiceFields.includes(field);

  const resetFormForNew = () => {
    setTitle('');
    setCategory('');
    setSubcategory('');
    setDescription('');
    setVoiceTranscript('');
    setComplaintLocation('');
    setCity('');
    setArea('');
    setWardNumber('');
    setDurationOfProblem('');
    setAffectedCount('');
    setAttachments([]);
    setIdempotencyKey(createDraftIdempotencyKey());
    setGuestSubmissionToken('');
    setGuestOtp('');
    setOtpCooldown(0);
    setOtpInfoMessage('');
    setMissingVoiceFields([]);
    setVoiceValidationErrors({});
    setVoiceExtractedOnce(false);
    setShowFollowupVoice(false);
    setShowDirectFill(false);
    setCorrectionFields([]);
    setIsEditingReview(false);
    setErrors({});
    setSubmitError('');
    setAckMessage('');
    setSubmittedRecord(null);
    setStep(user ? 'form' : 'choose');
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
            step === 'choose' || step === 'form' || step === 'voice'
              ? 'bg-[#0F2942] text-white'
              : 'bg-emerald-50 text-emerald-800'
          }`}
        >
          {t('complaintForm.step1')}
        </div>
        <div
          className={`rounded-lg px-3 py-2 text-center ${
            step === 'choose'
              ? 'bg-slate-100 text-slate-500'
              : step === 'form' || step === 'voice'
                ? 'bg-[#0D7A6F]/15 text-[#0D7A6F]'
                : 'bg-emerald-50 text-emerald-800'
          }`}
        >
          {t('complaintForm.step2')}
        </div>
        <div
          className={`rounded-lg px-3 py-2 text-center ${
            step === 'review' || step === 'otp'
              ? 'bg-[#0F2942] text-white'
              : 'bg-slate-100 text-slate-500'
          }`}
        >
          {user ? t('complaintForm.step3') : t('complaintForm.step3Guest')}
        </div>
      </div>

      {step === 'choose' && !user ? (
        /* PART 1: Initial Input Method Choice for Unregistered Citizens */
        <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8">
          <h2 className="text-xl font-bold text-[#0F2942]">
            {t('complaintForm.chooseHeading')}
          </h2>
          <p className="mt-1.5 text-sm text-slate-600">
            {t('complaintForm.chooseSubtitle')}
          </p>

          <div className="mt-6 grid gap-5 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => {
                setInputMethod('voice');
                setStep('voice');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="flex flex-col items-start rounded-2xl border-2 border-[#0D7A6F]/30 bg-[#E6F4F2]/40 p-6 text-left transition hover:border-[#0D7A6F] hover:bg-[#E6F4F2]"
            >
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#0D7A6F] text-white shadow-xs">
                <Mic className="h-6 w-6" aria-hidden="true" />
              </div>
              <h3 className="mt-4 text-lg font-bold text-[#0F2942]">
                {t('complaintForm.optionVoiceTitle')}
              </h3>
              <p className="mt-1.5 text-sm text-slate-600">
                {t('complaintForm.optionVoiceDesc')}
              </p>
              <span className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-[#0D7A6F]">
                {t('complaintForm.optionVoiceAction')} →
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setInputMethod('text');
                setStep('form');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="flex flex-col items-start rounded-2xl border-2 border-slate-200 bg-slate-50/70 p-6 text-left transition hover:border-[#0F2942] hover:bg-white"
            >
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#0F2942] text-white shadow-xs">
                <PenLine className="h-6 w-6" aria-hidden="true" />
              </div>
              <h3 className="mt-4 text-lg font-bold text-[#0F2942]">
                {t('complaintForm.optionTextTitle')}
              </h3>
              <p className="mt-1.5 text-sm text-slate-600">
                {t('complaintForm.optionTextDesc')}
              </p>
              <span className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-[#0F2942]">
                {t('complaintForm.optionTextAction')} →
              </span>
            </button>
          </div>
        </div>
      ) : step === 'voice' && !user ? (
        /* PART 2: Dedicated Voice Complaint Flow for Unregistered Citizens */
        <div className="mt-6 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setStep('choose')}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F2942] hover:underline"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              {t('complaintForm.changeMethod')}
            </button>

            <button
              type="button"
              onClick={() => {
                setInputMethod('text');
                setStep('form');
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <PenLine className="h-3.5 w-3.5" aria-hidden="true" />
              {t('complaintForm.optionTextTitle')}
            </button>
          </div>

          {/* Step 1: Language Selection */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
            <h2 className="text-base font-bold text-[#0F2942]">
              {t('complaintForm.voiceLanguageHeading')}
            </h2>
            <p className="mt-1 text-xs text-slate-600">
              {t('complaintForm.voiceLanguageHint')}
            </p>
            <div className="mt-3 grid grid-cols-3 gap-2.5 sm:max-w-md">
              {(
                [
                  { code: 'en', label: 'English' },
                  { code: 'hi', label: 'हिंदी (Hindi)' },
                  { code: 'mr', label: 'मराठी (Marathi)' },
                ] as const
              ).map((langOpt) => (
                <button
                  key={langOpt.code}
                  type="button"
                  onClick={() => {
                    setInputLanguage(langOpt.code);
                    setPreferredLanguage(langOpt.code);
                  }}
                  className={`rounded-xl border px-3 py-2.5 text-xs font-semibold transition ${
                    inputLanguage === langOpt.code
                      ? 'border-[#0D7A6F] bg-[#0D7A6F] text-white shadow-xs'
                      : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {langOpt.label}
                </button>
              ))}
            </div>
          </section>

          {/* Step 2: Speaking Checklist BEFORE Recording */}
          <section className="rounded-2xl border border-teal-200 bg-[#E6F4F2]/50 p-5 shadow-xs sm:p-6">
            <h2 className="text-base font-bold text-[#0F2942]">
              {t('complaintForm.checklistHeading')}
            </h2>
            <p className="mt-1 text-xs font-medium text-[#0D7A6F]">
              {t('complaintForm.checklistNaturalNote')}
            </p>

            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div className="rounded-xl border border-teal-200/80 bg-white p-4">
                <h3 className="text-xs font-bold uppercase tracking-wide text-[#0F2942]">
                  {t('complaintForm.checklistPersonalTitle')}
                </h3>
                <p className="mt-2 text-[11px] font-bold text-rose-700">
                  {t('complaintForm.checklistMandatory')}
                </p>
                <ul className="mt-1 list-disc space-y-1 pl-4 text-xs text-slate-700">
                  <li>{t('complaintForm.checklistItems.fullName')}</li>
                  <li>{t('complaintForm.checklistItems.mobileNumber')}</li>
                  <li>{t('complaintForm.checklistItems.residentialAddress')}</li>
                </ul>
                <p className="mt-2.5 text-[11px] font-bold text-slate-500">
                  {t('complaintForm.checklistOptional')}
                </p>
                <ul className="mt-1 list-disc space-y-1 pl-4 text-xs text-slate-600">
                  <li>{t('complaintForm.checklistItems.age')}</li>
                  <li>{t('complaintForm.checklistItems.gender')}</li>
                  <li>{t('complaintForm.checklistItems.email')}</li>
                </ul>
              </div>

              <div className="rounded-xl border border-teal-200/80 bg-white p-4">
                <h3 className="text-xs font-bold uppercase tracking-wide text-[#0F2942]">
                  {t('complaintForm.checklistComplaintTitle')}
                </h3>
                <p className="mt-2 text-[11px] font-bold text-rose-700">
                  {t('complaintForm.checklistMandatory')}
                </p>
                <ul className="mt-1 list-disc space-y-1 pl-4 text-xs text-slate-700">
                  <li>{t('complaintForm.checklistItems.description')}</li>
                  <li>{t('complaintForm.checklistItems.category')} &amp; {t('complaintForm.checklistItems.subcategory')}</li>
                  <li>{t('complaintForm.checklistItems.locationAddress')}</li>
                  <li>{t('complaintForm.checklistItems.city')} &amp; {t('complaintForm.checklistItems.area')}</li>
                  <li>{t('complaintForm.checklistItems.durationOfProblem')}</li>
                </ul>
                <p className="mt-2.5 text-[11px] font-bold text-slate-500">
                  {t('complaintForm.checklistOptional')}
                </p>
                <ul className="mt-1 list-disc space-y-1 pl-4 text-xs text-slate-600">
                  <li>{t('complaintForm.checklistItems.wardNumber')}</li>
                  <li>{t('complaintForm.checklistItems.affectedCount')}</li>
                  <li>{t('complaintForm.checklistItems.preferredDepartment')}</li>
                </ul>
              </div>
            </div>
          </section>

          {/* Step 3 & 4: Single Main Voice Recorder + Remote Whisper/Qwen Extraction */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
            <VoiceInput
              hideLanguageSelector
              defaultLanguage={inputLanguage}
              initialTranscript={voiceTranscript}
              extractionContext={
                voiceExtractedOnce
                  ? buildCurrentVoiceContext(liveMissingFields, undefined)
                  : undefined
              }
              onApplyTranscript={(transcriptText, voiceLang) => {
                setVoiceTranscript(transcriptText);
                if (!description.trim() || description.trim().length < 15) {
                  setDescription(transcriptText);
                }
                setInputLanguage(voiceLang);
              }}
              onApplyExtractedFields={handleApplyVoiceExtraction}
            />

            {/* Step 5: Iterative Missing / Unclear Fields Collection */}
            {voiceExtractedOnce && liveMissingFields.length > 0 && (
              <div className="mt-5 rounded-xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950">
                <div className="flex items-start gap-2.5">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
                  <div className="flex-1">
                    <p className="text-sm font-bold">
                      {t('complaintForm.missingExtractedTitle')}
                    </p>
                    <p className="mt-1 text-amber-900">
                      {t('complaintForm.missingExtractedHint')}
                    </p>
                    <ul className="mt-2.5 flex flex-wrap gap-1.5">
                      {liveMissingFields.map((key) => (
                        <li
                          key={key}
                          className="rounded-md border border-amber-300 bg-white px-2.5 py-1 font-semibold text-amber-950"
                        >
                          {getFieldLabel(key)}
                          {voiceValidationErrors[key]
                            ? ` — ${voiceValidationErrors[key]}`
                            : ''}
                        </li>
                      ))}
                    </ul>

                    <div className="mt-3.5 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => setShowFollowupVoice((prev) => !prev)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#0D7A6F] px-3.5 py-2 font-semibold text-white hover:bg-[#095d54]"
                      >
                        <Mic className="h-3.5 w-3.5" aria-hidden="true" />
                        {showFollowupVoice
                          ? t('complaintForm.hideFollowupVoiceButton')
                          : t('complaintForm.recordMissingVoiceButton')}
                      </button>

                      <button
                        type="button"
                        onClick={() => setShowDirectFill((prev) => !prev)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400 bg-white px-3.5 py-2 font-semibold text-[#0F2942] hover:bg-amber-100"
                      >
                        <PenLine className="h-3.5 w-3.5" aria-hidden="true" />
                        {t('complaintForm.fillDirectlyButton')}
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          if (validateForm()) {
                            setSubmitError('');
                            setStep('review');
                            window.scrollTo({ top: 0, behavior: 'smooth' });
                          }
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F2942] px-3.5 py-2 font-semibold text-white hover:bg-[#173d61]"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        {t('complaintForm.revalidateButton')}
                      </button>
                    </div>

                    {showFollowupVoice && (
                      <div className="mt-4">
                        <VoiceInput
                          compact
                          hideLanguageSelector
                          defaultLanguage={inputLanguage}
                          titleOverride={t('complaintForm.recordMissingVoiceButton')}
                          extractionContext={buildCurrentVoiceContext(
                            liveMissingFields,
                            undefined
                          )}
                          onApplyExtractedFields={handleApplyVoiceExtraction}
                        />
                      </div>
                    )}

                    {showDirectFill && (
                      <div className="mt-4 grid gap-3 rounded-xl border border-amber-200 bg-white p-4 sm:grid-cols-2">
                        {liveMissingFields.includes('fullName') && (
                          <div>
                            <label className="block text-xs font-semibold text-slate-700">
                              {t('complaintForm.fullName')} *
                            </label>
                            <input
                              type="text"
                              value={fullName}
                              onChange={(e) => setFullName(e.target.value)}
                              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                            />
                            {errors.fullName && (
                              <p className="mt-1 text-xs text-rose-600">{errors.fullName}</p>
                            )}
                          </div>
                        )}
                        {liveMissingFields.includes('mobileNumber') && (
                          <div>
                            <label className="block text-xs font-semibold text-slate-700">
                              {t('complaintForm.mobileNumber')} *
                            </label>
                            <input
                              type="tel"
                              maxLength={10}
                              value={mobileNumber}
                              onChange={(e) => setMobileNumber(e.target.value)}
                              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                            />
                            {errors.mobileNumber && (
                              <p className="mt-1 text-xs text-rose-600">{errors.mobileNumber}</p>
                            )}
                          </div>
                        )}
                        {liveMissingFields.includes('residentialAddress') && (
                          <div className="sm:col-span-2">
                            <label className="block text-xs font-semibold text-slate-700">
                              {t('complaintForm.residentialAddress')} *
                            </label>
                            <input
                              type="text"
                              value={residentialAddress}
                              onChange={(e) => setResidentialAddress(e.target.value)}
                              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                            />
                            {errors.residentialAddress && (
                              <p className="mt-1 text-xs text-rose-600">{errors.residentialAddress}</p>
                            )}
                          </div>
                        )}
                        {liveMissingFields.includes('category') && (
                          <div>
                            <label className="block text-xs font-semibold text-slate-700">
                              {t('complaintForm.category')} *
                            </label>
                            <input
                              type="text"
                              value={category}
                              onChange={(e) => setCategory(e.target.value)}
                              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                            />
                            {errors.category && (
                              <p className="mt-1 text-xs text-rose-600">{errors.category}</p>
                            )}
                          </div>
                        )}
                        {liveMissingFields.includes('subcategory') && (
                          <div>
                            <label className="block text-xs font-semibold text-slate-700">
                              {t('complaintForm.subcategory')} *
                            </label>
                            <input
                              type="text"
                              value={subcategory}
                              onChange={(e) => setSubcategory(e.target.value)}
                              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                            />
                            {errors.subcategory && (
                              <p className="mt-1 text-xs text-rose-600">{errors.subcategory}</p>
                            )}
                          </div>
                        )}
                        {liveMissingFields.includes('description') && (
                          <div className="sm:col-span-2">
                            <label className="block text-xs font-semibold text-slate-700">
                              {t('complaintForm.complaintDescription')} *
                            </label>
                            <textarea
                              rows={3}
                              value={description}
                              onChange={(e) => setDescription(e.target.value)}
                              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                            />
                            {errors.description && (
                              <p className="mt-1 text-xs text-rose-600">{errors.description}</p>
                            )}
                          </div>
                        )}
                        {liveMissingFields.includes('locationAddress') && (
                          <div className="sm:col-span-2">
                            <label className="block text-xs font-semibold text-slate-700">
                              {t('complaintForm.complaintLocation')} *
                            </label>
                            <input
                              type="text"
                              value={complaintLocation}
                              onChange={(e) => setComplaintLocation(e.target.value)}
                              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                            />
                            {errors.complaintLocation && (
                              <p className="mt-1 text-xs text-rose-600">{errors.complaintLocation}</p>
                            )}
                          </div>
                        )}
                        {liveMissingFields.includes('city') && (
                          <div>
                            <label className="block text-xs font-semibold text-slate-700">
                              {t('complaintForm.city')} *
                            </label>
                            <input
                              type="text"
                              value={city}
                              onChange={(e) => setCity(e.target.value)}
                              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                            />
                            {errors.city && (
                              <p className="mt-1 text-xs text-rose-600">{errors.city}</p>
                            )}
                          </div>
                        )}
                        {liveMissingFields.includes('area') && (
                          <div>
                            <label className="block text-xs font-semibold text-slate-700">
                              {t('complaintForm.area')} *
                            </label>
                            <input
                              type="text"
                              value={area}
                              onChange={(e) => setArea(e.target.value)}
                              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                            />
                            {errors.area && (
                              <p className="mt-1 text-xs text-rose-600">{errors.area}</p>
                            )}
                          </div>
                        )}
                        {liveMissingFields.includes('durationOfProblem') && (
                          <div>
                            <label className="block text-xs font-semibold text-slate-700">
                              {t('complaintForm.duration')} *
                            </label>
                            <input
                              type="text"
                              value={durationOfProblem}
                              onChange={(e) => setDurationOfProblem(e.target.value)}
                              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                            />
                            {errors.durationOfProblem && (
                              <p className="mt-1 text-xs text-rose-600">{errors.durationOfProblem}</p>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}
          </section>
        </div>
      ) : step === 'form' ? (
        <form onSubmit={handleProceedToReview} noValidate className="mt-6 space-y-6">
          {!user && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setStep('choose')}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F2942] hover:underline"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                {t('complaintForm.changeMethod')}
              </button>
            </div>
          )}
          {user ? (
            <div className="flex items-start gap-2.5 rounded-xl border border-teal-200 bg-[#E6F4F2] px-4 py-3 text-xs font-medium text-[#0F2942]">
              <UserCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#0D7A6F]" aria-hidden="true" />
              <span>{t('complaintForm.autofillBanner')}</span>
            </div>
          ) : (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
              {t('complaintForm.guestOtpNotice')}
            </div>
          )}

          {/* Section A: Citizen Information */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <h2 className="text-lg font-bold text-[#0F2942]">
                {user ? t('complaintForm.verifiedAccountTitle') : t('complaintForm.citizenSection')}
              </h2>
              {user && (
                <Link
                  to="/profile"
                  className="text-xs font-semibold text-[#0D7A6F] hover:underline"
                >
                  {t('complaintForm.editProfileLink')}
                </Link>
              )}
            </div>

            {user ? (
              <div className="mt-4">
                <p className="mb-3 text-xs text-slate-600">
                  {t('complaintForm.verifiedAccountHint')}
                </p>
                <dl className="grid gap-3 rounded-xl border border-slate-200 bg-[#F6F8FB] p-4 text-sm sm:grid-cols-2">
                  <div>
                    <dt className="text-xs text-slate-500">{t('complaintForm.fullName')}</dt>
                    <dd className="font-semibold text-slate-900">{user.fullName}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500">{t('complaintForm.mobileNumber')}</dt>
                    <dd className="font-semibold text-slate-900">{user.mobileNumber}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500">{t('complaintForm.residentialAddress')}</dt>
                    <dd className="font-medium text-slate-800">{user.residentialAddress || '—'}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500">{t('complaintForm.preferredLanguage')}</dt>
                    <dd className="font-medium text-slate-800">
                      {t(`languages.${user.preferredLanguage}`)}
                    </dd>
                  </div>
                  {user.email && (
                    <div>
                      <dt className="text-xs text-slate-500">{t('complaintForm.email')}</dt>
                      <dd className="font-medium text-slate-800">{user.email}</dd>
                    </div>
                  )}
                </dl>
              </div>
            ) : (
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="cf-fullname" className="block text-xs font-semibold text-slate-700">
                  {t('complaintForm.fullName')} *
                </label>
                <input
                  id="cf-fullname"
                  type="text"
                  value={fullName}
                  onChange={(e) => {
                    setFullName(e.target.value);
                    setMissingVoiceFields((prev) => prev.filter((f) => f !== 'fullName'));
                  }}
                  className={`mt-1 w-full rounded-lg border px-3.5 py-2.5 text-sm focus:border-[#0D7A6F] focus:outline-none ${
                    isFieldFlagged('fullName')
                      ? 'border-amber-400 bg-amber-50/40'
                      : 'border-slate-300'
                  }`}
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
                  onChange={(e) => {
                    setMobileNumber(e.target.value);
                    setMissingVoiceFields((prev) => prev.filter((f) => f !== 'mobileNumber'));
                  }}
                  className={`mt-1 w-full rounded-lg border px-3.5 py-2.5 text-sm focus:border-[#0D7A6F] focus:outline-none ${
                    isFieldFlagged('mobileNumber')
                      ? 'border-amber-400 bg-amber-50/40'
                      : 'border-slate-300'
                  }`}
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
                  onChange={(e) => {
                    setResidentialAddress(e.target.value);
                    setMissingVoiceFields((prev) =>
                      prev.filter((f) => f !== 'residentialAddress')
                    );
                  }}
                  className={`mt-1 w-full rounded-lg border px-3.5 py-2.5 text-sm focus:border-[#0D7A6F] focus:outline-none ${
                    isFieldFlagged('residentialAddress')
                      ? 'border-amber-400 bg-amber-50/40'
                      : 'border-slate-300'
                  }`}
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
                {errors.email && (
                  <p className="mt-1 text-xs text-rose-600">{errors.email}</p>
                )}
              </div>
            </div>
            )}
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
              <div className="mt-4 space-y-4">
                {!user && (
                  <div className="rounded-xl border border-teal-200 bg-[#E6F4F2] p-3.5 text-xs text-[#0F2942]">
                    <p className="font-bold">{t('complaintForm.voiceChecklistTitle')}</p>
                    <ul className="mt-1.5 list-disc space-y-1 pl-4 text-slate-700">
                      <li>{t('complaintForm.voiceChecklistPersonal')}</li>
                      <li>{t('complaintForm.voiceChecklistComplaint')}</li>
                    </ul>
                  </div>
                )}

                <VoiceInput
                  defaultLanguage={inputLanguage}
                  initialTranscript={voiceTranscript}
                  extractionContext={
                    voiceExtractedOnce
                      ? buildCurrentVoiceContext(
                          correctionFields.length > 0
                            ? correctionFields
                            : liveMissingFields,
                          correctionFields.length > 0 ? correctionFields : undefined
                        )
                      : undefined
                  }
                  onApplyTranscript={(transcriptText, voiceLang) => {
                    setVoiceTranscript(transcriptText);
                    if (!description.trim() || description.trim().length < 15) {
                      setDescription(transcriptText);
                    }
                    setInputLanguage(voiceLang);
                  }}
                  onApplyExtractedFields={handleApplyVoiceExtraction}
                />

                {!user && voiceExtractedOnce && liveMissingFields.length > 0 && (
                  <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950">
                    <div className="flex items-start gap-2.5">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
                      <div className="flex-1">
                        <p className="text-sm font-bold">
                          {t('complaintForm.missingExtractedTitle')}
                        </p>
                        <p className="mt-1 text-amber-900">
                          {t('complaintForm.missingExtractedHint')}
                        </p>
                        <ul className="mt-2 flex flex-wrap gap-1.5">
                          {liveMissingFields.map((key) => (
                            <li
                              key={key}
                              className="rounded-md border border-amber-300 bg-white px-2.5 py-1 font-semibold text-amber-950"
                            >
                              {getFieldLabel(key)}
                              {voiceValidationErrors[key]
                                ? ` — ${voiceValidationErrors[key]}`
                                : ''}
                            </li>
                          ))}
                        </ul>

                        <div className="mt-3 flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => setShowFollowupVoice((prev) => !prev)}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0D7A6F] px-3 py-1.5 font-semibold text-white hover:bg-[#095d54]"
                          >
                            <Mic className="h-3.5 w-3.5" aria-hidden="true" />
                            {showFollowupVoice
                              ? t('complaintForm.hideFollowupVoiceButton')
                              : t('complaintForm.recordMissingVoiceButton')}
                          </button>
                          <button
                            type="button"
                            onClick={() => validateForm()}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400 bg-white px-3 py-1.5 font-semibold text-[#0F2942] hover:bg-amber-100"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                            {t('complaintForm.revalidateButton')}
                          </button>
                        </div>

                        {showFollowupVoice && (
                          <div className="mt-3">
                            <VoiceInput
                              compact
                              defaultLanguage={inputLanguage}
                              titleOverride={t('complaintForm.recordMissingVoiceButton')}
                              extractionContext={buildCurrentVoiceContext(
                                liveMissingFields,
                                undefined
                              )}
                              onApplyExtractedFields={handleApplyVoiceExtraction}
                            />
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {!user && voiceExtractedOnce && liveMissingFields.length === 0 && (
                  <div className="rounded-xl border border-emerald-300 bg-emerald-50 p-4 text-xs text-emerald-950">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="flex items-start gap-2">
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
                        <div>
                          <p className="text-sm font-bold">
                            {t('complaintForm.allMandatoryReadyTitle')}
                          </p>
                          <p className="mt-0.5 text-emerald-900">
                            {t('complaintForm.allMandatoryReadyHint')}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          if (validateForm()) {
                            setSubmitError('');
                            setStep('review');
                            window.scrollTo({ top: 0, behavior: 'smooth' });
                          }
                        }}
                        className="rounded-lg bg-[#0F2942] px-3.5 py-2 font-semibold text-white hover:bg-[#173d61]"
                      >
                        {t('complaintForm.reviewButton')}
                      </button>
                    </div>

                    <div className="mt-3 border-t border-emerald-200 pt-3">
                      <p className="font-semibold text-[#0F2942]">
                        {t('complaintForm.correctByVoiceTitle')}
                      </p>
                      <p className="mt-0.5 text-emerald-900">
                        {t('complaintForm.correctByVoiceHint')}
                      </p>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {[
                          'fullName',
                          'mobileNumber',
                          'email',
                          'residentialAddress',
                          'category',
                          'subcategory',
                          'description',
                          'locationAddress',
                          'city',
                          'area',
                          'durationOfProblem',
                        ].map((fieldKey) => {
                          const selected = correctionFields.includes(fieldKey);
                          return (
                            <button
                              key={fieldKey}
                              type="button"
                              onClick={() => toggleCorrectionField(fieldKey)}
                              className={`rounded-md border px-2.5 py-1 font-medium transition ${
                                selected
                                  ? 'border-[#0F2942] bg-[#0F2942] text-white'
                                  : 'border-emerald-300 bg-white text-slate-700 hover:bg-emerald-100'
                              }`}
                            >
                              {getFieldLabel(fieldKey)}
                            </button>
                          );
                        })}
                      </div>
                      {correctionFields.length > 0 && (
                        <div className="mt-3">
                          <VoiceInput
                            compact
                            defaultLanguage={inputLanguage}
                            titleOverride={t('complaintForm.applyCorrectionVoiceButton')}
                            extractionContext={buildCurrentVoiceContext(
                              correctionFields,
                              correctionFields
                            )}
                            onApplyExtractedFields={handleApplyVoiceExtraction}
                          />
                        </div>
                      )}
                    </div>
                  </div>
                )}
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

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="cf-category" className="block text-xs font-semibold text-slate-700">
                    {t('complaintForm.category')}{' '}
                    {user ? (
                      <span className="font-normal text-slate-400">({t('common.optional')})</span>
                    ) : (
                      '*'
                    )}
                  </label>
                  <input
                    id="cf-category"
                    type="text"
                    value={category}
                    onChange={(e) => {
                      setCategory(e.target.value);
                      setMissingVoiceFields((prev) => prev.filter((f) => f !== 'category'));
                    }}
                    placeholder={t('complaintForm.categoryPlaceholder')}
                    className={`mt-1 w-full rounded-lg border px-3.5 py-2.5 text-sm focus:border-[#0D7A6F] focus:outline-none ${
                      isFieldFlagged('category')
                        ? 'border-amber-400 bg-amber-50/40'
                        : 'border-slate-300'
                    }`}
                  />
                  {errors.category && (
                    <p className="mt-1 text-xs text-rose-600">{errors.category}</p>
                  )}
                </div>
                <div>
                  <label htmlFor="cf-subcategory" className="block text-xs font-semibold text-slate-700">
                    {t('complaintForm.subcategory')}{' '}
                    {user ? (
                      <span className="font-normal text-slate-400">({t('common.optional')})</span>
                    ) : (
                      '*'
                    )}
                  </label>
                  <input
                    id="cf-subcategory"
                    type="text"
                    value={subcategory}
                    onChange={(e) => {
                      setSubcategory(e.target.value);
                      setMissingVoiceFields((prev) => prev.filter((f) => f !== 'subcategory'));
                    }}
                    placeholder={t('complaintForm.subcategoryPlaceholder')}
                    className={`mt-1 w-full rounded-lg border px-3.5 py-2.5 text-sm focus:border-[#0D7A6F] focus:outline-none ${
                      isFieldFlagged('subcategory')
                        ? 'border-amber-400 bg-amber-50/40'
                        : 'border-slate-300'
                    }`}
                  />
                  {errors.subcategory && (
                    <p className="mt-1 text-xs text-rose-600">{errors.subcategory}</p>
                  )}
                </div>
              </div>

              <div>
                <label htmlFor="cf-desc" className="block text-xs font-semibold text-slate-700">
                  {t('complaintForm.complaintDescription')} *
                </label>
                <textarea
                  id="cf-desc"
                  rows={5}
                  value={description}
                  onChange={(e) => {
                    setDescription(e.target.value);
                    setMissingVoiceFields((prev) => prev.filter((f) => f !== 'description'));
                  }}
                  placeholder={t('complaintForm.complaintDescriptionPlaceholder')}
                  className={`mt-1 w-full rounded-lg border px-3.5 py-2.5 text-sm focus:border-[#0D7A6F] focus:outline-none ${
                    isFieldFlagged('description')
                      ? 'border-amber-400 bg-amber-50/40'
                      : 'border-slate-300'
                  }`}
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
                      onChange={(e) => {
                        setComplaintLocation(e.target.value);
                        setMissingVoiceFields((prev) =>
                          prev.filter((f) => f !== 'locationAddress')
                        );
                      }}
                      placeholder={t('complaintForm.complaintLocationPlaceholder')}
                      className={`mt-1 w-full rounded-lg border px-3.5 py-2.5 text-sm focus:border-[#0D7A6F] focus:outline-none ${
                        isFieldFlagged('locationAddress')
                          ? 'border-amber-400 bg-amber-50/40'
                          : 'border-slate-300'
                      }`}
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
                      onChange={(e) => {
                        setCity(e.target.value);
                        setMissingVoiceFields((prev) => prev.filter((f) => f !== 'city'));
                      }}
                      className={`mt-1 w-full rounded-lg border px-3.5 py-2.5 text-sm focus:border-[#0D7A6F] focus:outline-none ${
                        isFieldFlagged('city')
                          ? 'border-amber-400 bg-amber-50/40'
                          : 'border-slate-300'
                      }`}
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
                      onChange={(e) => {
                        setArea(e.target.value);
                        setMissingVoiceFields((prev) => prev.filter((f) => f !== 'area'));
                      }}
                      className={`mt-1 w-full rounded-lg border px-3.5 py-2.5 text-sm focus:border-[#0D7A6F] focus:outline-none ${
                        isFieldFlagged('area')
                          ? 'border-amber-400 bg-amber-50/40'
                          : 'border-slate-300'
                      }`}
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
                      onChange={(e) => {
                        setDurationOfProblem(e.target.value);
                        setMissingVoiceFields((prev) =>
                          prev.filter((f) => f !== 'durationOfProblem')
                        );
                      }}
                      placeholder={t('complaintForm.durationPlaceholder')}
                      className={`mt-1 w-full rounded-lg border px-3.5 py-2.5 text-sm focus:border-[#0D7A6F] focus:outline-none ${
                        isFieldFlagged('durationOfProblem')
                          ? 'border-amber-400 bg-amber-50/40'
                          : 'border-slate-300'
                      }`}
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
      ) : step === 'review' ? (
        /* Section D: Common Editable Review & Confirmation */
        <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-xl font-bold text-[#0F2942]">
                {t('complaintForm.reviewTitle')}
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                {t('complaintForm.reviewSubtitle')}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                if (isEditingReview) {
                  if (validateForm()) {
                    setSubmitError('');
                    setIsEditingReview(false);
                  }
                } else {
                  setIsEditingReview(true);
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-[#0F2942] hover:bg-slate-50"
            >
              <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
              {isEditingReview
                ? t('complaintForm.reviewDoneEditing')
                : t('complaintForm.reviewEditToggle')}
            </button>
          </div>

          <div className="mt-6 space-y-5">
            <div className="rounded-xl border border-slate-200 bg-[#F6F8FB] p-4">
              <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">
                {t('complaintForm.citizenSection')}
              </h3>
              {isEditingReview && !user ? (
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">
                      {t('complaintForm.fullName')} *
                    </label>
                    <input
                      type="text"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                    />
                    {errors.fullName && (
                      <p className="mt-1 text-xs text-rose-600">{errors.fullName}</p>
                    )}
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">
                      {t('complaintForm.mobileNumber')} *
                    </label>
                    <input
                      type="tel"
                      maxLength={10}
                      value={mobileNumber}
                      onChange={(e) => setMobileNumber(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                    />
                    {errors.mobileNumber && (
                      <p className="mt-1 text-xs text-rose-600">{errors.mobileNumber}</p>
                    )}
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-slate-700">
                      {t('complaintForm.residentialAddress')} *
                    </label>
                    <input
                      type="text"
                      value={residentialAddress}
                      onChange={(e) => setResidentialAddress(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                    />
                    {errors.residentialAddress && (
                      <p className="mt-1 text-xs text-rose-600">{errors.residentialAddress}</p>
                    )}
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">
                      {t('complaintForm.age')}
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={120}
                      value={age}
                      onChange={(e) => setAge(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">
                      {t('complaintForm.gender')}
                    </label>
                    <select
                      value={gender}
                      onChange={(e) => setGender(e.target.value as GenderOption)}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                    >
                      <option value="male">{t('complaintForm.genders.male')}</option>
                      <option value="female">{t('complaintForm.genders.female')}</option>
                      <option value="other">{t('complaintForm.genders.other')}</option>
                      <option value="prefer_not_to_say">{t('complaintForm.genders.prefer_not_to_say')}</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">
                      {t('complaintForm.email')}
                    </label>
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                    />
                    {errors.email && (
                      <p className="mt-1 text-xs text-rose-600">{errors.email}</p>
                    )}
                  </div>
                </div>
              ) : (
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
                  {age && (
                    <div>
                      <dt className="text-xs text-slate-500">{t('complaintForm.age')}</dt>
                      <dd className="font-medium text-slate-800">{age}</dd>
                    </div>
                  )}
                  {gender && gender !== 'prefer_not_to_say' && (
                    <div>
                      <dt className="text-xs text-slate-500">{t('complaintForm.gender')}</dt>
                      <dd className="font-medium text-slate-800">
                        {t(`complaintForm.genders.${gender}`)}
                      </dd>
                    </div>
                  )}
                  {email.trim() && (
                    <div>
                      <dt className="text-xs text-slate-500">{t('complaintForm.email')}</dt>
                      <dd className="font-medium text-slate-800">{email.trim()}</dd>
                    </div>
                  )}
                </dl>
              )}
            </div>

            <div className="rounded-xl border border-slate-200 bg-[#F6F8FB] p-4">
              <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">
                {t('complaintForm.complaintSection')}
              </h3>
              {isEditingReview ? (
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">
                      {t('complaintForm.complaintTitle')}
                    </label>
                    <input
                      type="text"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">
                      {t('complaintForm.preferredDepartment')}
                    </label>
                    <select
                      value={preferredDepartmentId}
                      onChange={(e) => setPreferredDepartmentId(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                    >
                      <option value="">{t('complaintForm.letAiDecide')}</option>
                      {DEPARTMENTS.map((dept) => (
                        <option key={dept.id} value={dept.id}>
                          {dept.number}. {dept.name[language]}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">
                      {t('complaintForm.category')} {!user && '*'}
                    </label>
                    <input
                      type="text"
                      value={category}
                      onChange={(e) => setCategory(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                    />
                    {errors.category && (
                      <p className="mt-1 text-xs text-rose-600">{errors.category}</p>
                    )}
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">
                      {t('complaintForm.subcategory')} {!user && '*'}
                    </label>
                    <input
                      type="text"
                      value={subcategory}
                      onChange={(e) => setSubcategory(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                    />
                    {errors.subcategory && (
                      <p className="mt-1 text-xs text-rose-600">{errors.subcategory}</p>
                    )}
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-slate-700">
                      {t('complaintForm.complaintDescription')} *
                    </label>
                    <textarea
                      rows={4}
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                    />
                    {errors.description && (
                      <p className="mt-1 text-xs text-rose-600">{errors.description}</p>
                    )}
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-slate-700">
                      {t('complaintForm.complaintLocation')} *
                    </label>
                    <input
                      type="text"
                      value={complaintLocation}
                      onChange={(e) => setComplaintLocation(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                    />
                    {errors.complaintLocation && (
                      <p className="mt-1 text-xs text-rose-600">{errors.complaintLocation}</p>
                    )}
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">
                      {t('complaintForm.city')} *
                    </label>
                    <input
                      type="text"
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                    />
                    {errors.city && (
                      <p className="mt-1 text-xs text-rose-600">{errors.city}</p>
                    )}
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">
                      {t('complaintForm.area')} *
                    </label>
                    <input
                      type="text"
                      value={area}
                      onChange={(e) => setArea(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                    />
                    {errors.area && (
                      <p className="mt-1 text-xs text-rose-600">{errors.area}</p>
                    )}
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">
                      {t('complaintForm.wardNumber')}
                    </label>
                    <input
                      type="text"
                      value={wardNumber}
                      onChange={(e) => setWardNumber(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">
                      {t('complaintForm.duration')} *
                    </label>
                    <input
                      type="text"
                      value={durationOfProblem}
                      onChange={(e) => setDurationOfProblem(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                    />
                    {errors.durationOfProblem && (
                      <p className="mt-1 text-xs text-rose-600">{errors.durationOfProblem}</p>
                    )}
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">
                      {t('complaintForm.affectedCount')}
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={affectedCount}
                      onChange={(e) => setAffectedCount(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                    />
                  </div>
                </div>
              ) : (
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
                  {(category || subcategory) && (
                    <div className="grid gap-3 sm:grid-cols-2">
                      {category && (
                        <div>
                          <dt className="text-xs text-slate-500">{t('complaintForm.category')}</dt>
                          <dd className="font-medium text-slate-900">{category}</dd>
                        </div>
                      )}
                      {subcategory && (
                        <div>
                          <dt className="text-xs text-slate-500">{t('complaintForm.subcategory')}</dt>
                          <dd className="font-medium text-slate-900">{subcategory}</dd>
                        </div>
                      )}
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
                  {affectedCount && (
                    <div>
                      <dt className="text-xs text-slate-500">{t('complaintForm.affectedCount')}</dt>
                      <dd className="font-medium text-slate-900">{affectedCount}</dd>
                    </div>
                  )}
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
              )}
            </div>

            {!user && inputMethod === 'voice' && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 text-xs">
                <p className="font-semibold text-[#0F2942]">
                  {t('complaintForm.correctByVoiceTitle')}
                </p>
                <p className="mt-0.5 text-slate-700">
                  {t('complaintForm.correctByVoiceHint')}
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {[
                    'fullName',
                    'mobileNumber',
                    'email',
                    'residentialAddress',
                    'category',
                    'subcategory',
                    'description',
                    'locationAddress',
                    'city',
                    'area',
                    'durationOfProblem',
                  ].map((fieldKey) => {
                    const selected = correctionFields.includes(fieldKey);
                    return (
                      <button
                        key={fieldKey}
                        type="button"
                        onClick={() => toggleCorrectionField(fieldKey)}
                        className={`rounded-md border px-2.5 py-1 font-medium transition ${
                          selected
                            ? 'border-[#0F2942] bg-[#0F2942] text-white'
                            : 'border-emerald-300 bg-white text-slate-700 hover:bg-emerald-100'
                        }`}
                      >
                        {getFieldLabel(fieldKey)}
                      </button>
                    );
                  })}
                </div>
                {correctionFields.length > 0 && (
                  <div className="mt-3">
                    <VoiceInput
                      compact
                      hideLanguageSelector
                      defaultLanguage={inputLanguage}
                      titleOverride={t('complaintForm.applyCorrectionVoiceButton')}
                      extractionContext={buildCurrentVoiceContext(
                        correctionFields,
                        correctionFields
                      )}
                      onApplyExtractedFields={handleApplyVoiceExtraction}
                    />
                  </div>
                )}
              </div>
            )}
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
                setIsEditingReview(false);
                setIdempotencyKey(createDraftIdempotencyKey());
                setStep(!user && inputMethod === 'voice' ? 'voice' : 'form');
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
                ? user
                  ? t('complaintForm.submittingButton')
                  : t('complaintForm.sendingOtpButton')
                : user
                  ? t('complaintForm.confirmSubmitButton')
                  : t('complaintForm.confirmProceedVerification')}
            </button>
          </div>
        </div>
      ) : (
        /* Section E: Mandatory Mobile OTP Verification for Unregistered / Logged-out Citizens */
        <form
          onSubmit={handleVerifyGuestOtp}
          noValidate
          className="mt-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8"
        >
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#0D7A6F]/15 text-[#0D7A6F]">
              <KeyRound className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-[#0F2942]">
                {t('complaintForm.otpStep.title')}
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                {t('complaintForm.otpStep.subtitle')}{' '}
                <span className="font-mono font-semibold text-[#0F2942]">
                  ******{mobileNumber.replace(/\D/g, '').slice(-4)}
                </span>
              </p>
            </div>
          </div>

          {otpDeliveryMode === 'dev_local_file' && (
            <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
              {t('complaintForm.otpStep.devLogHint')}
            </div>
          )}

          {otpInfoMessage && (
            <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800">
              {otpInfoMessage}
            </div>
          )}

          <div className="mt-5 max-w-sm">
            <label htmlFor="guest-otp-input" className="block text-xs font-semibold text-slate-700">
              {t('complaintForm.otpStep.otpLabel')} *
            </label>
            <input
              id="guest-otp-input"
              type="text"
              inputMode="numeric"
              maxLength={6}
              value={guestOtp}
              onChange={(e) => setGuestOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="000000"
              className="mt-1.5 w-full rounded-lg border border-slate-300 px-4 py-3 font-mono text-lg tracking-[0.4em] text-[#0F2942] focus:border-[#0D7A6F] focus:outline-none"
            />
          </div>

          {submitError && (
            <div className="mt-5">
              <ErrorState
                title={t('complaintForm.submitErrorTitle')}
                message={submitError}
              />
            </div>
          )}

          <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => {
                  setSubmitError('');
                  setStep('review');
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                {t('complaintForm.otpStep.backToReview')}
              </button>

              <button
                type="button"
                disabled={otpCooldown > 0 || isSubmitting}
                onClick={handleResendGuestOtp}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-[#0F2942] hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                {otpCooldown > 0
                  ? `${t('complaintForm.otpStep.resendIn')} ${otpCooldown}s`
                  : t('complaintForm.otpStep.resendButton')}
              </button>
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex items-center gap-2 rounded-xl bg-[#0D7A6F] px-6 py-3 text-sm font-semibold text-white shadow-xs transition hover:bg-[#095d54] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isSubmitting ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              )}
              {isSubmitting
                ? t('complaintForm.otpStep.verifyingButton')
                : t('complaintForm.otpStep.verifyAndSubmitButton')}
            </button>
          </div>
        </form>
      )}
    </div>
  );
};
