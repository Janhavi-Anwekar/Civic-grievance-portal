import React, { useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Building2,
  CheckCircle2,
  Clock,
  Cpu,
  FilePlus2,
  HelpCircle,
  Layers,
  Mic,
  PenLine,
  SearchCheck,
  Send,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router-dom';
import { VoiceInput } from '../components/VoiceInput';
import { useApp } from '../context/AppContext';
import { DEPARTMENTS } from '../mock-data/departments';

type QuickTab = 'write' | 'record' | 'department';

export const HomePage: React.FC = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { language, complaints } = useApp();

  const [activeTab, setActiveTab] = useState<QuickTab>('write');
  const [quickText, setQuickText] = useState('');
  const [quickVoiceText, setQuickVoiceText] = useState('');
  const [selectedDept, setSelectedDept] = useState('');

  const resolvedCount = complaints.filter(
    (c) => c.status === 'resolved' || c.status === 'closed'
  ).length;
  const inProgressCount = complaints.filter(
    (c) =>
      c.status === 'in_progress' ||
      c.status === 'assigned' ||
      c.status === 'under_review' ||
      c.status === 'awaiting_citizen'
  ).length;

  const handleQuickProceed = () => {
    navigate('/register-complaint', {
      state: {
        prefillDescription:
          activeTab === 'record' ? quickVoiceText : quickText,
        prefillInputMethod: activeTab === 'record' ? 'voice' : 'text',
        prefillDepartmentId: selectedDept,
      },
    });
  };

  return (
    <div>
      {/* A. Hero Section */}
      <section className="border-b border-slate-200 bg-white">
        <div className="mx-auto grid max-w-7xl items-center gap-8 px-4 py-10 sm:px-6 lg:grid-cols-12 lg:py-12">
          <div className="lg:col-span-7">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E6F4F2] px-3 py-1 text-xs font-semibold text-[#0D7A6F]">
              {t('home.heroBadge')}
            </span>
            <h1 className="mt-3.5 text-3xl font-bold tracking-tight text-[#0F2942] sm:text-4xl lg:text-[42px] lg:leading-[1.15]">
              {t('home.heroTitle')}
            </h1>
            <p className="mt-3.5 max-w-2xl text-base leading-relaxed text-slate-600 sm:text-lg">
              {t('home.heroSubtitle')}
            </p>

            <div className="mt-6 flex flex-wrap items-center gap-3">
              <Link
                to="/register-complaint"
                className="inline-flex items-center gap-2 rounded-xl bg-[#0F2942] px-5 py-3 text-sm font-semibold text-white shadow-xs transition hover:bg-[#173d61]"
              >
                <FilePlus2 className="h-4 w-4" aria-hidden="true" />
                {t('home.ctaRegister')}
              </Link>
              <Link
                to="/track"
                className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-[#0F2942] transition hover:bg-slate-50"
              >
                <SearchCheck className="h-4 w-4 text-[#0D7A6F]" aria-hidden="true" />
                {t('home.ctaTrack')}
              </Link>
            </div>
          </div>

          {/* Clean Civic-Themed SVG Illustration */}
          <div className="lg:col-span-5">
            <div className="mx-auto max-w-md rounded-2xl border border-slate-200 bg-[#F6F8FB] p-4 shadow-xs">
              <svg
                viewBox="0 0 420 260"
                className="h-auto w-full"
                role="img"
                aria-label="Connected civic services illustration"
              >
                <rect x="0" y="0" width="420" height="260" rx="14" fill="#F8FAFC" />
                {/* Soft backdrop circle */}
                <circle cx="210" cy="130" r="96" fill="#E6F4F2" />
                {/* Civic Hall */}
                <rect x="145" y="72" width="130" height="106" rx="6" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="2" />
                <polygon points="135,76 210,36 285,76" fill="#0F2942" />
                <rect x="165" y="92" width="18" height="24" rx="2" fill="#E2E8F0" />
                <rect x="201" y="92" width="18" height="24" rx="2" fill="#E2E8F0" />
                <rect x="237" y="92" width="18" height="24" rx="2" fill="#E2E8F0" />
                <rect x="195" y="134" width="30" height="44" rx="3" fill="#0D7A6F" />
                {/* Left building (Water/Utilities) */}
                <rect x="52" y="110" width="70" height="68" rx="6" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="2" />
                <circle cx="87" cy="136" r="14" fill="#E6F4F2" />
                <path d="M87 127 C87 127 81 135 81 139 A6 6 0 0 0 93 139 C93 135 87 127 87 127 Z" fill="#0D7A6F" />
                {/* Right building (Citizens/Community) */}
                <rect x="298" y="110" width="70" height="68" rx="6" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="2" />
                <circle cx="333" cy="132" r="10" fill="#0F2942" />
                <path d="M318 158 C318 148 348 148 348 158" fill="#0D7A6F" />
                {/* Ground line */}
                <line x1="28" y1="178" x2="392" y2="178" stroke="#94A3B8" strokeWidth="2" strokeLinecap="round" />
                {/* Connecting nodes */}
                <path d="M122 144 H145 M275 144 H298" stroke="#0D7A6F" strokeWidth="2.5" strokeDasharray="4 4" />
                {/* Language & Status pills */}
                <rect x="64" y="200" width="84" height="26" rx="13" fill="#0F2942" />
                <text x="106" y="217" textAnchor="middle" fill="#FFFFFF" fontSize="11" fontWeight="600">English</text>
                <rect x="168" y="200" width="84" height="26" rx="13" fill="#0D7A6F" />
                <text x="210" y="217" textAnchor="middle" fill="#FFFFFF" fontSize="11" fontWeight="600">हिंदी</text>
                <rect x="272" y="200" width="84" height="26" rx="13" fill="#FFFFFF" stroke="#0F2942" strokeWidth="1.5" />
                <text x="314" y="217" textAnchor="middle" fill="#0F2942" fontSize="11" fontWeight="600">मराठी</text>
              </svg>
            </div>
          </div>
        </div>
      </section>

      {/* B. Complaint Registration Quick Access */}
      <section className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-7">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-xl font-bold text-[#0F2942]">
                {t('home.quickAccess.title')}
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                {t('home.quickAccess.subtitle')}
              </p>
            </div>

            {/* Quick Mode Tabs */}
            <div
              role="tablist"
              aria-label={t('home.quickAccess.title')}
              className="flex flex-wrap gap-2"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'write'}
                onClick={() => setActiveTab('write')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
                  activeTab === 'write'
                    ? 'bg-[#0F2942] text-white'
                    : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                }`}
              >
                <PenLine className="h-3.5 w-3.5" aria-hidden="true" />
                {t('home.quickAccess.tabWrite')}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'record'}
                onClick={() => setActiveTab('record')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
                  activeTab === 'record'
                    ? 'bg-[#0F2942] text-white'
                    : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                }`}
              >
                <Mic className="h-3.5 w-3.5" aria-hidden="true" />
                {t('home.quickAccess.tabRecord')}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'department'}
                onClick={() => setActiveTab('department')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
                  activeTab === 'department'
                    ? 'bg-[#0F2942] text-white'
                    : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                }`}
              >
                <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
                {t('home.quickAccess.tabDepartment')}
              </button>
            </div>
          </div>

          <div className="mt-5">
            {activeTab === 'write' && (
              <div>
                <textarea
                  rows={3}
                  value={quickText}
                  onChange={(e) => setQuickText(e.target.value)}
                  placeholder={t('home.quickAccess.writePlaceholder')}
                  className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0D7A6F] focus:outline-none"
                />
              </div>
            )}

            {activeTab === 'record' && (
              <div className="space-y-2">
                <p className="text-xs font-medium text-slate-600">
                  {t('home.quickAccess.voiceHint')}
                </p>
                <VoiceInput
                  compact
                  defaultLanguage={language}
                  initialTranscript={quickVoiceText}
                  onApplyTranscript={(text) => setQuickVoiceText(text)}
                />
              </div>
            )}

            {activeTab === 'department' && (
              <div>
                <label
                  htmlFor="quick-dept-select"
                  className="block text-sm font-medium text-slate-700"
                >
                  {t('home.quickAccess.selectDeptLabel')}
                </label>
                <select
                  id="quick-dept-select"
                  value={selectedDept}
                  onChange={(e) => setSelectedDept(e.target.value)}
                  className="mt-2 w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm text-slate-900 focus:border-[#0D7A6F] focus:outline-none"
                >
                  <option value="">{t('home.quickAccess.notSureDept')}</option>
                  {DEPARTMENTS.map((dept) => (
                    <option key={dept.id} value={dept.id}>
                      {dept.number}. {dept.name[language]}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-slate-500">
                {selectedDept && (
                  <span>
                    {t('complaintForm.preferredDepartment')}:{' '}
                    <strong className="text-[#0F2942]">
                      {
                        DEPARTMENTS.find((d) => d.id === selectedDept)?.name[
                          language
                        ]
                      }
                    </strong>
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={handleQuickProceed}
                className="inline-flex items-center gap-2 rounded-xl bg-[#0D7A6F] px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-[#0a635a]"
              >
                {t('home.quickAccess.ctaButton')}
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* C. How It Works */}
      <section className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        <div className="mb-6">
          <h2 className="text-2xl font-bold text-[#0F2942]">
            {t('home.howItWorks.title')}
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            {t('home.howItWorks.subtitle')}
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              icon: Send,
              title: t('home.howItWorks.step1Title'),
              desc: t('home.howItWorks.step1Desc'),
            },
            {
              icon: Cpu,
              title: t('home.howItWorks.step2Title'),
              desc: t('home.howItWorks.step2Desc'),
              badge: t('home.howItWorks.step2Badge'),
            },
            {
              icon: Layers,
              title: t('home.howItWorks.step3Title'),
              desc: t('home.howItWorks.step3Desc'),
            },
            {
              icon: CheckCircle2,
              title: t('home.howItWorks.step4Title'),
              desc: t('home.howItWorks.step4Desc'),
            },
          ].map((step, idx) => (
            <div
              key={idx}
              className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#E6F4F2] text-[#0D7A6F]">
                  <step.icon className="h-5 w-5" aria-hidden="true" />
                </div>
                {step.badge && (
                  <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-amber-900">
                    {step.badge}
                  </span>
                )}
              </div>
              <h3 className="mt-4 text-base font-bold text-[#0F2942]">
                {step.title}
              </h3>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                {step.desc}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* D. Services & Demonstration Statistics */}
      <section className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-xl font-bold text-[#0F2942]">
                {t('home.stats.title')}
              </h2>
              <p className="mt-1 text-xs text-slate-600">
                {t('home.stats.disclaimer')}
              </p>
            </div>
            <span className="rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-900">
              {t('home.stats.badge')}
            </span>
          </div>

          <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-[#F6F8FB] p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-600">
                  {t('home.stats.total')}
                </span>
                <FilePlus2 className="h-4 w-4 text-[#0F2942]" aria-hidden="true" />
              </div>
              <p className="mt-2 text-2xl font-bold text-[#0F2942]">
                {complaints.length}
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-[#F6F8FB] p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-600">
                  {t('home.stats.resolved')}
                </span>
                <CheckCircle2 className="h-4 w-4 text-emerald-700" aria-hidden="true" />
              </div>
              <p className="mt-2 text-2xl font-bold text-emerald-700">
                {resolvedCount}
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-[#F6F8FB] p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-600">
                  {t('home.stats.inProgress')}
                </span>
                <Clock className="h-4 w-4 text-amber-700" aria-hidden="true" />
              </div>
              <p className="mt-2 text-2xl font-bold text-amber-700">
                {inProgressCount}
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-[#F6F8FB] p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-600">
                  {t('home.stats.departments')}
                </span>
                <Building2 className="h-4 w-4 text-[#0D7A6F]" aria-hidden="true" />
              </div>
              <p className="mt-2 text-2xl font-bold text-[#0D7A6F]">
                {DEPARTMENTS.length}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* E. Important Quick Links */}
      <section className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        <div className="mb-5">
          <h2 className="text-2xl font-bold text-[#0F2942]">
            {t('home.quickLinks.title')}
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            {t('home.quickLinks.subtitle')}
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {[
            {
              to: '/register-complaint',
              icon: FilePlus2,
              title: t('home.quickLinks.registerTitle'),
              desc: t('home.quickLinks.registerDesc'),
            },
            {
              to: '/track',
              icon: SearchCheck,
              title: t('home.quickLinks.trackTitle'),
              desc: t('home.quickLinks.trackDesc'),
            },
            {
              to: '/departments',
              icon: Building2,
              title: t('home.quickLinks.departmentsTitle'),
              desc: t('home.quickLinks.departmentsDesc'),
            },
            {
              to: '/guidelines',
              icon: BookOpen,
              title: t('home.quickLinks.guidelinesTitle'),
              desc: t('home.quickLinks.guidelinesDesc'),
            },
            {
              to: '/guidelines#faqs',
              icon: HelpCircle,
              title: t('home.quickLinks.supportTitle'),
              desc: t('home.quickLinks.supportDesc'),
            },
          ].map((linkItem) => (
            <Link
              key={linkItem.title}
              to={linkItem.to}
              className="group flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-4 shadow-xs transition hover:border-[#0D7A6F] hover:shadow-sm"
            >
              <div>
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#F6F8FB] text-[#0F2942] group-hover:bg-[#E6F4F2] group-hover:text-[#0D7A6F]">
                  <linkItem.icon className="h-4 w-4" aria-hidden="true" />
                </div>
                <h3 className="mt-3 text-sm font-bold text-[#0F2942]">
                  {linkItem.title}
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">
                  {linkItem.desc}
                </p>
              </div>
              <span className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-[#0D7A6F]">
                <ArrowRight className="h-3.5 w-3.5 transition group-hover:translate-x-0.5" aria-hidden="true" />
              </span>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
};
