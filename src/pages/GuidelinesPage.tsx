import React, { useState } from 'react';
import { BookOpen, ChevronDown, ChevronUp, HelpCircle } from 'lucide-react';
import { useTranslation } from 'react-i18next';

interface GuideStep {
  title: string;
  desc: string;
}

interface FaqItem {
  q: string;
  a: string;
}

export const GuidelinesPage: React.FC = () => {
  const { t } = useTranslation();
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const steps = t('guidelines.steps', { returnObjects: true }) as GuideStep[];
  const faqs = t('guidelines.faqs', { returnObjects: true }) as FaqItem[];

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
      <div>
        <h1 className="text-2xl font-bold text-[#0F2942] sm:text-3xl">
          {t('guidelines.title')}
        </h1>
        <p className="mt-1.5 text-sm text-slate-600">{t('guidelines.subtitle')}</p>
      </div>

      {/* 10-Step Citizen Guide */}
      <section className="mt-8">
        <div className="flex items-center gap-2 text-[#0F2942]">
          <BookOpen className="h-5 w-5 text-[#0D7A6F]" aria-hidden="true" />
          <h2 className="text-xl font-bold">{t('guidelines.stepsTitle')}</h2>
        </div>

        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          {Array.isArray(steps) &&
            steps.map((step, idx) => (
              <article
                key={idx}
                className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
              >
                <h3 className="text-sm font-bold text-[#0F2942]">{step.title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                  {step.desc}
                </p>
              </article>
            ))}
        </div>
      </section>

      {/* FAQs */}
      <section id="faqs" className="mt-12">
        <div className="flex items-center gap-2 text-[#0F2942]">
          <HelpCircle className="h-5 w-5 text-[#0D7A6F]" aria-hidden="true" />
          <h2 className="text-xl font-bold">{t('guidelines.faqTitle')}</h2>
        </div>

        <div className="mt-4 space-y-3">
          {Array.isArray(faqs) &&
            faqs.map((faq, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div
                  key={idx}
                  className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs"
                >
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left text-sm font-bold text-[#0F2942] hover:bg-slate-50"
                  >
                    <span>{faq.q}</span>
                    {isOpen ? (
                      <ChevronUp className="h-4 w-4 shrink-0 text-[#0D7A6F]" aria-hidden="true" />
                    ) : (
                      <ChevronDown className="h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />
                    )}
                  </button>
                  {isOpen && (
                    <div className="border-t border-slate-100 bg-[#F6F8FB] px-5 py-3.5 text-sm leading-relaxed text-slate-700">
                      {faq.a}
                    </div>
                  )}
                </div>
              );
            })}
        </div>
      </section>
    </div>
  );
};
