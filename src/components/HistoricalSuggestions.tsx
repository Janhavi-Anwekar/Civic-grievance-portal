import { useEffect, useState } from 'react';
import { History } from 'lucide-react';
import { ApiError, apiFetch } from '../services/apiClient';

type Match = {
  problem: string;
  resolution: string;
  score: number;
  category: string;
  subcategory: string;
  department: string;
  verifiedAt: string;
};
type Suggestions = {
  status: 'loading' | 'ready' | 'excluded' | 'unavailable';
  items: Match[];
};

export function HistoricalSuggestions({ cid }: { cid: string }) {
  const [data, setData] = useState<Suggestions>({ status: 'loading', items: [] });
  useEffect(() => {
    let stopped = false;
    let timer: number;
    const controller = new AbortController();
    async function refresh() {
      let result: Suggestions;
      try {
        result = await apiFetch<Suggestions>(
          '/api/staff/cases/' + encodeURIComponent(cid) + '/recommendations',
          { signal: controller.signal, cache: 'no-store' },
        );
      } catch (err) {
        const denied = err instanceof ApiError && [401, 403, 404].includes(err.status ?? 0);
        result = { status: denied ? 'excluded' : 'unavailable', items: [] };
      }
      if (stopped) return;
      setData(result);
      if (result.status !== 'excluded') {
        timer = window.setTimeout(refresh, result.status === 'loading' ? 1800 : 30000);
      }
    }
    void refresh();
    return () => {
      stopped = true;
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [cid]);

  if (data.status === 'excluded') return null;
  return (
    <section className="my-5 rounded-2xl border border-teal-200 bg-teal-50/50 p-4 text-sm text-slate-800">
      <h2 className="flex items-center gap-2 font-bold text-[#0F2942]">
        <History className="h-5 w-5 shrink-0 text-teal-700" aria-hidden />
        Similar Past Complaints &amp; Suggested Resolutions
      </h2>
      <div aria-live="polite" className="mt-2 text-xs text-slate-600">
        {data.status === 'loading' && 'Checking verified history…'}
        {data.status === 'unavailable' && 'History is temporarily unavailable. You can continue investigating.'}
        {data.status === 'ready' && !data.items.length && 'No relevant historical resolution was found.'}
        {!!data.items.length && 'AI-generated historical recommendations. Similarity does not establish the cause. Investigate independently before deciding what to do.'}
      </div>
      {data.items.map((item, i) => (
        <article key={i} className="mt-3 rounded-xl border border-teal-100 bg-white p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-semibold">{item.problem}</h3>
            <span className="rounded-full bg-teal-50 px-2 py-1 text-xs font-medium text-teal-800">
              Similarity {item.score.toFixed(3)}
            </span>
          </div>
          <p className="mt-2 leading-relaxed">{item.resolution}</p>
          <p className="mt-3 text-xs text-slate-600">{item.category} · {item.subcategory}</p>
          <p className="mt-1 text-xs text-slate-600">{item.department} · Verified {new Date(item.verifiedAt).toLocaleDateString()}</p>
        </article>
      ))}
    </section>
  );
}

