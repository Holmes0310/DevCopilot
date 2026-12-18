import { NextResponse } from 'next/server';
import { availableProviders, defaultModel } from '@/lib/router';
import type { ProviderName } from '@/lib/types';
import { dockerStatus, isDockerMode } from '@/lib/docker-sandbox';

// Tells the client whether THIS deployment can run on its own server-side credentials.
// A public, key-less deployment returns serverReady:false, so the UI can nudge visitors to
// enter their own keys (BYOK). Also reports which providers have a server-side key, so the
// model picker can disable the rest instead of letting a visitor pick a model that silently
// falls back on the server. No secrets are exposed — only booleans.
export async function GET() {
  const e2b = Boolean(process.env.E2B_API_KEY);
  const providers = availableProviders(); // env-configured providers only (no BYOK keys here)
  const configured: Record<ProviderName, boolean> = {
    deepseek: providers.includes('deepseek'),
    qianfan: providers.includes('qianfan'),
    qwen: providers.includes('qwen'),
  };
  const runtime = isDockerMode()
    ? { backend: 'docker', ...await dockerStatus(), desktop: false }
    : { backend: 'e2b', ready: e2b, desktop: true, message: e2b ? '云沙箱就绪。' : '请填写 E2B 沙箱密钥。' };
  const defaultProvider = configured.deepseek ? 'deepseek' : providers[0];
  return NextResponse.json({
    serverReady: runtime.ready && providers.length > 0, providers: configured, runtime,
    defaultProvider,
    defaultModel: defaultProvider ? defaultModel(defaultProvider) : undefined,
  });
}
