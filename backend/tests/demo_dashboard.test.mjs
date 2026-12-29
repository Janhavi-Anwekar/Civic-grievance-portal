// Run from the project root with node --test backend/tests/demo_dashboard.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { createServer } from 'vite';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import i18next from 'i18next';
import { I18nextProvider } from 'react-i18next';

test('synthetic dashboard labels, actions, warnings and excluded states', async () => {
  const server = await createServer({
    configFile: false, appType: 'custom', server: { middlewareMode: true, hmr: false, watch: null },
    esbuild: { jsx: 'automatic' },
  });
  try {
    const { DemoHistoryResults } = await server.ssrLoadModule('/src/components/DemoHistoryPanel.tsx');
    const cases = [
      ['strong', 'compare_action'], ['caution', 'verify_outcome'],
      ['unsuccessful', 'investigate_failure'], ['ongoing', 'check_progress'],
      ['submitted', 'inspect_problem'], ['ai_demo', 'human_review'],
    ];
    for (const lng of ['en', 'hi', 'mr']) {
      const translation = JSON.parse(readFileSync('src/locales/' + lng + '.json', 'utf8'));
      const labels = translation.demoHistory;
      const i18n = i18next.createInstance();
      await i18n.init({ lng, resources: { [lng]: { translation } }, interpolation: { escapeValue: false } });
      const render = result => renderToStaticMarkup(createElement(I18nextProvider, { i18n },
        createElement(DemoHistoryResults, { result })));
      assert.equal(render({ status: 'excluded', items: [] }), '');
      assert.ok(render({ status: 'ready', items: [] }).includes(labels.empty));
      for (const status of ['loading', 'unavailable']) {
        assert.ok(render({ status, items: [] }).includes(labels[status]));
      }
      const items = Array.from({ length: 6 }, (_, i) => ({
        source: 'SYNTHETIC_DEMO', classification: 'ongoing', next_step: 'check_progress',
        category: 'Water', department: 'Supply', status: 'Submitted', score: 0.8, grievance_id: 'row-' + i,
      }));
      const limited = render({ method: 'historical', status: 'ready',
        items: [{ ...items[0], source: 'OTHER', grievance_id: 'restricted' }, ...items] });
      assert.equal(limited.match(/<details/g)?.length, 4);
      assert.ok(limited.includes('Water') && !limited.includes('restricted') && !limited.includes('row-4'));
      for (const [classification, next_step] of cases) {
        const open = ['ongoing', 'submitted'].includes(classification);
        const item = { classification, next_step, grievance_id: 'GRV-00000', score: 0.81,
          source: 'SYNTHETIC_DEMO', problem: 'Sample issue', status: open ? 'Submitted' : 'Closed',
          ai_auto_closed: classification === 'unsuccessful', action: open ? null : 'Recorded action' };
        const html = render({ status: 'ready', items: [item] });
        for (const text of [labels.disclaimer, labels[classification], labels[next_step], '81%', 'Sample issue']) {
          assert.ok(html.includes(text), text);
        }
        const remote = render({ method: 'historical', status: 'ready', items: [item] });
        assert.ok(remote.includes(labels.aiScore) && remote.includes(labels.aiDisclaimer));
        assert.equal(html.includes('Recorded action'), !open);
        if (!open) assert.ok(remote.includes(labels.resolution));
        if (item.ai_auto_closed) assert.ok(html.includes(labels.ai_demo));
      }
    }
  } finally {
    await server.close();
  }
});
