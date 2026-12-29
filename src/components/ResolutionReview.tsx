import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { History, Resolution, useResolutions } from '../services/useResolutions';

type Submit = (path: string, data: unknown) => Promise<boolean>;

const button = 'rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold';
const input = 'block w-full rounded-lg border border-slate-300 bg-white p-2 text-sm';

function Review({ row, actions, submit }: { row: Resolution; actions: History['actions']; submit: Submit }) {
  const { t } = useTranslation();
  const [action, select] = useState('');
  const path = 'cases/' + row.complaintId + '/resolutions/' + row.id;
  if (row.canReview) return <div className="space-y-2">
    <button type="button" className={button} onClick={() => void submit(path + '/review', { decision: 'verified' })}>
      {t('resolution.verify')}
    </button>
    <form className="space-y-2" onSubmit={e => {
      e.preventDefault();
      void submit(path + '/review', { decision: 'rejected', reason: new FormData(e.currentTarget).get('reason') });
    }}>
      <textarea required maxLength={1500} className={input} name="reason" aria-label={t('resolution.reason')} placeholder={t('resolution.reason')} />
      <button className={button}>{t('resolution.reject')}</button>
    </form>
  </div>;
  if (row.status === 'pending') return <p>{t('resolution.independent')}</p>;
  if (!row.problem) return null;
  return <form className="space-y-2" onSubmit={e => {
    e.preventDefault();
    void submit(path + '/privacy', { confirmed: true, problem: row.problem, action, summary: actions[action] });
  }}>
    <strong>{t('resolution.privacy')}</strong>
    <p lang="en">{row.problem}</p>
    <select required className={input} aria-label={t('resolution.choose')} value={action} onChange={e => select(e.target.value)}>
      <option value="">{t('resolution.choose')}</option>
      {Object.keys(actions).map(key => <option key={key} value={key}>{t('resolution.' + key)}</option>)}
    </select>
    {action && <div key={action} className="space-y-2">
      <p lang="en">{actions[action]}</p>
      <label className="block"><input type="checkbox" required /> {t('resolution.confirm')}</label>
      <button className={button}>{t('resolution.approve')}</button>
    </div>}
  </form>;
}

export function ResolutionHistory({ history, cid, submit }: {
  history: ReturnType<typeof useResolutions>; cid: string; submit?: Submit;
}) {
  const { t } = useTranslation();
  return <div className="space-y-2 text-sm">
    {history.rows.filter(r => r.complaintId === cid).map((row, i) =>
      <div key={row.id} className="my-2 space-y-2 rounded-lg bg-slate-50 p-3 break-words">
        <strong>{t('resolution.title')} #{row.version} · {t('resolution.' + row.status)}</strong>
        <p>{new Date(row.timestamp).toLocaleString()}</p>
        <p>{row.description}</p>
        {row.reason && <p>{t('resolution.reason')} · {row.reason}</p>}
        {!i && row.status === 'rejected' && <p>{t('resolution.instructions')}</p>}
        {row.sanitizedProblem && <p>{t('staff.privacy_approved')} · <span lang="en">{row.sanitizedProblem} — {row.sanitizedResolution}</span></p>}
        {submit && !i && <Review row={row} actions={history.actions} submit={submit}/>}
      </div>)}
  </div>;
}
