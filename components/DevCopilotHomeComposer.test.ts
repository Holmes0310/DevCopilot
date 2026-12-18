// @vitest-environment jsdom

import { act, createElement, createRef, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import DevCopilotHomeComposer, { type DevCopilotHomeComposerHandle } from './DevCopilotHomeComposer';

// JSDOM does not implement these editing/layout getters. The browser owns text
// editing; tests simulate its DOM edits and verify React preserves their nodes.
const originalInnerText = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'innerText');
const originalEditable = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'isContentEditable');

let container: HTMLDivElement;
let root: Root;
let submissions: string[];
const editorRef = createRef<DevCopilotHomeComposerHandle>();

function Harness({ tick = 0 }: { tick?: number }) {
  const [text, setText] = useState('');
  return createElement('div', { 'data-tick': tick },
    createElement(DevCopilotHomeComposer, { ref: editorRef, text, ready: true, onChange: setText, onSubmit: () => submissions.push(text) }),
    createElement('button', { 'data-example': true, onClick: () => { setText('活动报名页'); editorRef.current?.focus(); } }, '示例'),
  );
}

function editor() { return container.querySelector<HTMLElement>('[contenteditable="true"]')!; }
function send() { return container.querySelector<HTMLButtonElement>('[data-home-send]')!; }

function browserInput(field: HTMLElement, text: string) {
  const paragraph = field.querySelector('p')!;
  paragraph.textContent = text;
  field.focus();
  const range = document.createRange();
  range.setStart(paragraph.firstChild ?? paragraph, text.length);
  range.collapse(true);
  const selection = window.getSelection()!;
  selection.removeAllRanges();
  selection.addRange(range);
  field.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: text.at(-1) }));
}

beforeAll(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  Object.defineProperty(HTMLElement.prototype, 'innerText', { configurable: true, get() { return this.textContent ?? ''; } });
  Object.defineProperty(HTMLElement.prototype, 'isContentEditable', { configurable: true, get() { return this.closest('[contenteditable]')?.getAttribute('contenteditable') === 'true'; } });
});

afterAll(() => {
  for (const [key, descriptor] of [['innerText', originalInnerText], ['isContentEditable', originalEditable]] as const) {
    if (descriptor) Object.defineProperty(HTMLElement.prototype, key, descriptor);
    else Reflect.deleteProperty(HTMLElement.prototype, key);
  }
});

beforeEach(async () => {
  submissions = [];
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => root.render(createElement(Harness)));
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

describe('homepage composer editing', () => {
  it('removes plugin artwork while preserving the original Auto Mode and send controls', () => {
    expect(container.querySelector('.messageInputPluginToolbar')).toBeNull();
    expect(container.querySelector('img[src^="/devcopilot-home/"]')).toBeNull();
    expect(container.textContent).toContain('Auto Mode');
    expect(send()).not.toBeNull();
  });
  it('preserves the editor, focus and caret across consecutive input updates', async () => {
    const field = editor();
    await act(async () => browserInput(field, 'h'));
    expect(editor()).toBe(field);
    expect(document.activeElement).toBe(field);
    await act(async () => browserInput(field, 'hello'));
    expect(editor()).toBe(field);
    expect(field.innerText).toBe('hello');
    expect(window.getSelection()?.anchorNode).toBe(field.querySelector('p')?.firstChild);
    expect(window.getSelection()?.anchorOffset).toBe(5);
    expect(send().disabled).toBe(false);
  });

  it('preserves the active editor when the parent rerenders for an unrelated reason', async () => {
    const field = editor();
    await act(async () => browserInput(field, '继续输入'));
    await act(async () => root.render(createElement(Harness, { tick: 1 })));
    expect(editor()).toBe(field);
    expect(document.activeElement).toBe(field);
    expect(field.innerText).toBe('继续输入');
  });

  it('does not submit when Enter confirms an active IME composition', async () => {
    const field = editor();
    await act(async () => browserInput(field, '中'));
    await act(async () => {
      field.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
      // Some IMEs report false here while the composition lifecycle is active.
      field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, isComposing: false }));
    });
    expect(submissions).toEqual([]);
    await act(async () => {
      browserInput(field, '中文');
      field.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true }));
    });
    expect(editor()).toBe(field);
    expect(field.innerText).toBe('中文');
  });

  it('keeps Shift+Enter as a newline action and sends once on normal Enter', async () => {
    const field = editor();
    await act(async () => browserInput(field, '报名页'));
    const newline = new KeyboardEvent('keydown', { key: 'Enter', shiftKey: true, bubbles: true, cancelable: true });
    await act(async () => field.dispatchEvent(newline));
    expect(newline.defaultPrevented).toBe(false);
    expect(submissions).toEqual([]);
    await act(async () => field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })));
    expect(submissions).toEqual(['报名页']);
  });

  it('prefills an example without replacing the editor and sends its text', async () => {
    const field = editor();
    await act(async () => container.querySelector<HTMLButtonElement>('[data-example]')!.click());
    expect(editor()).toBe(field);
    expect(field.innerText).toBe('活动报名页');
    await act(async () => send().click());
    expect(submissions).toEqual(['活动报名页']);
  });

  it('pastes markup as plain text and preserves the editor selection', async () => {
    const field = editor();
    await act(async () => browserInput(field, 'hello'));
    const paste = new Event('paste', { bubbles: true, cancelable: true });
    Object.defineProperty(paste, 'clipboardData', { value: { getData: () => '<b>你好</b>' } });
    await act(async () => field.dispatchEvent(paste));
    expect(editor()).toBe(field);
    expect(field.innerText).toBe('hello<b>你好</b>');
    expect(field.querySelector('b')).toBeNull();
    expect(document.activeElement).toBe(field);
  });
});
