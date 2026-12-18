import type { DockerSandbox } from './docker-sandbox';
import { buildConfig, parseCounts, validatePlaywrightTest, type PlaywrightRunResult } from './playwrightRunner';

export async function runPlaywrightTestInDocker(sandbox: DockerSandbox, input: {
  testCode: string; baseUrl?: string; timeoutSeconds?: number; visual?: boolean;
}): Promise<PlaywrightRunResult> {
  const start = Date.now();
  const empty: PlaywrightRunResult = {
    success: false, status: 'error', passedTests: 0, failedTests: 0, skippedTests: 0,
    totalTests: 0, durationSeconds: 0, testOutput: '', testErrors: '', errorMessage: null,
    framework: 'playwright', template: 'docker', visual: input.visual,
  };
  const validated = validatePlaywrightTest(input.testCode);
  if (!validated.ok) return { ...empty, errorMessage: validated.error };
  try {
    // Keep browser tooling inside the same isolated container, not on the host.
    const dir = '/home/user/.devcopilot-playwright';
    const setup = await sandbox.run(`test -f /opt/devcopilot-playwright/node_modules/@playwright/test/package.json && mkdir -p ${dir} && (test -e ${dir}/node_modules || ln -s /opt/devcopilot-playwright/node_modules ${dir}/node_modules)`);
    if (setup.exitCode !== 0) throw new Error('当前容器未启用浏览器自动测试。普通网页预览可直接使用；需要自动测试时，请执行 npm run sandbox:build-browser 后新建会话。');
    let baseUrl = input.baseUrl;
    const port = baseUrl?.match(/\/api\/sandbox-preview\/[a-f0-9]{32}\/(\d+)\//)?.[1];
    if (port) baseUrl = `http://127.0.0.1:${port}`;
    await sandbox.write(`${dir}/test.spec.js`, validated.code);
    await sandbox.write(`${dir}/playwright.config.js`, buildConfig(baseUrl, input.visual));
    const timeout = Math.max(30, Math.min(input.timeoutSeconds ?? 180, 290));
    const run = await sandbox.run(`cd ${dir} && timeout ${timeout}s npx playwright test --config playwright.config.js`);
    let reporter = run.stdout;
    try { reporter = await sandbox.read(`${dir}/results.json`); } catch {}
    const counts = parseCounts(reporter);
    const total = counts.passed + counts.failed + counts.skipped;
    const passed = run.exitCode === 0 && counts.failed === 0 && total > 0;
    let videoUrl: string | undefined;
    if (input.visual) {
      const video = await sandbox.run(`find ${dir}/test-results -name '*.webm' -size -8M -print -quit | xargs -r base64 -w0`);
      if (video.exitCode === 0 && video.stdout) videoUrl = `data:video/webm;base64,${video.stdout}`;
    }
    return { ...empty, success: passed, status: passed ? 'passed' : 'failed', passedTests: counts.passed,
      failedTests: counts.failed, skippedTests: counts.skipped, totalTests: total,
      durationSeconds: (Date.now() - start) / 1000, testOutput: run.stdout.slice(-4000),
      testErrors: run.stderr.slice(-4000), errorMessage: passed ? null : '浏览器测试未通过，请检查测试输出。', videoUrl };
  } catch (error) {
    return { ...empty, errorMessage: error instanceof Error ? error.message : '浏览器测试执行失败。' };
  }
}
