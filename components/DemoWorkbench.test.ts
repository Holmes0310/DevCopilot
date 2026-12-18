// @vitest-environment jsdom

import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import DemoWorkbench from './DemoWorkbench';
import { POMODORO_PROMPT } from '@/lib/demo-pomodoro';

let container: HTMLDivElement;
let root: Root;
beforeEach(() => {
  vi.useFakeTimers();
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
  vi.stubGlobal('matchMedia', vi.fn((query: string) => ({
    matches: false, media: query, onchange: null,
    addListener: vi.fn(), removeListener: vi.fn(),
    addEventListener: vi.fn(), removeEventListener: vi.fn(), dispatchEvent: vi.fn(),
  })));
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

async function tick(milliseconds: number) {
  await act(async () => { vi.advanceTimersByTime(milliseconds); });
}
async function click(selector: string) {
  const button = container.querySelector<HTMLElement>(selector);
  expect(button).not.toBeNull();
  await act(async () => button!.click());
}
async function confirmLatest() {
  const cards = container.querySelectorAll('.approval-card');
  const latest = cards[cards.length - 1];
  await act(async () => latest.querySelector<HTMLInputElement>('input[type="radio"]')!.click());
  await act(async () => latest.querySelector<HTMLButtonElement>('button[type="submit"]')!.click());
}
async function mount() {
  await act(async () => root.render(createElement(DemoWorkbench, { initialInput: { text: '创建活动报名页', attachments: [] } })));
}

it('fills the selected demo project and waits for Send before replaying its interactive artifact', async () => {
  await act(async () => root.render(createElement(DemoWorkbench)));
  const project = Array.from(container.querySelectorAll<HTMLButtonElement>('.task-list-item')).find(item => item.textContent === '番茄钟');
  expect(project).toBeDefined();
  await act(async () => project!.click());
  expect(container.querySelector<HTMLTextAreaElement>('[aria-label="任务描述"]')?.value).toBe(POMODORO_PROMPT);
  await tick(2000);
  expect(container.querySelector('.conversation-stages')).toBeNull();
  expect(container.querySelector('.approval-card')).toBeNull();
  await click('[aria-label="发送任务"]');
  await tick(900);
  expect(container.textContent).toContain('番茄钟 + 待办清单');
  await confirmLatest(); await confirmLatest();
  await tick(850); await tick(800); await tick(850);
  const html = container.querySelector<HTMLIFrameElement>('iframe[title="演示生成预览"]')?.getAttribute('srcdoc');
  expect(html).toContain('FocusFlow');
  expect(html).toContain('id="time"');
  expect(html).not.toContain('提交体验');
  expect(container.textContent).toContain('番茄钟已交付');
});

it('uses the same conversation toolbar structure as real execution', async () => {
  await mount();
  const toolbar = container.querySelector('.conversation-toolbar');
  expect(toolbar).not.toBeNull();
  expect(toolbar?.querySelector('.conversation-task-icon')).not.toBeNull();
  expect(toolbar?.querySelector('.conversation-status.running')).not.toBeNull();
  expect(toolbar?.querySelector('.conversation-toolbar-actions')?.textContent).toContain('密钥');
  expect(toolbar?.querySelector('.conversation-toolbar-actions')?.textContent).toContain('MCP');
  expect(toolbar?.querySelector('.demo-scenario')).toBeNull();
});

it('starts from the homepage handoff and requires both confirmations before generating the preview', async () => {
  await mount();
  expect(container.querySelector('.demo-stage-bar')).toBeNull();
  expect(container.querySelector('.conversation-stages')).not.toBeNull();
  expect(container.querySelectorAll('.conversation-stages [data-stage-status]')).toHaveLength(3);
  expect(container.querySelector('.conversation-stages [aria-current="step"]')?.textContent).toBe('需求输入');
  await tick(900);
  expect(container.querySelector('.conversation-stages [data-stage-status="waiting"]')?.textContent).toBe('需求澄清与确认');
  expect(container.querySelector('.analysis-summary')).not.toBeNull();
  expect(container.querySelector('.requirement-view')).not.toBeNull();
  expect(container.querySelector('iframe')).toBeNull();
  await confirmLatest();
  expect(container.textContent).toContain('等待确认');
  expect(container.querySelector('.file-code')).toBeNull();
  await confirmLatest();
  expect(container.querySelector('.conversation-stages [aria-current="step"]')?.textContent).toBe('生成与预览交付');
  await tick(850);
  await tick(800);
  expect(container.textContent).toContain('正在准备演示预览');
  await tick(850);
  const frame = container.querySelector<HTMLIFrameElement>('iframe[title="演示生成预览"]');
  expect(frame?.getAttribute('srcdoc')).toContain('创建活动报名页');
  expect(container.querySelector('.demo-stage-bar')).toBeNull();
  expect(container.querySelectorAll('.conversation-stages [data-stage-status="done"]')).toHaveLength(3);
  expect(container.textContent).not.toContain('暂时没有预览');
});

it('surfaces generation errors and retries while preserving approval and plan progress', async () => {
  await mount(); await tick(900);
  await act(async () => {
    const select = container.querySelector<HTMLSelectElement>('[aria-label="演示场景"]')!;
    select.value = 'generation_error'; select.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await confirmLatest(); await confirmLatest(); await tick(850); await tick(800);
  expect(container.querySelector('[role="alert"]')?.textContent).toContain('模拟生成验证失败');
  expect(container.querySelector('.demo-recovery')).not.toBeNull();
  expect(container.querySelector('.conversation-stages [data-stage-status="error"]')?.textContent).toBe('生成与预览交付');
  await click('.demo-recovery button');
  await tick(850); await tick(800); await tick(850);
  expect(container.querySelector('iframe[title="演示生成预览"]')).not.toBeNull();
});

it('cancels pending work on stop and does not resubmit the homepage input when creating a new task', async () => {
  await mount(); await click('[aria-label="停止任务"]'); await tick(5000);
  expect(container.querySelector('.approval-card')).toBeNull();
  expect(container.querySelector('.demo-recovery')?.textContent).toContain('继续执行');
  expect(container.querySelector('.conversation-stages [data-stage-status="stopped"]')).not.toBeNull();
  await click('.demo-recovery button'); await tick(900);
  expect(container.querySelector('.approval-card')).not.toBeNull();
  await click('[title="新建任务"]'); await tick(2000);
  expect(container.querySelector('.devcopilot-empty-content')).not.toBeNull();
  expect(container.querySelector('.conversation-stages')).toBeNull();
  expect(container.querySelector('.approval-card')).toBeNull();
  expect(container.querySelectorAll('.task-list-title')[1]?.textContent).toBe('创建活动报名页');
});

it('recovers a failed preview without repeating the approval or generation steps', async () => {
  await mount(); await tick(900);
  await act(async () => {
    const select = container.querySelector<HTMLSelectElement>('[aria-label="演示场景"]')!;
    select.value = 'preview_error'; select.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await confirmLatest(); await confirmLatest();
  await tick(850); await tick(800); await tick(850);
  expect(container.querySelector('.demo-preview-message.error')).not.toBeNull();
  expect(container.querySelector('iframe')).toBeNull();
  await click('.demo-preview-message button'); await tick(850);
  expect(container.querySelector('iframe')).not.toBeNull();
  expect(container.querySelectorAll('.approval-card')).toHaveLength(2);
});

it('replays the error project only after Send and waits for explicit repair approval', async () => {
  await act(async () => root.render(createElement(DemoWorkbench)));
  const project = Array.from(container.querySelectorAll<HTMLButtonElement>('.task-list-item')).find(item => item.textContent === '异常状态处理与修复');
  expect(project).toBeDefined();
  await act(async () => project!.click());
  expect(container.querySelector<HTMLTextAreaElement>('[aria-label="任务描述"]')?.value).toContain('能触发异常状态报错');
  await tick(2000);
  expect(container.querySelector('.approval-card')).toBeNull();
  await click('[aria-label="发送任务"]'); await tick(900);
  await confirmLatest(); await confirmLatest();
  await tick(850); await tick(800);
  const errorHtml = container.querySelector<HTMLIFrameElement>('iframe[title="演示生成预览"]')?.getAttribute('srcdoc');
  expect(errorHtml).toContain('amount.toFixed(2)');
  expect(container.textContent).toContain('发现异常，等待修复确认');
  expect(container.querySelector('.conversation-stages [data-stage-status="waiting"]')).not.toBeNull();
  await tick(10000);
  expect(container.textContent).not.toContain('异常修复演示已完成');
  expect(container.querySelector<HTMLIFrameElement>('iframe')?.getAttribute('srcdoc')).toBe(errorHtml);
  await confirmLatest(); await tick(850); await tick(850);
  const fixedHtml = container.querySelector<HTMLIFrameElement>('iframe')?.getAttribute('srcdoc');
  expect(fixedHtml).toContain('function normalizeOrder');
  expect(fixedHtml).not.toContain('/api/sandbox-preview/');
  expect(container.textContent).toContain('异常修复演示已完成');
  expect(container.querySelectorAll('.conversation-stages [data-stage-status="done"]')).toHaveLength(3);
});
