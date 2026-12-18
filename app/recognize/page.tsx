'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import Icon from '@/components/Icon';
import DevCopilotLogo from '@/components/DevCopilotLogo';
import type { ApiKeys } from '@/lib/types';

// Key under which the agent page picks up a handoff task on mount (see app/page.tsx).
const HANDOFF_KEY = 'acaHandoffTask';
interface VisionResult {
  model: string;
  provider: string;
  ok: boolean;
  multimodal: boolean;
  sawScreenshot: boolean;
  testCode?: string;
  error?: string;
  accessPending?: boolean;
  elapsedMs: number;
  inputTokens?: number;
  outputTokens?: number;
  tokensPerSec?: number;
  costUsd?: number;
}

interface VisionResponse {
  screenshot: string;
  imageSource?: 'upload' | 'url';
  primary: VisionResult;
  baseline: VisionResult | null;
  error?: string;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result as string);
    r.onerror = reject;
    r.readAsDataURL(file);
  });
}

function normalizeAppUrl(raw: string): string {
  const value = raw.trim();
  if (!value) return '';
  return /^https?:\/\//i.test(value) ? value : `https://${value}`;
}

function Metric({ value, label, fast }: { value: string | number; label: string; fast?: boolean }) {
  return (
    <div className="rec-metric">
      <div className={`v${fast ? ' fast' : ''}`}>{value}</div>
      <div className="k">{label}</div>
    </div>
  );
}

function ResultCard({ result, kind, onSend }: { result: VisionResult; kind: 'primary' | 'baseline'; onSend: () => void }) {
  const vision = result.sawScreenshot ? '已读取截图' : '仅文本';
  return (
    <div className="rec-result enter">
      <div className="rec-result-head">
        <span className={`rec-chip${kind === 'baseline' ? ' base' : ''}`}>{result.model}</span>
        <span className="tag"><span className="br">[</span>{result.provider} · {vision}<span className="br">]</span></span>
      </div>
      {!result.ok ? (
        <div className="rec-note rec-warn">
          {result.accessPending
            ? `尚未开通权限，当前组织无法使用 ${result.model}。请申请 千问模型权限，或尝试 qwen-plus。`
            : (result.error || '生成失败。')}
        </div>
      ) : (
        <>
          <div className="rec-metrics">
            <Metric value={`${(result.elapsedMs / 1000).toFixed(2)} 秒`} label="总耗时" fast />
            <Metric value={result.tokensPerSec ?? 0} label="每秒词元" fast />
            <Metric value={result.outputTokens ?? 0} label="输出词元" />
            <Metric value={result.costUsd == null ? '—' : `$${result.costUsd.toFixed(5)}`} label="费用以平台账单为准" />
          </div>
          <pre className="rec-code">{result.testCode}</pre>
          <div className="rec-actions">
            <button className="btn" onClick={onSend}>
              <Icon name="send" size={14} />发送给编程助手
            </button>
          </div>
        </>
      )}
    </div>
  );
}

