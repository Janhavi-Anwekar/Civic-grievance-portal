import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ApiError, apiFetch } from '../services/apiClient';

type Reference = {
  source: 'SYNTHETIC_DEMO';
  grievance_id: string;
  score: number;
  status: string;
  problem: string;
  department: string;
  category: string;
  subcategory: string;
  action: string | null;
  feedback: string | null;
  actor: string;
  ai_auto_closed: boolean;
  classification: 'strong' | 'caution' | 'unsuccessful' | 'ai_demo' | 'ongoing' | 'submitted';
  next_step: string;
};
type Results = { method?: 'local' | 'historical'; status: 'ready' | 'excluded' | 'failed' | 'loading' | 'unavailable'; items: Reference[] };

const colors = {
  strong: 'bg-teal-100 text-teal-900',
  unsuccessful: 'bg-red-100 text-red-900',
  caution: 'bg-amber-100 text-amber-900',
  ai_demo: 'bg-violet-100 text-violet-900',
  ongoing: 'bg-blue-100 text-blue-900',
  submitted: 'bg-slate-100 text-slate-800',
};

export function DemoHistoryPanel({ cid }: { cid: string }) {
  const { t } = useTranslation();
  const [result, setResult] = useState<Results>();
  const [evaluation, setEvaluation] = useState<Results>();
  const [semantic, setSemantic] = useState(true);
  useEffect(() => {
    const controller = new AbortController();
    apiFetch<Results>('/api/staff/demo-history/cases/' + encodeURIComponent(cid) + '/recommendations',
      { signal: controller.signal, cache: 'no-store' })
      .then(data => { if (!controller.signal.aborted) setResult(data); })
      .catch(() => { if (!controller.signal.aborted) setResult({ status: 'failed', items: [] }); });
    return () => controller.abort();
  }, [cid]);
  useEffect(() => {
    if (result?.status !== 'ready') return;
    const controller = new AbortController();
    apiFetch<Results>('/api/staff/demo-history/cases/' + encodeURIComponent(cid) + '/historical-evaluation',
      { signal: controller.signal, cache: 'no-store' })
      .then(data => {
        if (!controller.signal.aborted && data.method === 'historical') {
          setEvaluation(data);
        }
      })
      .catch(error => {
        if (controller.signal.aborted) return;
        const denied = error instanceof ApiError && [401, 403, 404].includes(error.status ?? 0);
        if (denied) setResult({ status: 'excluded', items: [] });
        else setEvaluation({ status: 'unavailable', items: [] });
      });
    return () => controller.abort();
  }, [cid, result]);

  if (!result) return <DemoHistoryResults result={{ status: 'loading', items: [] }} />;
  if (result.status === 'excluded') return null;
  return <>
    {result.status === 'ready' && (!evaluation || evaluation.status === 'unavailable') &&
      <p role="status" className="mt-3 text-sm">{t(evaluation ? 'demoHistory.unavailable' : 'demoHistory.loading')}</p>}
    {evaluation?.status === 'ready' && <div className="mt-4 flex gap-3 text-sm">
      <button type="button" className="rounded-lg border px-3 py-2 aria-pressed:bg-teal-100"
        aria-pressed={!semantic} onClick={() => setSemantic(false)}>{t('demoHistory.localView')}</button>
      <button type="button" className="rounded-lg border px-3 py-2 aria-pressed:bg-teal-100"
        aria-pressed={semantic} onClick={() => setSemantic(true)}>{t('demoHistory.aiView')}</button>
    </div>}
    <DemoHistoryResults result={semantic && evaluation?.status === 'ready' ? evaluation : result} />
  </>;
}

export function DemoHistoryResults({ result }: { result: Results }) {
  const { t } = useTranslation();
  if (result.status === 'excluded') return null;
  if (result.status === 'loading' || result.status === 'unavailable') {
    return <p role="status">{t('demoHistory.' + result.status)}</p>;
  }
  const items = result.status === 'ready'
    ? result.items.filter(item => item.source === 'SYNTHETIC_DEMO').slice(0, 4) : [];
  return <section className="my-5 space-y-3 rounded-2xl border border-amber-200 bg-amber-50/40 p-4 text-sm">
    <h2 className="font-bold text-[#0F2942]">{t('demoHistory.title')}</h2>
    <p className="text-xs font-semibold text-amber-900">{t(result.method === 'historical' ? 'demoHistory.aiDisclaimer' : 'demoHistory.disclaimer')}</p>
    {result.status === 'failed' && <p role="status">{t('staff.error')}</p>}
    {result.status === 'ready' && !items.length && <p>{t('demoHistory.empty')}</p>}
    {items.map((item, index) => <details key={item.grievance_id} open={index === 0}
      className="rounded-xl border border-slate-200 bg-white p-3">
      <summary className="cursor-pointer leading-7">
        <span className={'mr-2 rounded-md px-2 py-1 font-semibold ' + colors[item.classification]}>
          {t('demoHistory.' + item.classification)}
        </span>
        {item.grievance_id} · {t(result.method === 'historical' ? 'demoHistory.aiScore' : 'demoHistory.score')} {Math.round(item.score * 100)}%
      </summary>
      <div className="mt-2 space-y-2 break-words">
        <p>{t('status.' + item.status.toLowerCase().replace(' ', '_'))} · {item.department} · {item.category} · {item.subcategory}</p>
        <p lang="en">{item.problem}</p>
        {(item.actor === 'AI_SYSTEM_DEMO' || item.ai_auto_closed) &&
          <strong className="block text-violet-900">{t('demoHistory.ai_demo')}</strong>}
        {item.action && <p><strong>{t(item.status === 'Resolved' || item.status === 'Closed' ? 'demoHistory.resolution' : 'demoHistory.action')} </strong><span lang="en">{item.action}</span></p>}
        <p>{t('demoHistory.feedback')} · {t('demoHistory.' + (item.feedback || 'No feedback received'))}</p>
        <p className="border-t border-slate-100 pt-2 font-medium">{t('demoHistory.' + item.next_step)}</p>
      </div>
    </details>)}
  </section>;
}
