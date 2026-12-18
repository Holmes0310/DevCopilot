import { NextRequest } from 'next/server';
import { previewTarget, rewritePreview } from '@/lib/docker-sandbox';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type Context = { params: Promise<{ id: string; port: string; path?: string[] }> };

async function proxy(req: NextRequest, context: Context) {
  const { id, port, path = [] } = await context.params;
  try {
    const target = await previewTarget(id, Number(port));
    const url = new URL('/' + path.map(encodeURIComponent).join('/'), target);
    url.search = req.nextUrl.search;
    // Forward only content negotiation; never forward host cookies or authentication.
    const headers = new Headers();
    for (const key of ['content-type', 'accept']) {
      const value = req.headers.get(key);
      if (value) headers.set(key, value);
    }
    const response = await fetch(url, {
      method: req.method, headers,
      body: ['GET', 'HEAD'].includes(req.method) ? undefined : await req.arrayBuffer(),
      redirect: 'manual', signal: AbortSignal.timeout(15_000),
    });
    const type = response.headers.get('content-type') || 'application/octet-stream';
    const prefix = `/api/sandbox-preview/${id}/${port}/`;
    const resultHeaders = new Headers({
      'content-type': type, 'cache-control': 'no-store', 'access-control-allow-origin': '*',
      'x-content-type-options': 'nosniff',
    });
    if (type.includes('html')) resultHeaders.set('content-security-policy', 'sandbox allow-scripts allow-forms allow-popups');
    const location = response.headers.get('location');
    if (location) {
      const destination = new URL(location, url);
      if (destination.origin === new URL(target).origin) resultHeaders.set('location', prefix + destination.pathname.slice(1) + destination.search);
      else return new Response('预览不支持跳转到外部地址。', { status: 502 });
    }
    const noBody = req.method === 'HEAD' || [204, 304].includes(response.status);
    const body = noBody ? null : /html|javascript|text\/css/.test(type)
      ? rewritePreview(await response.text(), prefix, type) : await response.arrayBuffer();
    return new Response(body, { status: response.status, headers: resultHeaders });
  } catch {
    return new Response('预览暂不可用，请确认应用已监听 0.0.0.0，或重新运行任务。', {
      status: 502, headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' },
    });
  }
}
export { proxy as GET, proxy as POST, proxy as PUT, proxy as PATCH, proxy as DELETE, proxy as HEAD };
export function OPTIONS() {
  return new Response(null, { status: 204, headers: {
    'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET, POST, PUT, PATCH, DELETE, HEAD, OPTIONS',
    'access-control-allow-headers': 'content-type',
  } });
}
