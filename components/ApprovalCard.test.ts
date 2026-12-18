// @vitest-environment jsdom

import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DynamicToolUIPart } from 'ai';
import ToolCallCard from './ToolCallCard';
import AgentLog from './AgentLog';

let container: HTMLDivElement;
let root: Root;
const part: DynamicToolUIPart = {
  type: 'dynamic-tool', toolName: 'request_approval', toolCallId: 'approval-1',
  state: 'output-available', input: { summary: '请选择实现方案', options: ['只生成数据', '数据和接口'] }, output: {},
};
beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

describe('approval selection and confirmation', () => {
  it('waits for an explicit confirmation and prevents double submission', async () => {
    const onRespond = vi.fn();
    await act(async () => root.render(createElement(ToolCallCard, { part, interactive: true, onRespond })));
    const confirm = container.querySelector<HTMLButtonElement>('[type="submit"]')!;
    expect(confirm.disabled).toBe(true);
    expect(container.querySelector('.devcopilot-icon-pending')).not.toBeNull();
    expect(container.querySelector('.devcopilot-icon-check-small')).toBeNull();
    await act(async () => container.querySelectorAll<HTMLInputElement>('[type="radio"]')[1].click());
    expect(onRespond).not.toHaveBeenCalled();
    expect(confirm.disabled).toBe(false);
    await act(async () => { confirm.click(); confirm.click(); });
    expect(onRespond).toHaveBeenCalledExactlyOnceWith('数据和接口');
  });
  it('keeps older questions read-only and restores the selected answer from conversation history', async () => {
    const onRespond = vi.fn();
    await act(async () => root.render(createElement(AgentLog, {
      onRespond, onExample: vi.fn(), isStreaming: false, messages: [
        { id: 'a', role: 'assistant', parts: [part] },
        { id: 'u', role: 'user', parts: [{ type: 'text', text: '数据和接口' }] },
      ],
    })));
    expect(container.querySelector('.approval-card')?.textContent).toContain('已确认');
    const radios = container.querySelectorAll<HTMLInputElement>('[type="radio"]');
    expect(radios[1].checked).toBe(true);
    expect([...radios].every(radio => radio.matches(':disabled'))).toBe(true);
    expect(container.querySelector('[type="submit"]')).toBeNull();
    expect(onRespond).not.toHaveBeenCalled();
  });
  it('blocks malformed or failed requests and allows replying through the composer', async () => {
    await act(async () => root.render(createElement(ToolCallCard, {
      part: { ...part, state: 'output-error', output: undefined, errorText: 'invalid input' } as DynamicToolUIPart, interactive: true, onRespond: vi.fn(),
    })));
    expect(container.textContent).toContain('确认请求失败');
    expect(container.querySelector('[role="alert"]')?.textContent).toContain('请在下方回复');
    expect(container.querySelector<HTMLButtonElement>('[type="submit"]')?.disabled).toBe(true);
  });
  it('preserves complete long options and exposes the native radio group', async () => {
    const longOption = '完整方案内容'.repeat(150);
    await act(async () => root.render(createElement(ToolCallCard, {
      part: { ...part, input: { summary: longOption, options: [longOption] } }, interactive: true, onRespond: vi.fn(),
    })));
    expect(container.querySelector('.approval-option-label')?.textContent).toBe(longOption);
    expect(container.querySelector('.approval-summary')?.textContent).toBe(longOption);
    expect(container.querySelector('fieldset legend')?.textContent).toBe('请选择一个方案');
  });
  it('allows another confirmation attempt after a synchronous submission failure', async () => {
    const onRespond = vi.fn().mockImplementationOnce(() => { throw new Error('failed'); });
    await act(async () => root.render(createElement(ToolCallCard, { part, interactive: true, onRespond })));
    await act(async () => container.querySelector<HTMLInputElement>('[type="radio"]')!.click());
    await act(async () => container.querySelector<HTMLButtonElement>('[type="submit"]')!.click());
    expect(container.querySelector('[role="alert"]')?.textContent).toContain('提交失败');
    expect(container.querySelector<HTMLButtonElement>('[type="submit"]')?.disabled).toBe(false);
    await act(async () => container.querySelector<HTMLButtonElement>('[type="submit"]')!.click());
    expect(onRespond).toHaveBeenCalledTimes(2);
  });
});
