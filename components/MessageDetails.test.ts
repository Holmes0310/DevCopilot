// @vitest-environment jsdom

import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MessageActions, TaskDuration } from './MessageDetails';
import AgentLog from './AgentLog';

let container: HTMLDivElement;
let root: Root;
const writeText = vi.fn();

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
  writeText.mockReset().mockResolvedValue(undefined);
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.useRealTimers();
});

describe('message details', () => {
  it('enables retry and sharing and keeps feedback mutually exclusive and persistent', async () => {
    localStorage.clear();
    const retry = vi.fn();
    await act(async () => root.render(createElement(MessageActions, { text: '回答内容', messageId: 'answer-1', onRetry: retry })));
    await act(async () => container.querySelector<HTMLButtonElement>('[aria-label="重新生成"]')!.click());
    expect(retry).toHaveBeenCalledOnce();
    await act(async () => container.querySelector<HTMLButtonElement>('[aria-label="分享回答"]')!.click());
    expect(writeText).toHaveBeenCalledWith('回答内容');
    const like = container.querySelector<HTMLButtonElement>('[aria-label="有帮助"]')!;
    const dislike = container.querySelector<HTMLButtonElement>('[aria-label="无帮助"]')!;
    await act(async () => like.click());
    expect(like.getAttribute('aria-pressed')).toBe('true');
    await act(async () => dislike.click());
    expect(like.getAttribute('aria-pressed')).toBe('false');
    expect(dislike.getAttribute('aria-pressed')).toBe('true');
    expect(localStorage.getItem('devcopilot:feedback:answer-1')).toBe('Unlike');
    await act(async () => dislike.click());
    expect(localStorage.getItem('devcopilot:feedback:answer-1')).toBeNull();
  });
  it('copies the exact message and shows feedback while unsupported actions stay disabled', async () => {
    const createdAt = Date.parse('2026-11-07T03:00:00+08:00');
    await act(async () => root.render(createElement(MessageActions, { text: '需求\n第二行', user: true, createdAt })));
    expect(container.querySelector('time')?.dateTime).toBe(new Date(createdAt).toISOString());
    for (const name of ['Copy', 'share', 'Delete', 'revert']) expect(container.querySelector(`svg.devcopilot-icon-${name}`)).not.toBeNull();
    await act(async () => container.querySelector<HTMLButtonElement>('[aria-label="复制消息"]')!.click());
    expect(writeText).toHaveBeenCalledWith('需求\n第二行');
    expect(container.querySelector('[role="status"]')?.textContent).toBe('已复制');
    expect([...container.querySelectorAll<HTMLButtonElement>('button[title*="暂未开放"]')].every(button => button.disabled)).toBe(true);
  });
  it('reports clipboard denial and does not invent a time for older messages', async () => {
    writeText.mockRejectedValue(new Error('denied'));
    await act(async () => root.render(createElement(MessageActions, { text: '需求', user: true })));
    expect(container.querySelector('time')).toBeNull();
    expect(container.textContent).toContain('时间未记录');
    await act(async () => container.querySelector<HTMLButtonElement>('[aria-label="复制消息"]')!.click());
    expect(container.querySelector('[role="status"]')?.textContent).toContain('复制失败');
  });
  it('updates elapsed time during a run and keeps the completed duration fixed', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(100000);
    const toggle = vi.fn();
    await act(async () => root.render(createElement(TaskDuration, { startedAt: 100000, running: true, expanded: true, onToggle: toggle })));
    await act(async () => vi.advanceTimersByTime(2000));
    expect(container.textContent).toContain('任务耗时 2s');
    await act(async () => container.querySelector('button')!.click());
    expect(toggle).toHaveBeenCalledOnce();
    await act(async () => root.render(createElement(TaskDuration, { durationMs: 680000, running: false, expanded: false })));
    await act(async () => vi.advanceTimersByTime(5000));
    expect(container.textContent).toContain('任务耗时 11m 20s');
  });
  it('expands a long user message and preserves approval controls when folding the tool trace', async () => {
    await act(async () => root.render(createElement(AgentLog, { isStreaming: false, onRespond: vi.fn(), onExample: vi.fn(), messages: [
      { id: 'u', role: 'user', parts: [{ type: 'text', text: '详细需求'.repeat(200) }] },
      { id: 'a', role: 'assistant', metadata: { durationMs: 1200 }, parts: [
        { type: 'dynamic-tool', toolCallId: 't', toolName: 'request_approval', state: 'output-available', input: { summary: '请确认方案', options: ['继续', '调整'] }, output: {} },
      ] },
    ] })));
    const expand = container.querySelector<HTMLButtonElement>('.user-message__expand-button')!;
    await act(async () => expand.click());
    expect(expand.getAttribute('aria-expanded')).toBe('true');
    expect(container.querySelector('.user-message__text-content--collapsed')).toBeNull();
    await act(async () => container.querySelector<HTMLButtonElement>('.todo-progress-divider__label')!.click());
    expect(container.querySelector('.todo-progress-divider__label')?.getAttribute('aria-expanded')).toBe('false');
    expect(container.textContent).toContain('请确认方案');
  });
});

