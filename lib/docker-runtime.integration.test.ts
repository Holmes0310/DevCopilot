import { afterAll, describe, expect, it } from 'vitest';
import { DockerSandbox, previewPath } from './docker-sandbox';

const live = process.env.RUN_DOCKER_TESTS === '1';
describe.skipIf(!live)('real Docker runtime (opt in with RUN_DOCKER_TESTS=1)', () => {
  const id = `smoke-${process.pid}-${Date.now()}`;
  const otherId = id + '-other';
  let sandbox: DockerSandbox;
  let other: DockerSandbox;
  afterAll(async () => {
    await new DockerSandbox(id).kill();
    await new DockerSandbox(otherId).kill();
  });

  it('creates independent containers, writes/reads files and preserves a nonzero exit code', async () => {
    sandbox = await DockerSandbox.create(id);
    other = await DockerSandbox.create(otherId);
    expect((await sandbox.run('id -u')).stdout.trim()).toBe('1000');
    const content = '<!doctype html><html><head><title>Docker 预览测试</title></head><body><h1>运行成功</h1><script src="/app.js"></script></body></html>';
    await sandbox.write('/home/user/repo/index.html', content);
    await sandbox.write('/home/user/repo/app.js', 'window.previewWorking = true;');
    expect(await sandbox.read('/home/user/repo/index.html')).toBe(content);
    expect(await sandbox.list('/home/user/repo')).toContain('index.html');
    await expect(other.read('/home/user/repo/index.html')).rejects.toThrow();
    expect((await sandbox.run('exit 7')).exitCode).toBe(7);
    expect((await sandbox.run('test -z "$DEEPSEEK_API_KEY" && test ! -S /var/run/docker.sock')).exitCode).toBe(0);
  }, 30_000);

  it('starts a background server and serves HTML and JS through the application preview route', async () => {
    await sandbox.run('cd /home/user/repo && python3 -m http.server 3000 --bind 0.0.0.0', true);
    const url = await sandbox.target(3000);
    await expect.poll(async () => {
      try { return (await fetch(url)).status; } catch { return 0; }
    }).toBe(200);
    expect(await sandbox.expose(3000)).toBe(previewPath(id, 3000));
    const base = process.env.TEST_APP_URL || 'http://127.0.0.1:3000';
    const response = await fetch(base + previewPath(id, 3000));
    expect(response.status).toBe(200);
    expect(response.headers.get('content-security-policy')).toContain('sandbox');
    expect(response.headers.get('content-security-policy')).not.toContain('allow-same-origin');
    expect(await response.text()).toContain(previewPath(id, 3000) + 'app.js');
    const js = await fetch(base + previewPath(id, 3000) + 'app.js');
    expect(await js.text()).toContain('window.previewWorking = true');
  }, 30_000);
});
