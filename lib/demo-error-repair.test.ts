import { expect, it, vi } from 'vitest';
import { JSDOM, VirtualConsole } from 'jsdom';
import { orderDemoHtml, ORDER_DATA, ERROR_REPAIR_PROMPT } from './demo-error-repair';
import { demoReducer, emptyDemo, CONFIRM_GENERATION, ERROR_REPAIR_SCOPE, KEEP_ERROR, CONFIRM_REPAIR } from './demo-flow';

it('renders the original error and repaired six-row dashboard offline with the same dirty data', async () => {
  for (const repaired of [false, true]) {
    const fetch = vi.fn(() => { throw new Error('Demo must stay offline'); });
    const dom = new JSDOM(orderDemoHtml(repaired), { runScripts: 'dangerously', virtualConsole: new VirtualConsole(), beforeParse(window) { window.fetch = fetch; } });
    try {
      await new Promise(resolve => setTimeout(resolve, 230));
      const document = dom.window.document;
      if (!repaired) {
        expect(document.querySelector('[data-testid="error-message"]')?.textContent).toContain('toFixed');
        expect(document.querySelector('.kv')?.textContent).toContain('ORD-1003');
        document.querySelector<HTMLButtonElement>('#retry')!.click();
        await new Promise(resolve => setTimeout(resolve, 230));
        expect(document.querySelector('[data-testid="error-panel"]')).not.toBeNull();
        expect(document.querySelector('tbody')).toBeNull();
      } else {
        expect(document.querySelector('[data-testid="error-panel"]')).toBeNull();
        expect(document.querySelectorAll('tbody tr')).toHaveLength(6);
        expect(document.querySelector('[data-testid="invalid-amount-2"]')?.textContent).toContain('null');
        expect(document.querySelector('[data-testid="invalid-date-2"]')?.textContent).toContain('2025-13-45');
        expect(document.querySelector('[data-testid="data-warning"]')?.textContent).toContain('1 条数据');
        document.querySelector<HTMLButtonElement>('#reload')!.click();
        await new Promise(resolve => setTimeout(resolve, 230));
        expect(document.querySelectorAll('tbody tr')).toHaveLength(6);
      }
      expect(fetch).not.toHaveBeenCalled();
    } finally { dom.window.close(); }
  }
});

it('holds the error until approval and preserves the mock artifact through repair and stop/resume', () => {
  let now = 0;
  let state = demoReducer(emptyDemo('repair-test'), { type: 'start', input: { text: ERROR_REPAIR_PROMPT, attachments: [] }, now: ++now });
  state = demoReducer(state, { type: 'advance', now: ++now });
  state = demoReducer(state, { type: 'reply', text: ERROR_REPAIR_SCOPE, now: ++now });
  state = demoReducer(state, { type: 'reply', text: CONFIRM_GENERATION, now: ++now });
  state = demoReducer(state, { type: 'advance', now: ++now });
  state = demoReducer(state, { type: 'advance', now: ++now });
  expect(state.phase).toBe('repair_review');
  expect(demoReducer(state, { type: 'advance', now: ++now })).toBe(state);
  state = demoReducer(state, { type: 'reply', text: KEEP_ERROR, now: ++now });
  expect(state.phase).toBe('repair_review');
  state = demoReducer(state, { type: 'reply', text: CONFIRM_REPAIR, now: ++now });
  state = demoReducer(state, { type: 'stop', now: ++now });
  expect(state.resumePhase).toBe('repairing');
  state = demoReducer(state, { type: 'retry', now: ++now });
  state = demoReducer(state, { type: 'advance', now: ++now });
  state = demoReducer(state, { type: 'advance', now: ++now });
  expect(state.phase).toBe('complete');
  expect(state.files.find(file => file.path.endsWith('/orders.json'))?.content).toBe(ORDER_DATA);
  expect(state.files.find(file => file.path.endsWith('/app.js'))?.op).toBe('edit');
});
