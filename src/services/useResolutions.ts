import { useEffect, useState } from 'react';
import { apiFetch } from './apiClient';

export type Resolution = {
  id: string; complaintId: string; version: number; timestamp: string;
  description: string; status: string; reason: string | null; canReview: boolean;
  problem: string | null; sanitizedProblem: string | null; sanitizedResolution: string | null;
};
export type History = { rows: Resolution[]; actions: Record<string, string> };
export function useResolutions(revision: number) {
  const [history, setHistory] = useState<History>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    apiFetch<History>('/api/staff/resolutions').then(result => {
      if (active) { setHistory(result); setFailed(false); }
    }).catch(() => { if (active) { setHistory(undefined); setFailed(true); } });
    return () => { active = false; };
  }, [revision]);
  return { rows: history?.rows ?? [], actions: history?.actions ?? {}, failed };
}