it('renders model reasoning separately and supports expanding the original thinking block', async () => {
  await act(async () => root.render(createElement(AgentLog, {
    messages: [{ id: 'reasoning-message', role: 'assistant', parts: [
      { type: 'reasoning', text: '检查现有结构并确认实现范围。', state: 'done' },
      { type: 'text', text: '请确认范围。' },
    ] }],
    isStreaming: false, onExample: vi.fn(), onRespond: vi.fn(),
  })));
  const thinking = container.querySelector<HTMLDetailsElement>('.process-thinking')!;
  expect(thinking).not.toBeNull();
  expect(thinking.open).toBe(false);
  expect(thinking.querySelector('.thinkingContent')?.textContent).toBe('检查现有结构并确认实现范围。');
  expect(container.querySelector('.msg-text')?.textContent).toBe('请确认范围。');
  await act(async () => thinking.querySelector('summary')!.click());
  expect(thinking.open).toBe(true);
});

it('renders reply headings, emphasis, tables and code blocks instead of raw Markdown', async () => {
  const text = ['已完成 **粒子引力沙盒**。', '', '### 玩法', '', '| 操作 | 效果 |', '| --- | --- |', '| 按住 `Shift` | 临时排斥 |', '', '- 支持暂停', '- 支持重置', '', '```js', 'const ready = true;', '```'].join('\n');
  await act(async () => root.render(createElement(AgentLog, {
    messages: [{ id: 'markdown-answer', role: 'assistant', parts: [{ type: 'text', text }] }],
    isStreaming: false, onExample: vi.fn(), onRespond: vi.fn(),
  })));
  expect(container.querySelector('strong')?.textContent).toBe('粒子引力沙盒');
  expect(container.querySelector('h3')?.textContent).toBe('玩法');
  expect(container.querySelectorAll('table tbody tr')).toHaveLength(1);
  expect(container.querySelector('table code')?.textContent).toBe('Shift');
  expect(container.querySelectorAll('.markdown-ul > li')).toHaveLength(2);
  expect(container.querySelector('.code-block-toolbar')?.textContent).toContain('js');
  await act(async () => container.querySelector<HTMLButtonElement>('[aria-label="复制代码"]')!.click());
  expect(writeText).toHaveBeenCalledWith('const ready = true;\n');
});

it('does not execute HTML or unsafe links in model replies', async () => {
  await act(async () => root.render(createElement(AgentLog, {
    messages: [{ id: 'unsafe-markdown', role: 'assistant', parts: [{ type: 'text', text: '<script>alert(1)</script>\n\n[链接](javascript:alert%281%29)' }] }],
    isStreaming: false, onExample: vi.fn(), onRespond: vi.fn(),
  })));
  expect(container.querySelector('script')).toBeNull();
  expect(container.querySelector('a')?.getAttribute('href') || '').not.toMatch(/^javascript:/i);
});
