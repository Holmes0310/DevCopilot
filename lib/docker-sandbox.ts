import { createHash } from 'node:crypto';
import { docker, requireDockerSuccess } from './docker-cli';

export const DOCKER_PORTS = [3000, 5173, 8000, 8080];
export const dockerImage = () => process.env.DOCKER_SANDBOX_IMAGE || 'devcopilot-sandbox:local';
export const isDockerMode = () => process.env.SANDBOX_BACKEND !== 'e2b';
const token = (id: string) => createHash('sha256').update(id).digest('hex').slice(0, 32);
export const containerName = (id: string) => `devcopilot-${token(id)}`;
export const previewPath = (id: string, port: number) => `/api/sandbox-preview/${token(id)}/${port}/`;
const LABEL = 'devcopilot.runtime=docker';
const creating = new Map<string, Promise<DockerSandbox>>();

function checkPort(port: number) {
  if (!DOCKER_PORTS.includes(port)) throw new Error('预览端口仅支持 3000、5173、8000 或 8080。');
}

export async function dockerStatus(): Promise<{ ready: boolean; message: string }> {
  try {
    const info = await docker(['info', '--format', '{{.ServerVersion}}'], undefined, 5000);
    if (info.exitCode) return { ready: false, message: 'Docker 尚未启动，请启动 Docker Desktop 后刷新页面。' };
    const image = await docker(['image', 'inspect', dockerImage()], undefined, 5000);
    if (image.exitCode) return { ready: false, message: '运行镜像尚未准备，请在项目目录执行 npm run sandbox:build。' };
    return { ready: true, message: 'Docker 运行环境就绪，无需 E2B 密钥。' };
  } catch {
    return { ready: false, message: '无法连接 Docker，请安装并启动 Docker Desktop。' };
  }
}

export class DockerSandbox {
  readonly backend = 'docker';
  readonly name: string;
  constructor(readonly sessionId: string, name?: string) { this.name = name ?? containerName(sessionId); }

  static async create(sessionId: string): Promise<DockerSandbox> {
    const existing = creating.get(sessionId);
    if (existing) return existing;
    const promise = (async () => {
      const sandbox = new DockerSandbox(sessionId);
      const status = await docker(['inspect', '--format', '{{.State.Running}} {{index .Config.Labels "devcopilot.runtime"}}', sandbox.name]);
      if (status.exitCode === 0 && status.stdout.trim() === 'true docker') return sandbox;
      const watchdog = 'touch /tmp/devcopilot-active; while sleep 30; do test $(($(date +%s)-$(stat -c %Y /tmp/devcopilot-active))) -lt 600 || exit 0; done';
      const result = await docker([
        'run', '--detach', '--rm', '--init', '--pull=never', '--name', sandbox.name,
        '--label', LABEL, '--user=1000:1000', '--workdir=/home/user',
        '--cap-drop=ALL', '--security-opt=no-new-privileges',
        '--memory=1g', '--cpus=1', '--pids-limit=256',
        ...DOCKER_PORTS.flatMap(p => ['--publish', `127.0.0.1::${p}`]),
        dockerImage(), 'sh', '-c', watchdog,
      ]);
      requireDockerSuccess(result, '无法启动任务容器，请确认 Docker 已启动并执行 npm run sandbox:build。');
      return sandbox;
    })();
    creating.set(sessionId, promise);
    try { return await promise; } finally { creating.delete(sessionId); }
  }

  private async exec(args: string[], input?: string, timeoutMs = 15_000) {
    return docker(['exec', ...(input !== undefined ? ['-i'] : []), this.name, ...args], input, timeoutMs);
  }
  async run(cmd: string, background = false) {
    if (background) {
      const log = `/tmp/devcopilot-command-${Date.now()}.log`;
      const result = await docker(['exec', '--detach', this.name, 'bash', '-lc', `touch /tmp/devcopilot-active; (${cmd}\n) > ${log} 2>&1`]);
      requireDockerSuccess(result, '后台服务启动失败，请检查任务容器是否仍在运行。');
      return { stdout: `后台命令已启动，日志位于 ${log}`, stderr: '', exitCode: null };
    }
    // GNU timeout runs inside the container, so timed-out child processes are stopped too.
    return this.exec(['timeout', '--kill-after=5s', '300s', 'bash', '-lc', `touch /tmp/devcopilot-active; ${cmd}`], undefined, 310_000);
  }
  async read(path: string): Promise<string> {
    const result = await this.exec(['node', '-e', 'require("fs").utimesSync("/tmp/devcopilot-active",new Date(),new Date()); process.stdout.write(require("fs").readFileSync(process.argv[1]))', '--', path]);
    return requireDockerSuccess(result, `无法读取文件：${path}`).stdout;
  }
  async write(path: string, content: string): Promise<void> {
    const code = 'const fs=require("fs"),p=require("path"); const file=process.argv[1]; fs.mkdirSync(p.dirname(file),{recursive:true}); fs.writeFileSync(file,fs.readFileSync(0)); fs.utimesSync("/tmp/devcopilot-active",new Date(),new Date())';
    requireDockerSuccess(await this.exec(['node', '-e', code, '--', path], content), `无法写入文件：${path}`);
  }
  async list(path: string): Promise<string[]> {
    const code = 'const fs=require("fs"); fs.utimesSync("/tmp/devcopilot-active",new Date(),new Date()); console.log(JSON.stringify(fs.readdirSync(process.argv[1],{withFileTypes:true}).map(e=>e.name+(e.isDirectory()?"/":""))))';
    return JSON.parse(requireDockerSuccess(await this.exec(['node', '-e', code, '--', path]), `无法浏览目录：${path}`).stdout);
  }
  async target(port: number): Promise<string> {
    checkPort(port);
    const mapped = requireDockerSuccess(await docker(['port', this.name, `${port}/tcp`]), '预览端口尚未就绪。').stdout.trim();
    if (!/^127\.0\.0\.1:\d+$/.test(mapped)) throw new Error('Docker 预览端口映射无效。');
    return `http://${mapped}`;
  }
  async expose(port: number): Promise<string> {
    await this.target(port);
    return previewPath(this.sessionId, port);
  }
  async kill(): Promise<void> {
    const managed = await docker(['inspect', '--format', '{{index .Config.Labels "devcopilot.runtime"}}', this.name]);
    // Only remove the exact session container created by this application.
    if (managed.exitCode === 0 && managed.stdout.trim() === 'docker') await docker(['rm', '--force', this.name]);
  }
}

export async function previewTarget(id: string, port: number): Promise<string> {
  if (!/^[a-f0-9]{32}$/.test(id)) throw new Error('预览会话无效。');
  const sandbox = new DockerSandbox('', `devcopilot-${id}`);
  const managed = await docker(['inspect', '--format', '{{index .Config.Labels "devcopilot.runtime"}}', sandbox.name]);
  if (managed.exitCode || managed.stdout.trim() !== 'docker') throw new Error('预览会话已结束，请重新运行任务。');
  return sandbox.target(port);
}

export function rewritePreview(source: string, prefix: string, type: string): string {
  // Root-relative asset references must follow the per-session reverse proxy path.
  let result = source.replace(/(["'`])\/(?!\/|api\/sandbox-preview\/)/g, `$1${prefix}`)
    .replace(/url\(\s*\/(?!\/)/g, `url(${prefix}`);
  if (type.includes('html')) {
    const base = `<base href="${prefix}">`;
    result = /<head\b[^>]*>/i.test(result) ? result.replace(/<head\b[^>]*>/i, `$&${base}`) : base + result;
  }
  return result;
}
