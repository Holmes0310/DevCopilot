import { afterEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { GET } from './[id]/[port]/[[...path]]/route';
import { previewTarget } from '@/lib/docker-sandbox';
vi.mock('@/lib/docker-sandbox', async importOriginal => ({
  ...await importOriginal<typeof import('@/lib/docker-sandbox')>(), previewTarget: vi.fn(),
}));
afterEach(() => { vi.unstubAllGlobals(); vi.clearAllMocks(); });
const context = { params: Promise.resolve({ id: 'a'.repeat(32), port: '3000', path: [] }) };

describe('Docker preview proxy', () => {
  it('does not forward application authentication to the generated app', async () => {
    vi.mocked(previewTarget).mockResolvedValue('http://127.0.0.1:49123');
    const fetcher = vi.fn().mockResolvedValue(new Response('<head></head><script src="/app.js"></script>', {
      headers: { 'content-type': 'text/html', 'set-cookie': 'should-not-escape=true' },
    }));
    vi.stubGlobal('fetch', fetcher);
    const req = new NextRequest('http://localhost/api/sandbox-preview/' + 'a'.repeat(32) + '/3000/', {
      headers: { cookie: 'host-secret=value', authorization: 'Bearer host-key' },
    });
    const response = await GET(req, context);
    const outgoing = fetcher.mock.calls[0][1].headers as Headers;
    expect(outgoing.has('cookie')).toBe(false);
    expect(outgoing.has('authorization')).toBe(false);
    expect(response.headers.has('set-cookie')).toBe(false);
    expect(response.headers.get('content-security-policy')).toBe('sandbox allow-scripts allow-forms allow-popups');
    expect(await response.text()).toContain('/api/sandbox-preview/' + 'a'.repeat(32) + '/3000/app.js');
  });
  it('reports an ended session without fetching an arbitrary network address', async () => {
    vi.mocked(previewTarget).mockRejectedValue(new Error('session ended'));
    const fetcher = vi.fn();
    vi.stubGlobal('fetch', fetcher);
    const response = await GET(new NextRequest('http://localhost/'), context);
    expect(response.status).toBe(502);
    expect(fetcher).not.toHaveBeenCalled();
  });
});
