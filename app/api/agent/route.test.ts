import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { NextRequest } from 'next/server';
vi.mock('@/lib/sandbox', () => ({ getOrCreateSandbox: vi.fn(), killSandbox: vi.fn() }));
vi.mock('@/lib/preview', () => ({ killPreviewSandbox: vi.fn() }));
vi.mock('@/lib/router', () => ({ resolveModel: vi.fn() }));
vi.mock('@/lib/tools', () => ({ makeTools: vi.fn() }));
vi.mock('@/lib/mcp', () => ({ isSafeSSEUrl: () => true, SAFE_AUTH: /.*/, loadMCPTools: vi.fn() }));
import { getOrCreateSandbox, killSandbox } from '@/lib/sandbox';
import { resolveModel } from '@/lib/router';
import { POST } from './route';

beforeEach(() => { vi.resetAllMocks(); vi.mocked(killSandbox).mockResolvedValue(undefined); });
const request = () => new Request('http://localhost/api/agent', { method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ sessionId: 'test', provider: 'deepseek', messages: [{ id: 'm', role: 'user', parts: [{ type: 'text', text: '你好' }] }] }),
}) as NextRequest;

describe('agent startup errors', () => {
  it('reports missing model configuration before creating a container', async () => {
    vi.mocked(resolveModel).mockImplementation(() => { throw new Error('请配置 DeepSeek 密钥。'); });
    const response = await POST(request());
    expect(response.status).toBe(503);
    expect((await response.json()).error).toContain('密钥');
    expect(getOrCreateSandbox).not.toHaveBeenCalled();
  });
  it('returns readable text instead of an empty 500 when the runtime cannot start', async () => {
    vi.mocked(getOrCreateSandbox).mockRejectedValue(new Error('请先启动 Docker Desktop。'));
    const response = await POST(request());
    expect(response.status).toBe(503);
    expect((await response.json()).error).toContain('Docker');
  });
});
