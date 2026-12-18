import { createOpenAI } from '@ai-sdk/openai';
import type { LanguageModel } from 'ai';
import type { ProviderName, ApiKeys } from './types';
import { PROVIDER_IDS, DEFAULT_MODELS } from './providers';

const ENV_PREFIX: Record<ProviderName, string> = { deepseek: 'DEEPSEEK', qianfan: 'QIANFAN', qwen: 'QWEN' };
const BASE_URL: Record<ProviderName, string> = {
  deepseek: 'https://api.deepseek.com',
  qianfan: 'https://qianfan.baidubce.com/v2',
  qwen: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
};

function keyFor(provider: ProviderName, keys?: ApiKeys): string | undefined {
  return keys?.[provider] || process.env[`${ENV_PREFIX[provider]}_API_KEY`]
    || (provider === 'qwen' ? process.env.DASHSCOPE_API_KEY : undefined);
}

export function defaultModel(provider: ProviderName): string {
  return process.env[`${ENV_PREFIX[provider]}_MODEL`] || DEFAULT_MODELS[provider];
}

function modelFor(provider: ProviderName, modelId: string | undefined, keys?: ApiKeys): LanguageModel {
  return createOpenAI({ apiKey: keyFor(provider, keys), name: provider,
    baseURL: process.env[`${ENV_PREFIX[provider]}_API_BASE`] || BASE_URL[provider],
  }).chat(modelId || defaultModel(provider));
}

export function availableProviders(keys?: ApiKeys): ProviderName[] {
  return PROVIDER_IDS.filter(provider => Boolean(keyFor(provider, keys)));
}

function routerOrder(keys?: ApiKeys): ProviderName[] {
  const available = availableProviders(keys);
  const preferred = (process.env.ROUTER_ORDER || PROVIDER_IDS.join(',')).split(',').map(value => value.trim());
  return [...new Set([...preferred.filter((id): id is ProviderName => available.includes(id as ProviderName)), ...available])];
}

export function resolveModel(provider?: ProviderName, modelId?: string, keys?: ApiKeys): LanguageModel {
  if (provider) {
    if (!PROVIDER_IDS.includes(provider) || !keyFor(provider, keys)) throw new Error(`所选模型平台 ${provider} 尚未配置密钥，请在右上角添加密钥或切换平台。`);
    return modelFor(provider, modelId, keys);
  }
  const first = routerOrder(keys)[0];
  if (!first) throw new Error('尚未配置大模型密钥，请添加 DeepSeek、百度千帆或通义千问密钥。');
  return modelFor(first, undefined, keys);
}

export function resolveFastModel(provider?: ProviderName, keys?: ApiKeys): LanguageModel {
  const selected = provider && availableProviders(keys).includes(provider) ? provider : routerOrder(keys)[0];
  if (!selected) throw new Error('尚未配置用于智能修改的模型密钥。');
  return modelFor(selected, defaultModel(selected), keys);
}
