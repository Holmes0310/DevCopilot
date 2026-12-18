import { afterEach, describe, expect, it, vi } from 'vitest';
import { supportedKeys } from './providers';
import { availableProviders, resolveModel, resolveFastModel } from './router';

afterEach(() => vi.unstubAllEnvs());
describe('supported model platforms', () => {
  it('migrates keys without retaining removed providers', () => {
    expect(supportedKeys({ deepseek: ' ds ', qianfan: 'qf', qwen: 'qw', openai: 'old', cerebras: 'old' }))
      .toEqual({ deepseek: 'ds', qianfan: 'qf', qwen: 'qw' });
  });
  it('exposes only the three supported platforms', () => {
    expect(availableProviders({ deepseek: 'ds', qianfan: 'qf', qwen: 'qw' })).toEqual(['deepseek', 'qianfan', 'qwen']);
  });
  it('resolves Qwen chat and fast apply with the selected credentials', () => {
    const model = resolveModel('qwen', undefined, { qwen: 'test' });
    if (typeof model === 'string') throw new Error('Expected a configured chat model');
    expect(model.modelId).toBe('qwen-plus');
    expect(model.provider).toBe('qwen.chat');
    const fast = resolveFastModel('qwen', { qwen: 'test' });
    if (typeof fast === 'string') throw new Error('Expected a configured chat model');
    expect(fast.provider).toBe('qwen.chat');
  });
  it('supports the DashScope environment key alias', () => {
    vi.stubEnv('DASHSCOPE_API_KEY', 'test');
    expect(availableProviders()).toContain('qwen');
  });
});
