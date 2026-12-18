import { describe, expect, it } from 'vitest';
import { CONFIRM_GENERATION, demoReducer, emptyDemo } from './demo-flow';

const now = (step: number) => 1_000 + step;

describe('demo flow', () => {
  it('walks through analysis, human confirmation, generation and preview', () => {
    let state = demoReducer(emptyDemo('test'), { type: 'start', input: { text: '创建报名页', attachments: [] }, now: now(0) });
    expect(state.phase).toBe('analyzing');
    state = demoReducer(state, { type: 'advance', now: now(1) });
    expect(state.phase).toBe('clarifying');
    state = demoReducer(state, { type: 'reply', text: '先完成可交互的前端页面，使用示例数据', now: now(2) });
    expect(state.phase).toBe('reviewing');
    state = demoReducer(state, { type: 'reply', text: CONFIRM_GENERATION, now: now(3) });
    expect(state.phase).toBe('generating');
    state = demoReducer(state, { type: 'advance', now: now(4) });
    expect(state.phase).toBe('validating');
    state = demoReducer(state, { type: 'advance', now: now(5) });
    expect(state.phase).toBe('previewing');
    state = demoReducer(state, { type: 'advance', now: now(6) });
    expect(state.phase).toBe('complete');
    expect(state.files).toHaveLength(2);
    expect(state.html).toContain('提交体验');
  });

  it('preserves work when stopping and retries deterministic failures', () => {
    let state = demoReducer(emptyDemo('test'), { type: 'start', input: { text: '创建页', attachments: [] }, now: now(0) });
    state = demoReducer(state, { type: 'advance', now: now(1) });
    state = demoReducer(state, { type: 'reply', text: '先完成可交互的前端页面，使用示例数据', now: now(2) });
    state = demoReducer(state, { type: 'reply', text: CONFIRM_GENERATION, now: now(3) });
    state = demoReducer(state, { type: 'advance', now: now(4) });
    state = demoReducer(state, { type: 'stop', now: now(5) });
    expect(state.phase).toBe('stopped');
    expect(state.resumePhase).toBe('validating');
    state = demoReducer(state, { type: 'retry', now: now(6) });
    expect(state.phase).toBe('validating');
    state = demoReducer({ ...state, scenario: 'generation_error' }, { type: 'advance', now: now(7) });
    expect(state.phase).toBe('generation_error');
    state = demoReducer(state, { type: 'retry', now: now(8) });
    expect(state.phase).toBe('generating');
  });
});
