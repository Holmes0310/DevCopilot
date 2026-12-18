import { spawn } from 'node:child_process';

export interface DockerResult { stdout: string; stderr: string; exitCode: number }

export function docker(args: string[], input?: string, timeoutMs = 15_000): Promise<DockerResult> {
  return new Promise((resolve, reject) => {
    // Never invoke a host shell or pass model credentials to the container.
    const child = spawn('docker', args, { stdio: ['pipe', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');
    const timer = setTimeout(() => {
      child.kill('SIGKILL');
      reject(new Error('Docker 操作超时，请检查 Docker 服务是否正常。'));
    }, timeoutMs);
    child.stdout.on('data', chunk => { stdout = (stdout + chunk).slice(-1_000_000); });
    child.stderr.on('data', chunk => { stderr = (stderr + chunk).slice(-1_000_000); });
    child.on('error', () => {
      clearTimeout(timer);
      reject(new Error('无法调用 Docker，请安装并启动 Docker Desktop。'));
    });
    child.on('close', code => {
      clearTimeout(timer);
      resolve({ stdout, stderr, exitCode: code ?? -1 });
    });
    child.stdin.on('error', () => {}); // Docker can exit before consuming stdin.
    child.stdin.end(input);
  });
}

export function requireDockerSuccess(result: DockerResult, message: string): DockerResult {
  if (result.exitCode !== 0) throw new Error(message);
  return result;
}
