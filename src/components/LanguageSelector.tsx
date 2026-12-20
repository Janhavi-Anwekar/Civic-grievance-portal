import React from 'react';
import { Globe } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useApp } from '../context/AppContext';
import type { LanguageCode } from '../types/common';

const LANGUAGES: Array<{ code: LanguageCode; label: string }> = [
  { code: 'en', label: 'English' },
  { code: 'hi', label: 'हिंदी' },
  { code: 'mr', label: 'मराठी' },
];

export const LanguageSelector: React.FC<{
  compact?: boolean;
  darkSurface?: boolean;
}> = ({ compact = false, darkSurface = false }) => {
  const { t } = useTranslation();
  const { language, changeLanguage } = useApp();

  return (
    <div className="inline-flex items-center gap-1.5">
      <Globe
        className={`h-4 w-4 shrink-0 ${
          darkSurface ? 'text-slate-200' : 'text-slate-600'
        }`}
        aria-hidden="true"
      />
      <label htmlFor={compact ? 'lang-select-mobile' : 'lang-select-desktop'} className="sr-only">
        {t('nav.languageLabel')}
      </label>
      <select
        id={compact ? 'lang-select-mobile' : 'lang-select-desktop'}
        value={language}
        onChange={(e) => changeLanguage(e.target.value as LanguageCode)}
        aria-label={t('nav.languageLabel')}
        className={`rounded-lg border px-2.5 py-1.5 text-sm font-medium transition focus:outline-none ${
          darkSurface
            ? 'border-white/25 bg-[#133658] text-white hover:bg-[#19446e]'
            : 'border-slate-300 bg-white text-slate-800 hover:border-slate-400'
        }`}
      >
        {LANGUAGES.map((item) => (
          <option key={item.code} value={item.code} className="bg-white text-slate-900">
            {item.label}
          </option>
        ))}
      </select>
    </div>
  );
};
