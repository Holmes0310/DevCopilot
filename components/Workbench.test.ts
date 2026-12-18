// @vitest-environment jsdom

import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import TaskSidebar from './TaskSidebar';
import Workspace from './Workspace';
import { ProviderPicker } from './Header';
import type { PlanStep } from '@/lib/types';

let container: HTMLDivElement;
let root: Root;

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

function click(element: Element | null) {
  if (!element) throw new Error('Expected control to exist');
  element.dispatchEvent(new MouseEvent('click', { bubbles: true }));
}

it('opens Auto selection, switches to configured models and offers Auto again', async () => {
  const onChange = vi.fn(), onAuto = vi.fn();
  await act(async () => root.render(createElement(ProviderPicker, {
    provider: 'deepseek', model: 'deepseek-flash', automatic: true, onChange, onAuto,
    enabled: { deepseek: true, qianfan: false, qwen: false },
  })));
  expect(container.querySelector('.pill')?.textContent).toContain('Auto');
  await act(async () => click(container.querySelector('.pill')));
  const options = [...container.querySelectorAll<HTMLButtonElement>('[role="menuitemradio"]')];
  expect(options[0].getAttribute('aria-checked')).toBe('true');
  expect(options.find(option => option.textContent?.includes('ernie'))?.disabled).toBe(true);
  await act(async () => click(options.find(option => option.textContent?.includes('deepseek-v4-pro'))!));
  expect(onChange).toHaveBeenCalledWith('deepseek', 'deepseek-v4-pro');
  await act(async () => click(container.querySelector('.pill')));
  await act(async () => click(container.querySelector('[role="menuitemradio"]')));
  expect(onAuto).toHaveBeenCalledOnce();
});

describe('sidebar preserves task navigation', () => {
  const tasks = [
    { id: 'a', title: '创建页面', messageCount: 2, updatedAt: 1 },
    { id: 'b', title: '修复输入', messageCount: 4, updatedAt: 2 },
  ];
  function sidebar(running = false) {
    const callbacks = { onNew: vi.fn(), onSelect: vi.fn(), onDelete: vi.fn(), onRename: vi.fn(), onPin: vi.fn(), onClose: vi.fn(), onToggleCollapsed: vi.fn() };
    return { callbacks, element: createElement(TaskSidebar, { tasks, currentId: 'a', running, collapsed: false, ...callbacks }) };
  }

  it('uses original navigation icons and reports unavailable features without changing tasks', async () => {
    const { element, callbacks } = sidebar();
    await act(async () => root.render(element));
    for (const name of ['marketplace', 'my-craft']) {
      expect(container.querySelector(`svg.devcopilot-icon-${name}`)).not.toBeNull();
    }
    await act(async () => click(container.querySelector('[aria-label="插件社区"]')));
    expect(container.querySelector('[role="status"]')?.textContent).toBe('暂未开放');
    expect(callbacks.onSelect).not.toHaveBeenCalled();
    await act(async () => click(container.querySelector('[title="新建任务"]')));
    expect(callbacks.onNew).toHaveBeenCalledOnce();
    await act(async () => click(container.querySelectorAll('.task-list-item')[1]));
    expect(callbacks.onSelect).toHaveBeenCalledWith('b');
  });

  it('opens task search and retains the delete confirmation flow', async () => {
    const { element, callbacks } = sidebar();
    await act(async () => root.render(element));
    await act(async () => click(container.querySelector('button[aria-label="搜索任务"]')));
    const search = container.querySelector<HTMLInputElement>('input[type="search"]')!;
    expect(document.activeElement).toBe(search);
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(search, '修复');
      search.dispatchEvent(new Event('input', { bubbles: true }));
    });
    expect(container.querySelectorAll('.task-list-item')).toHaveLength(1);
    expect(container.querySelector('.task-list-title')?.textContent).toBe('修复输入');
    await act(async () => click(container.querySelector('[aria-label="任务操作：修复输入"]')));
    await act(async () => click(document.querySelector('.taskMenuItemDelete')));
    expect(callbacks.onDelete).not.toHaveBeenCalled();
    await act(async () => click(container.querySelector('.task-delete-confirm button')));
    expect(callbacks.onDelete).toHaveBeenCalledWith('b');
  });

  it('prevents switching and deleting tasks during execution', async () => {
    const { element } = sidebar(true);
    await act(async () => root.render(element));
    expect(container.querySelector<HTMLButtonElement>('[title="新建任务"]')?.disabled).toBe(true);
    expect(container.querySelectorAll<HTMLButtonElement>('.task-list-item')[1].disabled).toBe(true);
    expect([...container.querySelectorAll<HTMLButtonElement>('.task-delete')].every(button => button.disabled)).toBe(true);
  });
});

