// @vitest-environment jsdom

import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it, vi } from 'vitest';
import HomeLanding from './HomeLanding';

vi.mock('./HomeMeshGradient', () => ({ default: () => null }));
vi.mock('./HomeAntimetalField', () => ({ default: () => null }));
vi.mock('./DeepSeekGrid', () => ({ default: () => null }));

it('uses the original add icon, blocks submission during reading and passes the attachment to the workbench', async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  const host = document.createElement('div');
  document.body.appendChild(host);
  const root = createRoot(host);
  const onEnter = vi.fn();
  try {
    await act(async () => root.render(createElement(HomeLanding, { ready: true, onEnter, onContinue: vi.fn() })));
    const add = host.querySelector<HTMLButtonElement>('button[aria-label="添加文件及更多"]')!;
    const input = host.querySelector<HTMLInputElement>('[aria-label="上传文件或图片"]')!;
    const open = vi.spyOn(input, 'click').mockImplementation(() => {});
    await act(async () => add.click());
    expect(open).toHaveBeenCalledOnce();
    await act(async () => [...host.querySelectorAll('button')].find(button => button.textContent === '应用开发')!.click());
    let finishRead: (text: string) => void = () => {};
    const file = new File(['PRD'], '需求.md', { type: 'text/markdown' });
    Object.defineProperty(file, 'text', { value: () => new Promise<string>(resolve => { finishRead = resolve; }) });
    Object.defineProperty(input, 'files', { configurable: true, value: [file] });
    await act(async () => { input.dispatchEvent(new Event('change', { bubbles: true })); await new Promise(resolve => setTimeout(resolve, 50)); });
    const send = host.querySelector<HTMLButtonElement>('[data-home-send]')!;
    expect(send.disabled).toBe(true);
    await act(async () => finishRead('报名表需校验姓名和邮箱'));
    expect(host.textContent).toContain('需求.md');
    expect(send.disabled).toBe(false);
    await act(async () => send.click());
    expect(onEnter).toHaveBeenCalledOnce();
    expect(onEnter.mock.calls[0][2][0]).toMatchObject({ name: '需求.md', content: '报名表需校验姓名和邮箱' });
  } finally {
    await act(async () => root.unmount());
    host.remove();
  }
});
