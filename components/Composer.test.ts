// @vitest-environment jsdom

import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Composer from './Composer';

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

async function render(task = '开发报名页', running = false) {
  const onRun = vi.fn(), onStop = vi.fn(), setTask = vi.fn();
  await act(async () => root.render(createElement(Composer, {
    task, running, onRun, onStop, repo: '', setRepo: vi.fn(), setTask, modelPicker: null,
  })));
  return { onRun, onStop, setTask, field: container.querySelector('textarea')! };
}
function enter(field: HTMLTextAreaElement, options: KeyboardEventInit = {}) {
  const event = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true, ...options });
  field.dispatchEvent(event);
  return event;
}

describe('workbench composer keyboard behavior', () => {
  it('sends with Enter and keeps Shift+Enter for a newline', async () => {
    const { field, onRun } = await render();
    let newline!: KeyboardEvent, send!: KeyboardEvent;
    await act(async () => { newline = enter(field, { shiftKey: true }); });
    expect(newline.defaultPrevented).toBe(false);
    expect(onRun).not.toHaveBeenCalled();
    await act(async () => { send = enter(field); });
    expect(send.defaultPrevented).toBe(true);
    expect(onRun).toHaveBeenCalledOnce();
  });
  it('does not send Enter used to confirm a Chinese IME candidate', async () => {
    const { field, onRun } = await render();
    await act(async () => {
      field.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
      enter(field);
      field.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true }));
      enter(field, { keyCode: 229 });
      enter(field, { isComposing: true });
    });
    expect(onRun).not.toHaveBeenCalled();
    await act(async () => { enter(field); });
    expect(onRun).toHaveBeenCalledOnce();
  });
  it('does not send empty text or start another run while executing, and keeps Stop available', async () => {
    const empty = await render('   ');
    await act(async () => { enter(empty.field); });
    expect(empty.onRun).not.toHaveBeenCalled();
    const running = await render('开发报名页', true);
    await act(async () => { enter(running.field); });
    expect(running.onRun).not.toHaveBeenCalled();
    await act(async () => container.querySelector<HTMLButtonElement>('[aria-label="停止任务"]')!.click());
    expect(running.onStop).toHaveBeenCalledOnce();
  });
  it('removes the three plugin icons without removing the context and voice controls', async () => {
    await render();
    expect(container.querySelector('.devcopilot-composer-plugins')).toBeNull();
    expect(container.querySelector('img[src^="/devcopilot-home/"]')).toBeNull();
    expect(container.querySelector('[aria-label="添加上下文，暂未开放"]')).not.toBeNull();
    expect(container.querySelector<HTMLButtonElement>('[aria-label="语音输入"]')?.disabled).toBe(false);
  });
  it('fills dictated text, stops recording before sending and ignores late recognition results', async () => {
    const recognition = {
      start: vi.fn(), stop: vi.fn(), abort: vi.fn(),
      onresult: null as null | ((event: { results: { 0: { transcript: string } }[] }) => void),
    };
    Object.defineProperty(window, 'SpeechRecognition', { configurable: true, value: function () { return recognition; } });
    try {
      const props = await render('原有文字');
      await act(async () => container.querySelector<HTMLButtonElement>('[aria-label="语音输入"]')!.click());
      expect(recognition.start).toHaveBeenCalledOnce();
      await act(async () => recognition.onresult?.({ results: [{ 0: { transcript: '新增需求' } }] }));
      expect(props.setTask).toHaveBeenCalledWith('原有文字 新增需求');
      await act(async () => container.querySelector<HTMLButtonElement>('[aria-label="发送任务"]')!.click());
      expect(recognition.abort).toHaveBeenCalledOnce();
      props.setTask.mockClear();
      await act(async () => recognition.onresult?.({ results: [{ 0: { transcript: '过期文字' } }] }));
      expect(props.setTask).not.toHaveBeenCalled();
    } finally { Reflect.deleteProperty(window, 'SpeechRecognition'); }
  });
});