describe('workbench plan progress survives the layout change', () => {
  function workspace(plan: PlanStep[]) {
    return createElement(Workspace, { plan, touchedFiles: [], previewUrl: null, vncUrl: null,
      vncLoading: false, recordingUrl: null, onStartDesktop: vi.fn(), sandboxUp: false, running: false });
  }
  it('updates plan badges and the progress bar when new steps are added', async () => {
    const plan: PlanStep[] = [
      { title: '检查结构', status: 'done' },
      { title: '实现页面', status: 'in_progress' },
      { title: '验证结果', status: 'pending' },
    ];
    await act(async () => root.render(workspace(plan)));
    expect(container.querySelector('.tab .count')?.textContent).toBe('1/3');
    expect(container.querySelector('[role="progressbar"]')?.getAttribute('aria-valuenow')).toBe('1');
    expect(container.querySelectorAll('.todo')).toHaveLength(3);
    await act(async () => root.render(workspace([...plan, { title: '补充验证', status: 'pending' }])));
    expect(container.querySelector('.tab .count')?.textContent).toBe('1/4');
    expect(container.querySelector('[role="progressbar"]')?.getAttribute('aria-valuemax')).toBe('4');
    expect(container.querySelector<HTMLElement>('.plan-bar i')?.style.width).toBe('25%');
    expect(container.querySelectorAll('.todo')).toHaveLength(4);
    await act(async () => click(container.querySelectorAll('.tab')[1]));
    expect(container.querySelectorAll('.tab')[1].classList.contains('active')).toBe(true);
    await act(async () => click(container.querySelectorAll('.tab')[0]));
    expect(container.querySelectorAll('.todo')).toHaveLength(4);
  });
});

it('offers original task pin and rename controls with keyboard-accessible popovers', async () => {
  const onRename = vi.fn();
  const onPin = vi.fn();
  const tasks = [{ id: 'a', title: '旧任务', messageCount: 2, updatedAt: 1 }, { id: 'b', title: '置顶项', messageCount: 2, updatedAt: 2, pinned: true }];
  await act(async () => root.render(createElement(TaskSidebar, { tasks, currentId: 'a', running: false, collapsed: false,
    onNew: vi.fn(), onSelect: vi.fn(), onDelete: vi.fn(), onClose: vi.fn(), onToggleCollapsed: vi.fn(), onRename, onPin })));
  expect(container.querySelector('.task-list-title')?.textContent).toBe('置顶项');
  await act(async () => click(container.querySelector('[aria-label="任务操作：旧任务"]')));
  await act(async () => click(document.querySelector('.taskMenuItem')));
  expect(onPin).toHaveBeenCalledWith('a', true);
  await act(async () => click(container.querySelector('[aria-label="任务操作：旧任务"]')));
  await act(async () => click([...document.querySelectorAll('.taskMenuItem')].find(x => x.textContent === '重命名')!));
  const input = document.querySelector<HTMLTextAreaElement>('#task-rename-input')!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(input, '新的任务名称');
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await act(async () => document.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
  expect(onRename).toHaveBeenCalledWith('a', '新的任务名称');
  expect(document.querySelector('[role="dialog"]')).toBeNull();
});
