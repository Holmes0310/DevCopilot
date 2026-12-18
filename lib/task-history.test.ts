import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import type { UIMessage } from 'ai';
import { convertToModelMessages } from 'ai';
import { loadTaskHistory, saveTaskHistory, deleteTaskHistory, restoreMessages, taskTitle, type TaskSnapshot } from './task-history';
import { completedFiles, sameFiles } from './completed-files';

const message = (state: string, content = '<html>你好</html>'): UIMessage => ({ id: 'assistant', role: 'assistant', parts: [
  { type: 'dynamic-tool', toolName: 'write_file', toolCallId: 'write', state, input: { path: '/home/user/repo/index.html', content },
    ...(state === 'output-available' ? { output: { bytes: content.length } } : {}) },
] } as UIMessage);

const snapshot: TaskSnapshot = { id: 'history-1', title: '贪吃蛇', updatedAt: 1, messages: [message('output-available')],
  repo: '', draft: '继续美化', handoffPreviewUrl: null, vncUrl: null, wasRunning: false };

describe('persistent task history', () => {
  it('round-trips Unicode transcript, generated code and draft through IndexedDB, with no shared object references', async () => {
    await saveTaskHistory([snapshot], snapshot.id);
    const loaded = await loadTaskHistory();
    expect(loaded.activeId).toBe(snapshot.id);
    expect(loaded.tasks).toEqual([snapshot]);
    expect(loaded.tasks[0]).not.toBe(snapshot);
    expect(completedFiles(loaded.tasks[0].messages)[0].content).toContain('<html>你好</html>');
  });
  it('updates one task without overwriting other tasks and deletes its active selection', async () => {
    const second = { ...snapshot, id: 'history-2', updatedAt: 2 };
    await saveTaskHistory([second], second.id);
    await saveTaskHistory([{ ...snapshot, draft: '新草稿', updatedAt: 3 }], snapshot.id);
    expect((await loadTaskHistory()).tasks.map(task => task.id)).toEqual(['history-1', 'history-2']);
    await deleteTaskHistory(snapshot.id);
    const loaded = await loadTaskHistory();
    expect(loaded.tasks.map(task => task.id)).toEqual(['history-2']);
    expect(loaded.activeId).toBeNull();
    await deleteTaskHistory(second.id);
  });
  it('restores interrupted calls into valid model history without leaving running spinners or partial JSON', async () => {
    expect(restoreMessages([message('input-streaming')])[0].parts).toEqual([]);
    const interrupted = restoreMessages([message('input-available')]);
    expect(interrupted[0].parts[0]).toMatchObject({ state: 'output-error' });
    expect(await convertToModelMessages(interrupted)).toHaveLength(2);
    expect(restoreMessages(snapshot.messages)).toEqual(snapshot.messages);
  });
  it('uses the task description rather than a repository URL as title', () => {
    expect(taskTitle([{ id: 'u', role: 'user', parts: [{ type: 'text', text: 'https://github.com/user/repo\n做一个小游戏' }] }], '')).toBe('做一个小游戏');
  });
});

describe('file rendering during a long stream', () => {
  it('does not build a growing file diff for partial or failed writes', () => {
    const code = 'const x = 1;\n'.repeat(10000);
    for (const state of ['input-streaming', 'input-available', 'output-error']) {
      expect(completedFiles([message(state, code)])).toEqual([]);
    }
    const completed = completedFiles([message('output-available', code)]);
    expect(completed[0].content).toBe(code);
    expect(sameFiles(completed, structuredClone(completed))).toBe(true);
    expect(sameFiles(completed, completedFiles([message('output-available', 'changed')]))).toBe(false);
  });
  it('keeps the last successful version visible while the next write is streaming', () => {
    expect(completedFiles([message('output-available', 'old'), message('input-streaming', 'new')])[0].content).toBe('old');
  });
});

it('persists custom task names and pin state while keeping old snapshots compatible', async () => {
  const named = { ...snapshot, id: 'named-task', title: '自定义名称', customTitle: '自定义名称', pinned: true };
  await saveTaskHistory([named], named.id);
  expect((await loadTaskHistory()).tasks.find(task => task.id === named.id)).toMatchObject({ title: '自定义名称', customTitle: '自定义名称', pinned: true });
  await deleteTaskHistory(named.id);
});
