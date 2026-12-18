import { describe, expect, it } from 'vitest';
import type { UIMessage } from 'ai';
import { finishMessageTiming, formatDuration, messageTiming } from './message-timing';
import { restoreMessages } from './task-history';

describe('message timestamps and run duration', () => {
  it('records the finished answer without changing other messages, parts or metadata', () => {
    const user: UIMessage = { id: 'u', role: 'user', parts: [{ type: 'text', text: '开发页面' }], metadata: { createdAt: 1000 } };
    const assistant: UIMessage = { id: 'a', role: 'assistant', parts: [{ type: 'text', text: '完成' }], metadata: { source: 'test' } };
    const completed = finishMessageTiming([user, assistant], 'a', 1000, 681000);
    expect(completed[0]).toBe(user);
    expect(completed[1].parts).toBe(assistant.parts);
    expect(completed[1].metadata).toEqual({ source: 'test', startedAt: 1000, finishedAt: 681000, durationMs: 680000 });
    expect(messageTiming(restoreMessages(completed)[1]).durationMs).toBe(680000);
    expect(formatDuration(680000)).toBe('11m 20s');
  });
  it('leaves old history unmeasured and rejects invalid or out-of-range timestamps', () => {
    const message: UIMessage = { id: 'a', role: 'assistant', parts: [] };
    expect(messageTiming(message)).toEqual({});
    expect(messageTiming({ ...message, metadata: { createdAt: 1e30, startedAt: NaN, finishedAt: -1, durationMs: '11m' } })).toEqual({});
    expect(formatDuration(-1000)).toBe('0s');
    expect(formatDuration(59999)).toBe('59s');
    expect(formatDuration(60000)).toBe('1m 0s');
  });
});
