import type { UIMessage } from 'ai';

export interface MessageTiming {
  createdAt?: number;
  startedAt?: number;
  finishedAt?: number;
  durationMs?: number;
}

export function messageTiming(message: UIMessage): MessageTiming {
  const data = message.metadata;
  if (!data || typeof data !== 'object') return {};
  const timing: MessageTiming = {};
  for (const key of ['createdAt', 'startedAt', 'finishedAt', 'durationMs'] as const) {
    const value = (data as Record<string, unknown>)[key];
    if (typeof value === 'number' && Number.isFinite(value) && value >= 0
      && (key === 'durationMs' || Number.isFinite(new Date(value).getTime()))) timing[key] = value;
  }
  return timing;
}

export function finishMessageTiming(messages: UIMessage[], messageId: string, startedAt: number, finishedAt: number): UIMessage[] {
  return messages.map(message => message.id !== messageId ? message : {
    ...message,
    metadata: {
      ...(message.metadata && typeof message.metadata === 'object' ? message.metadata : {}),
      startedAt, finishedAt, durationMs: Math.max(0, finishedAt - startedAt),
    },
  });
}

export function formatDuration(milliseconds: number): string {
  const seconds = Math.max(0, Math.floor(milliseconds / 1000));
  const minutes = Math.floor(seconds / 60);
  return minutes ? `${minutes}m ${seconds % 60}s` : `${seconds}s`;
}
