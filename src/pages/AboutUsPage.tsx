import React from 'react';
import {
  ArrowDown,
  CheckCircle2,
  Compass,
  Cpu,
  Eye,
  HeartHandshake,
  Layers,
  ShieldCheck,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';

interface RoadmapPhase {
  phase: string;
  title: string;
  desc: string;
}

export const AboutUsPage: React.FC = () => {
  const { t } = useTranslation();

  const benefits = t('about.benefits', { returnObjects: true }) as string[];
  const architectureSteps = t('about.architectureSteps', {
    returnObjects: true,
  }) as string[];
  const phases = t('about.phases', { returnObjects: true }) as RoadmapPhase[];

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      {/* Header */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8">
        <h1 className="text-2xl font-bold text-[#0F2942] sm:text-3xl">
          {t('about.title')}
        </h1>
        <p className="mt-2 max-w-3xl text-base text-slate-600">
          {t('about.subtitle')}
        </p>

        {/* Mission & Vision */}
        <div className="mt-8 grid gap-6 md:grid-cols-2">
          <div className="rounded-xl border border-[#0D7A6F]/25 bg-[#E6F4F2]/60 p-5">
            <div className="flex items-center gap-2 text-[#0D7A6F]">
              <Compass className="h-5 w-5" aria-hidden="true" />
              <h2 className="text-lg font-bold text-[#0F2942]">
                {t('about.missionTitle')}
              </h2>
            </div>
            <p className="mt-2.5 text-sm leading-relaxed text-slate-800">
              {t('about.missionText')}
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-[#F6F8FB] p-5">
            <div className="flex items-center gap-2 text-[#0F2942]">
              <Eye className="h-5 w-5 text-[#0D7A6F]" aria-hidden="true" />
              <h2 className="text-lg font-bold text-[#0F2942]">
                {t('about.visionTitle')}
              </h2>
            </div>
            <p className="mt-2.5 text-sm leading-relaxed text-slate-700">
              {t('about.visionText')}
            </p>
          </div>
        </div>

        {/* Why & How */}
        <div className="mt-6 grid gap-6 md:grid-cols-2">
          <div>
            <h2 className="text-lg font-bold text-[#0F2942]">
              {t('about.whyTitle')}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              {t('about.whyText')}
            </p>
          </div>

          <div>
            <h2 className="text-lg font-bold text-[#0F2942]">
              {t('about.howTitle')}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              {t('about.howText')}
            </p>
          </div>
        </div>

        {/* Citizen Benefits */}
        <div className="mt-8 rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center gap-2">
            <HeartHandshake className="h-5 w-5 text-[#0D7A6F]" aria-hidden="true" />
            <h2 className="text-lg font-bold text-[#0F2942]">
              {t('about.benefitsTitle')}
            </h2>
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {Array.isArray(benefits) &&
              benefits.map((b, idx) => (
                <div
                  key={idx}
                  className="flex items-start gap-2.5 rounded-lg bg-[#F6F8FB] p-3 text-sm text-slate-800"
                >
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#0D7A6F]" aria-hidden="true" />
                  <span>{b}</span>
                </div>
              ))}
          </div>
        </div>
      </div>

      {/* Technology Overview & Governance */}
      <section className="mt-8 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8">
        <div className="flex items-center gap-2">
          <Cpu className="h-5 w-5 text-[#0D7A6F]" aria-hidden="true" />
          <h2 className="text-xl font-bold text-[#0F2942]">
            {t('about.techTitle')}
          </h2>
        </div>

        <div className="mt-4 flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm font-medium text-amber-950">
          <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" aria-hidden="true" />
          <p>{t('about.techDisclaimer')}</p>
        </div>

        <div className="mt-6 grid gap-8 lg:grid-cols-2">
          {/* Planned Architecture Flow */}
          <div>
            <h3 className="text-base font-bold text-[#0F2942]">
              {t('about.architectureTitle')}
            </h3>
            <div className="mt-4 space-y-2">
              {Array.isArray(architectureSteps) &&
                architectureSteps.map((stepText, idx) => (
                  <React.Fragment key={idx}>
                    <div className="rounded-lg border border-slate-200 bg-[#F6F8FB] px-4 py-2.5 text-xs font-semibold text-[#0F2942]">
                      {stepText}
                    </div>
                    {idx < architectureSteps.length - 1 && (
                      <div className="flex justify-center">
                        <ArrowDown className="h-3.5 w-3.5 text-[#0D7A6F]" aria-hidden="true" />
                      </div>
                    )}
                  </React.Fragment>
                ))}
            </div>
          </div>

          {/* 7-Phase Roadmap */}
          <div>
            <div className="flex items-center gap-2">
              <Layers className="h-4 w-4 text-[#0D7A6F]" aria-hidden="true" />
              <h3 className="text-base font-bold text-[#0F2942]">
                {t('about.roadmapTitle')}
              </h3>
            </div>
            <div className="mt-4 space-y-2.5">
              {Array.isArray(phases) &&
                phases.map((p, idx) => (
                  <div
                    key={idx}
                    className={`rounded-xl border p-3.5 ${
                      idx === 0
                        ? 'border-[#0D7A6F] bg-[#E6F4F2]/60'
                        : 'border-slate-200 bg-white'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#0D7A6F]">
                        {p.phase}
                      </span>
                      <span className="text-xs font-bold text-[#0F2942]">
                        {p.title}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-600">{p.desc}</p>
                  </div>
                ))}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
