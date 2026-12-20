import React from 'react';
import { Landmark } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';

export const Footer: React.FC = () => {
  const { t } = useTranslation();

  return (
    <footer className="mt-16 border-t border-slate-200 bg-[#0F2942] text-slate-200">
      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-10 sm:px-6 md:grid-cols-3">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#0D7A6F] text-white">
              <Landmark className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <p className="text-base font-bold text-white">{t('brand.name')}</p>
              <p className="text-xs text-slate-300">{t('brand.tagline')}</p>
            </div>
          </div>
          <p className="mt-3 text-xs leading-relaxed text-slate-300">
            {t('footer.description')}
          </p>
        </div>

        <div>
          <h3 className="text-sm font-semibold text-white">
            {t('footer.navigationTitle')}
          </h3>
          <ul className="mt-3 space-y-2 text-xs text-slate-300">
            <li>
              <Link to="/" className="hover:text-white hover:underline">
                {t('nav.home')}
              </Link>
            </li>
            <li>
              <Link to="/register-complaint" className="hover:text-white hover:underline">
                {t('nav.registerComplaint')}
              </Link>
            </li>
            <li>
              <Link to="/departments" className="hover:text-white hover:underline">
                {t('nav.departments')}
              </Link>
            </li>
            <li>
              <Link to="/track" className="hover:text-white hover:underline">
                {t('nav.trackComplaint')}
              </Link>
            </li>
            <li>
              <Link to="/guidelines" className="hover:text-white hover:underline">
                {t('nav.guidelines')}
              </Link>
            </li>
            <li>
              <Link to="/about" className="hover:text-white hover:underline">
                {t('nav.aboutUs')}
              </Link>
            </li>
          </ul>
        </div>

        <div>
          <h3 className="text-sm font-semibold text-white">
            {t('footer.supportTitle')}
          </h3>
          <p className="mt-3 text-xs leading-relaxed text-slate-300">
            {t('footer.supportNote')}
          </p>
          <div className="mt-3 rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-xs text-slate-200">
            <p>[Demo Placeholder Helpline: +91-0000-000000]</p>
            <p className="mt-0.5">[Demo Email: support.demo@civicportal.example]</p>
          </div>
        </div>
      </div>

      <div className="border-t border-white/10 bg-[#091b2d] px-4 py-4 text-center text-xs text-slate-400">
        {t('footer.copyright')}
      </div>
    </footer>
  );
};