export default function RecognizePage() {
  const router = useRouter();
  const [dataUri, setDataUri] = useState<string | null>(null);
  const [dataUriFromUrl, setDataUriFromUrl] = useState(false);
  const [appUrl, setAppUrl] = useState('');
  const [model, setModel] = useState('qwen3-vl-plus');
  const [baselineModel, setBaselineModel] = useState('');
  const [instructions, setInstructions] = useState('');
  const [busy, setBusy] = useState(false);
  const [over, setOver] = useState(false);
  const [resp, setResp] = useState<VisionResponse | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const apiKeysRef = useRef<ApiKeys>({});
  const fileInputRef = useRef<HTMLInputElement>(null);

  // BYOK: read the 通义千问 key the visitor entered on the agent page (same localStorage
  // slot). The server's own QWEN_API_KEY is used when this is absent.
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('apiKeys') ?? '{}') as ApiKeys;
      apiKeysRef.current = saved || {};
    } catch {}
  }, []);

  // Paste an image straight from the clipboard.
  useEffect(() => {
    async function onPaste(e: ClipboardEvent) {
      const file = Array.from(e.clipboardData?.items ?? [])
        .find(i => i.type.startsWith('image/'))?.getAsFile();
      if (file) {
        setDataUri(await readFileAsDataUrl(file));
        setDataUriFromUrl(false);
      }
    }
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, []);

  async function pickFile(file: File | undefined) {
    if (!file || !file.type.startsWith('image/')) return;
    setDataUri(await readFileAsDataUrl(file));
    setDataUriFromUrl(false);
  }

  async function generate() {
    const url = normalizeAppUrl(appUrl);
    const imageBase64 = dataUri && !dataUriFromUrl ? dataUri : undefined;
    if ((!imageBase64 && !url) || busy) return;
    setBusy(true);
    setErr(null);
    setResp(null);
    const prompt = [
      instructions.trim() || '',
    ].filter(Boolean).join('\n\n') || undefined;
    try {
      const res = await fetch('/api/vision', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          imageBase64,
          url: url || undefined,
          model,
          baselineModel: baselineModel || undefined,
          instructions: prompt,
          keys: Object.keys(apiKeysRef.current).length ? apiKeysRef.current : undefined,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setErr(data?.error || `请求失败，状态码 ${res.status}`);
        return;
      }
      if (data?.screenshot) {
        setDataUri(data.screenshot);
        setDataUriFromUrl(data.imageSource === 'url');
      }
      setResp(data as VisionResponse);
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  // The handoff: take what 通义千问 saw + the test it generated and pass it to the
  // autonomous coding agent as a concrete task. Same context, same provider — vision →
  // reasoning → agent in one flow.
  function sendToAgent(result: VisionResult) {
    if (!result.testCode) return;
    const url = normalizeAppUrl(appUrl);
    const task =
      `多模态模型 ${result.model} 已查看${url ? `应用 ${url}` : '待测应用的截图'}，` +
      `并生成以下 Playwright 测试：\n\n\`\`\`\n${result.testCode}\n\`\`\`\n\n` +
      `请先调用 run_playwright_test，使用上述原始测试和 baseUrl ${url || '（无）'}，` +
      `在专用 Playwright E2B 沙箱中验证。不要在通用代码沙箱中安装 Playwright 或创建临时项目。` +
      `验证后，如果提供了仓库，将测试放入正确的测试目录，并根据项目调整导入、选择器和 ` +
      `baseURL${url ? ` (${url})` : ''}。请用中文总结运行结果。`;
    try {
      sessionStorage.setItem(HANDOFF_KEY, JSON.stringify({
        task,
        appUrl: url || undefined,
        provider: 'qwen',
        model: 'qwen-plus',
      }));
    } catch {}
    router.push('/');
  }

  return (
    <div className="rec app density-regular">
      <header className="hdr">
        <DevCopilotLogo size={24} className="brand-logo" />
        <span className="brand-name" style={{ fontFamily: 'var(--font-display)', fontSize: 15 }}>
          <b>DevCopilot</b>.agent · 视觉识别
        </span>
        <span className="tag" style={{ marginLeft: 6 }}>
          <span className="br">[</span>qwen · 千问视觉<span className="br">]</span>
        </span>
        <Link href="/" className="pill" style={{ marginLeft: 'auto', textDecoration: 'none' }}>
          <Icon name="agent" size={13} />编程助手
        </Link>
      </header>

      <div className="rec-body">
        <div className="rec-wrap">
          <h1 style={{ fontFamily: 'var(--font-display)', fontSize: 22, margin: '4px 0 0' }}>
            通过 通义千问 识别界面
          </h1>
          <p className="rec-lede">
            上传应用截图，Gemma 4 会识别页面布局、弹窗和禁用状态，生成 Playwright 测试，
            并可直接交给编程助手执行。
          </p>

          <div className="rec-grid">
            <div className="rec-panel">
              <div className="rec-field">
                <label>界面截图</label>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  style={{ display: 'none' }}
                  onChange={e => pickFile(e.target.files?.[0])}
                />
                {dataUri ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={dataUri} alt="已上传的界面截图" className="rec-thumb"
                    onClick={() => fileInputRef.current?.click()} style={{ cursor: 'pointer' }} />
                ) : (
                  <div
                    className={`rec-drop${over ? ' over' : ''}`}
                    onClick={() => fileInputRef.current?.click()}
                    onDragOver={e => { e.preventDefault(); setOver(true); }}
                    onDragLeave={() => setOver(false)}
                    onDrop={e => { e.preventDefault(); setOver(false); void pickFile(e.dataTransfer.files?.[0]); }}
                  >
                    <Icon name="eye" size={20} style={{ color: 'var(--accent)', marginBottom: 6 }} />
                    <div>点击上传、拖入或粘贴图片</div>
                  </div>
                )}
              </div>

              <div className="rec-field">
                <label>应用地址</label>
                <input
                  className="rec-input"
                  type="url"
                  value={appUrl}
                  onChange={e => setAppUrl(e.target.value)}
                  placeholder="https://your-app.example.com"
                />
              </div>

              <div className="rec-field">
                <label>模型（通义千问）</label>
                <select className="rec-select" value={model} onChange={e => setModel(e.target.value)}>
                  <option value="qwen3-vl-plus">qwen3-vl-plus · 多模态</option>
                  <option value="qwen-plus">qwen-plus · 仅文本</option>
                  <option value="qwen-turbo">qwen-turbo · 仅文本</option>
                </select>
              </div>

              <div className="rec-field">
                <label>对比模型（可选）</label>
                <select className="rec-select" value={baselineModel} onChange={e => setBaselineModel(e.target.value)}>
                  <option value="">不使用对比模型</option>
                  <option value="qwen-plus">qwen-plus</option>
                  <option value="qwen-turbo">qwen-turbo</option>
                </select>
              </div>

              <div className="rec-field">
                <label>补充要求（可选）</label>
                <textarea
                  className="rec-textarea"
                  value={instructions}
                  onChange={e => setInstructions(e.target.value)}
                  placeholder="输入测试生成要求，以替代默认指令…"
                />
              </div>

              <button className="btn" style={{ width: '100%' }} onClick={generate} disabled={(!dataUri && !appUrl.trim()) || busy}>
                {busy ? '正在通过 通义千问 生成…' : <><Icon name="box" size={14} />生成测试</>}
              </button>
            </div>

            <div>
              {err && <div className="rec-empty rec-warn" style={{ marginBottom: 16 }}>{err}</div>}
              {!resp && !err && (
                <div className="rec-empty">
                  输入应用地址或上传截图，即可查看生成的测试、速度和费用。
                </div>
              )}
              {resp && (
                <>
                  <ResultCard result={resp.primary} kind="primary" onSend={() => sendToAgent(resp.primary)} />
                  {resp.baseline && (
                    <ResultCard result={resp.baseline} kind="baseline" onSend={() => sendToAgent(resp.baseline!)} />
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
