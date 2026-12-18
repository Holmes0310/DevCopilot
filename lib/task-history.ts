import type { UIMessage } from 'ai';

export interface TaskSnapshot {
  id: string;
  messages: UIMessage[];
  repo: string;
  draft: string;
  handoffPreviewUrl: string | null;
  vncUrl: string | null;
  title: string;
  updatedAt: number;
  wasRunning: boolean;
  customTitle?: string;
  pinned?: boolean;
}

export const HISTORY_DB = 'devcopilot-task-history';
let connection: Promise<IDBDatabase> | undefined;

function openHistory(): Promise<IDBDatabase> {
  if (connection) return connection;
  connection = new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(HISTORY_DB, 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore('tasks', { keyPath: 'id' });
      request.result.createObjectStore('settings');
    };
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error('历史记录数据库被其他页面占用，请关闭旧页面后重试。'));
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => { db.close(); connection = undefined; };
      resolve(db);
    };
  }).catch(error => { connection = undefined; throw error; });
  return connection;
}

function completed(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onabort = () => reject(transaction.error ?? new Error('历史记录保存失败'));
    transaction.onerror = () => reject(transaction.error);
  });
}

function isSnapshot(value: unknown): value is TaskSnapshot {
  if (!value || typeof value !== 'object') return false;
  const task = value as TaskSnapshot;
  return typeof task.id === 'string' && typeof task.title === 'string'
    && typeof task.repo === 'string' && typeof task.draft === 'string'
    && Number.isFinite(task.updatedAt) && Array.isArray(task.messages)
    && task.messages.every(message => message && typeof message.id === 'string'
      && ['user', 'assistant', 'system'].includes(message.role) && Array.isArray(message.parts)
      && message.parts.every(part => part && typeof part.type === 'string'));
}

// A closed tab cannot resume its HTTP stream. Keep the transcript, but do not
// present unfinished calls as still running or send partial JSON back to a model.
export function restoreMessages(messages: UIMessage[]): UIMessage[] {
  return messages.map(message => ({ ...message, parts: message.parts.flatMap(part => {
    if (part.type === 'dynamic-tool' || part.type.startsWith('tool-')) {
      const tool = part as unknown as Record<string, unknown>;
      if (tool.state === 'input-streaming') return [];
      if (tool.state === 'input-available') {
        return [{ ...part, state: 'output-error', errorText: '上次任务已中断，请重新确认运行环境后继续。' } as typeof part];
      }
    }
    if (part.type === 'text' || part.type === 'reasoning') return [{ ...part, state: 'done' }];
    return [part];
  }) }));
}

export function taskTitle(messages: UIMessage[], repo: string): string {
  const firstUser = messages.find(message => message.role === 'user');
  const text = firstUser?.parts.filter(part => part.type === 'text').map(part => part.text).join('') ?? '';
  return text.replace(/^(https?:\/\/\S+|[\w.-]+\/[\w.-]+)\s*\n?/, '').trim().split('\n')[0]?.slice(0, 60)
    || repo.split('/').filter(Boolean).at(-1) || '新任务';
}

export async function loadTaskHistory(): Promise<{ tasks: TaskSnapshot[]; activeId: string | null }> {
  const db = await openHistory();
  const transaction = db.transaction(['tasks', 'settings'], 'readonly');
  const done = completed(transaction);
  const tasks = transaction.objectStore('tasks').getAll();
  const active = transaction.objectStore('settings').get('activeId');
  await done;
  return {
    tasks: (tasks.result as unknown[]).filter(isSnapshot).sort((a, b) => b.updatedAt - a.updatedAt),
    activeId: typeof active.result === 'string' ? active.result : null,
  };
}

// One asynchronous structured-clone write per dirty task, never a JSON.stringify
// of the entire archive on every streamed token. No API keys/config are included.
export async function saveTaskHistory(tasks: TaskSnapshot[], activeId: string): Promise<void> {
  const db = await openHistory();
  const transaction = db.transaction(['tasks', 'settings'], 'readwrite');
  const done = completed(transaction);
  for (const task of tasks) transaction.objectStore('tasks').put(task);
  transaction.objectStore('settings').put(activeId, 'activeId');
  await done;
}

export async function deleteTaskHistory(id: string): Promise<void> {
  const db = await openHistory();
  const transaction = db.transaction(['tasks', 'settings'], 'readwrite');
  const done = completed(transaction);
  transaction.objectStore('tasks').delete(id);
  const active = transaction.objectStore('settings').get('activeId');
  active.onsuccess = () => {
    if (active.result === id) transaction.objectStore('settings').delete('activeId');
  };
  await done;
}
