import type { ApiKeys, ProviderName } from './types';

export const PROVIDER_IDS: ProviderName[] = ['deepseek', 'qianfan', 'qwen'];
export const DEFAULT_MODELS: Record<ProviderName, string> = {
  deepseek: 'deepseek-flash', qianfan: 'deepseek-r1-distill-qwen-32b', qwen: 'qwen-plus',
};

export function supportedKeys(value: unknown): ApiKeys {
  if (!value || typeof value !== 'object') return {};
  const record = value as Record<string, unknown>;
  const keys: ApiKeys = {};
  for (const id of ['e2b', ...PROVIDER_IDS] as const) {
    if (typeof record[id] === 'string' && record[id].trim()) keys[id] = record[id].trim();
  }
  return keys;
}
