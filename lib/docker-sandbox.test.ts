import { beforeEach, describe, expect, it, vi } from 'vitest';
import { docker } from './docker-cli';
import { DockerSandbox, containerName, previewPath, rewritePreview } from './docker-sandbox';

vi.mock('./docker-cli', async importOriginal => ({
  ...await importOriginal<typeof import('./docker-cli')>(),
  docker: vi.fn(),
}));
const mocked = vi.mocked(docker);
beforeEach(() => { vi.clearAllMocks(); mocked.mockResolvedValue({ stdout: '', stderr: '', exitCode: 0 }); });

describe('Docker session isolation', () => {
  it('uses deterministic argument-safe names and separates different sessions', () => {
    expect(containerName('same')).toBe(containerName('same'));
    expect(containerName('same')).not.toBe(containerName('other'));
    expect(containerName('x;$(touch /tmp/no)')).toMatch(/^devcopilot-[a-f0-9]{32}$/);
  });
  it('creates an unprivileged container without host mounts or host credentials', async () => {
    mocked.mockResolvedValueOnce({ stdout: '', stderr: '', exitCode: 1 });
    await DockerSandbox.create('session');
    const args = mocked.mock.calls.find(([args]) => args[0] === 'run')![0];
    expect(args).toContain('--cap-drop=ALL');
    expect(args).toContain('--security-opt=no-new-privileges');
    expect(args).toContain('--user=1000:1000');
    expect(args).not.toContain('--privileged');
    expect(args.some(a => a.includes('docker.sock') || a.includes('API_KEY'))).toBe(false);
    expect(args).not.toContain('-v');
  });
  it('preserves command exit codes instead of treating failing tests as success', async () => {
    mocked.mockResolvedValue({ stdout: '', stderr: 'test failed', exitCode: 2 });
    const result = await new DockerSandbox('session').run('exit 2');
    expect(result.exitCode).toBe(2);
    expect(mocked.mock.calls[0][0]).toContain('timeout');
  });
  it('passes file contents over stdin, never as a host shell command', async () => {
    const content = "hello ' $(touch /tmp/should-not-run)";
    await new DockerSandbox('session').write('/home/user/a.txt', content);
    expect(mocked.mock.calls.at(-1)?.[1]).toBe(content);
    expect(mocked.mock.calls.at(-1)?.[0]).not.toContain(content);
  });
  it('only resolves loopback Docker published ports', async () => {
    mocked.mockResolvedValueOnce({ stdout: '127.0.0.1:49123\n', stderr: '', exitCode: 0 });
    expect(await new DockerSandbox('session').target(3000)).toBe('http://127.0.0.1:49123');
    await expect(new DockerSandbox('session').target(22)).rejects.toThrow('端口');
  });
});

describe('Docker browser preview', () => {
  it('uses a same-site route instead of leaking localhost URLs to remote viewers', () => {
    expect(previewPath('session', 3000)).toMatch(/^\/api\/sandbox-preview\/[a-f0-9]{32}\/3000\/$/);
  });
  it('adapts root-relative HTML, CSS, and JS assets while leaving external URLs intact', () => {
    const base = '/api/sandbox-preview/token/3000/';
    expect(rewritePreview('<script src="/main.js"></script><img src="https://example.com/x">', base, 'text/html'))
      .toContain('src="'+base+'main.js"');
    expect(rewritePreview('import x from "/src/app.js"', base, 'application/javascript')).toContain(base+'src/app.js');
    expect(rewritePreview('body{background:url(/image.png)}', base, 'text/css')).toContain('url('+base+'image.png)');
  });
});
