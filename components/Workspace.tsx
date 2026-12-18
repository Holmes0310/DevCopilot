'use client';

import { memo, useEffect, useRef, useState } from 'react';
import Icon from './Icon';
import DevCopilotWorkbenchIcon from './DevCopilotWorkbenchIcon';
import { sameFiles } from '@/lib/completed-files';
import type { TouchedFile, PlanStep } from '@/lib/types';
import type { DemoPhase, RequirementSummary } from '@/lib/demo-flow';
import type { TaskArtifact } from '@/lib/task-artifacts';

// Agent-produced file content is rendered into the diff preview below. React
// already escapes JSX text children (so this is not executable), but we strip
// HTML-significant characters as defense-in-depth, mirroring ToolCallCard.safeText.
function safeLine(line: string): string {
  return line.replace(/[<>&"]/g, '');
}

type PreviewMode = 'browser' | 'vnc' | 'recording';

interface Props {
  openArtifact?: Pick<TaskArtifact, 'path' | 'kind'> | null;
  previewUrl: string | null;
  vncUrl: string | null;
  vncLoading: boolean;
  recordingUrl: string | null;
  onStartDesktop: () => void;
  touchedFiles: TouchedFile[];
  plan: PlanStep[];
  sandboxUp: boolean;
  running: boolean;
  desktopEnabled?: boolean;
  requirement?: RequirementSummary | null;
  demoHtml?: string;
  demoPreviewState?: 'empty' | 'loading' | 'ready' | 'error';
  onRetryPreview?: () => void;
  demoPhase?: DemoPhase;
  capturePlan?: boolean;
}

export default function Workspace({ previewUrl, vncUrl, vncLoading, recordingUrl, onStartDesktop, touchedFiles, plan, sandboxUp, running, desktopEnabled = false, requirement = null, demoHtml = '', demoPreviewState, onRetryPreview, demoPhase, openArtifact, capturePlan = false }: Props) {
  const [tab, setTab] = useState<'plan' | 'files' | 'preview' | 'requirements'>('plan');
  const [mode, setMode] = useState<PreviewMode>('browser');
  const sawPreview = useRef(false);
  const sawVnc = useRef(false);
  const sawRecording = useRef(false);
  const sawFiles = useRef(false);
  useEffect(() => {
    if (capturePlan) return;
    const nextTab = demoPhase === 'clarifying' || demoPhase === 'reviewing' ? 'requirements'
      : demoPhase === 'validating' || demoPhase === 'generation_error' ? 'files'
      : demoPhase === 'previewing' || demoPhase === 'preview_error' || demoPhase === 'repair_review' || demoPhase === 'complete' ? 'preview' : null;
    if (!nextTab) return;
    let active = true;
    queueMicrotask(() => { if (active) setTab(nextTab); });
    return () => { active = false; };
  }, [demoPhase, capturePlan]);

  useEffect(() => {
    if (touchedFiles.length > 0 && !sawFiles.current) { sawFiles.current = true; setTab('files'); }
  }, [touchedFiles.length]);
  useEffect(() => {
    if (previewUrl && !sawPreview.current) { sawPreview.current = true; setTab('preview'); }
  }, [previewUrl]);
  // A live noVNC stream is the richer view — jump to it and select it when it appears.
  useEffect(() => {
    if (vncUrl && !sawVnc.current) { sawVnc.current = true; setMode('vnc'); setTab('preview'); }
  }, [vncUrl]);
  // A recorded Playwright run is the "watch it run" payoff — jump straight to it.
  useEffect(() => {
    if (recordingUrl && !sawRecording.current) { sawRecording.current = true; setMode('recording'); setTab('preview'); }
  }, [recordingUrl]);

  useEffect(() => {
    if (!openArtifact) return;
    let active = true;
    queueMicrotask(() => { if (active) setTab(openArtifact.kind === 'web' && (previewUrl || demoHtml) ? 'preview' : 'files'); });
    return () => { active = false; };
  }, [openArtifact, previewUrl, demoHtml]);

  // Browser/Desktop/Recording are offered once each has something to show; the Desktop toggle
  // spins up its sandbox on demand. "Open in new tab" follows the selection.
  const showPreviewToggle = !!(previewUrl || vncUrl || vncLoading || recordingUrl);
  const activeUrl = mode === 'vnc' ? vncUrl : mode === 'recording' ? recordingUrl : previewUrl;

  const planDone = plan.filter(s => s.status === 'done').length;
  const tabs = [
    { id: 'plan' as const, label: '计划', icon: 'numbered-list' as const, count: plan.length ? `${planDone}/${plan.length}` : null },
    { id: 'files' as const, label: '文件', icon: 'File' as const, count: touchedFiles.length || null },
    { id: 'preview' as const, label: '预览', icon: 'Browser' as const, count: null },
    ...(requirement ? [{ id: 'requirements' as const, label: '需求', icon: 'Help' as const, count: null }] : []),
  ];

  return (
    <div className="col-work">
      <div className="col-head">
        <div className="tabs">
          {tabs.map(t => (
            <button key={t.id} className={`tab ${tab === t.id ? 'active' : ''}`} onClick={() => setTab(t.id)}>
              <DevCopilotWorkbenchIcon name={t.icon} size={16} />{t.label}
              {t.count != null && <span className="count">{t.count}</span>}
            </button>
          ))}
        </div>
        <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 8 }}>
          {tab === 'preview' && showPreviewToggle && (
            <div className="seg">
              {recordingUrl && (
                <button className={`seg-btn ${mode === 'recording' ? 'active' : ''}`}
                  onClick={() => setMode('recording')}>
                  <Icon name="eye" size={12} />录制回放
                </button>
              )}
              {desktopEnabled && <button className={`seg-btn ${mode === 'vnc' ? 'active' : ''}`}
                onClick={() => { setMode('vnc'); onStartDesktop(); }}>
                <Icon name="box" size={12} />桌面
              </button>}
              <button className={`seg-btn ${mode === 'browser' ? 'active' : ''}`}
                onClick={() => setMode('browser')} disabled={!previewUrl}>
                <Icon name="globe" size={12} />浏览器
              </button>
            </div>
          )}
          {/* The recording is a data: URL — not meaningfully openable in a new tab, so the
              external link only shows for the live browser/desktop sources. */}
          {tab === 'preview' && activeUrl && mode !== 'recording' && (
            <a href={activeUrl} target="_blank" rel="noopener noreferrer" className="icon-btn" title="在新标签页打开">
              <Icon name="external" size={14} />
            </a>
          )}
        </div>
      </div>

      <div className="work-body">
        {tab === 'plan' && <PlanView plan={plan} running={running} sandboxUp={sandboxUp} />}
        {tab === 'files' && <FilesView key={openArtifact?.path} files={touchedFiles} initialPath={openArtifact?.path} />}
        {tab === 'preview' && (demoPreviewState !== undefined ? <DemoPreviewOverlay state={demoPreviewState} html={demoHtml} onRetry={onRetryPreview} />
          : <PreviewView mode={mode} previewUrl={previewUrl} vncUrl={vncUrl} vncLoading={vncLoading} recordingUrl={recordingUrl} />)}
        {tab === 'requirements' && requirement && <RequirementView requirement={requirement} />}
      </div>

      <SandboxStrip up={demoPreviewState !== undefined ? demoPhase !== 'idle' : sandboxUp} running={running} demo={demoPreviewState !== undefined} />
    </div>
  );
}

function RequirementView({ requirement }: { requirement: RequirementSummary }) {
  return <div className="requirement-view">
    <div className="requirement-kicker">需求摘要 · {requirement.confirmed ? '已确认' : '待确认'}</div>
    <h2>{requirement.title}</h2>
    <p>{requirement.request}</p>
    <dl><dt>实现范围</dt><dd>{requirement.scope || '等待你在对话区补充并确认实现范围。'}</dd><dt>附件</dt><dd>{requirement.attachments.length ? requirement.attachments.map(file => file.name).join('、') : '未添加附件'}</dd></dl>
    <button type="button" className="requirement-download" onClick={() => {
      const markdown = [`# ${requirement.title}`, `状态 · ${requirement.confirmed ? '已确认' : '待确认'}`, '## 原始需求', requirement.request,
        '## 实现范围', requirement.scope || '待确认', '## 附件', ...requirement.attachments.map(file => `- ${file.name}`)].join('\n\n');
      const url = URL.createObjectURL(new Blob([markdown], { type: 'text/markdown;charset=utf-8' }));
      const link = document.createElement('a');
      link.href = url; link.download = '需求摘要.md'; link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    }}><DevCopilotWorkbenchIcon name="File" size={14} />下载 Markdown</button>
  </div>;
}

function DemoPreviewOverlay({ state, html, onRetry }: { state: Props['demoPreviewState']; html: string; onRetry?: () => void }) {
  if (state === 'empty') return <div className="demo-preview-message"><DevCopilotWorkbenchIcon name="Browser" size={32} /><p>确认需求并完成生成后，预览会显示在这里。</p></div>;
  if (state === 'loading') return <div className="demo-preview-message"><span className="spin" /><p>正在准备演示预览…</p></div>;
  if (state === 'error') return <div className="demo-preview-message error"><Icon name="x" size={18} /><p>预览加载失败，生成文件仍可在“文件”中查看。</p>{onRetry && <button type="button" className="preview-retry" onClick={onRetry}>重新加载预览</button>}</div>;
  return <iframe className="demo-preview-frame" title="演示生成预览" srcDoc={html} sandbox="allow-forms allow-scripts" />;
}

// ---- helpers ----------------------------------------------------------------

function stripPrefix(paths: string[]): string {
  if (paths.length === 0) return '';
  const parts = paths[0].split('/');
  let prefix = '';
  for (let i = 1; i <= parts.length; i++) {
    const candidate = parts.slice(0, i).join('/') + '/';
    if (paths.every(p => p.startsWith(candidate))) prefix = candidate;
    else break;
  }
  return prefix;
}

interface TreeEntry {
  name: string;
  fullPath: string;
  isDir: boolean;
  depth: number;
  status?: 'A' | 'M' | 'S';
}

function buildTree(files: TouchedFile[]): TreeEntry[] {
  const prefix = stripPrefix(files.map(f => f.path));
  const dirs = new Set<string>();
  const entries: TreeEntry[] = [];

  for (const f of files) {
    const rel = f.path.slice(prefix.length);
    const segments = rel.split('/');
    // register all parent dirs
    for (let i = 1; i < segments.length; i++) {
      dirs.add(segments.slice(0, i).join('/'));
    }
  }

  // Sort dirs then emit tree
  const sortedDirs = Array.from(dirs).sort();
  const emitted = new Set<string>();

  function emit(relPrefix: string, depth: number) {
    // dirs at this depth
    sortedDirs
      .filter(d => {
        const p = d.split('/');
        return p.length === depth + 1 && d.startsWith(relPrefix);
      })
      .forEach(d => {
        if (emitted.has(d)) return;
        emitted.add(d);
        const name = d.split('/').pop()!;
        entries.push({ name, fullPath: prefix + d + '/', isDir: true, depth });
        emit(d + '/', depth + 1);
        // files inside this dir
        files
          .filter(f => {
            const rel = f.path.slice(prefix.length);
            const seg = rel.split('/');
            return seg.slice(0, -1).join('/') === d;
          })
          .sort((a, b) => a.path.localeCompare(b.path))
          .forEach(f => {
            const rel = f.path.slice(prefix.length);
            const name = rel.split('/').pop()!;
            entries.push({ name, fullPath: f.path, isDir: false, depth: depth + 1, status: (f.op === 'write' ? 'A' : f.op === 'smart' ? 'S' : 'M') as 'A' | 'M' | 'S' });
          });
      });
    // root-level files (depth 0 means no parent dir)
    if (depth === 0) {
      files
        .filter(f => {
          const rel = f.path.slice(prefix.length);
          return !rel.includes('/');
        })
        .sort((a, b) => a.path.localeCompare(b.path))
        .forEach(f => {
          const name = f.path.slice(prefix.length);
          entries.push({ name, fullPath: f.path, isDir: false, depth: 0, status: (f.op === 'write' ? 'A' : f.op === 'smart' ? 'S' : 'M') as 'A' | 'M' | 'S' });
        });
    }
  }

  emit('', 0);
  return entries;
}

// ---- components -------------------------------------------------------------

const FilesView = memo(function FilesView({ files, initialPath }: { files: TouchedFile[]; initialPath?: string }) {
  const [sel, setSel] = useState<string | null>(initialPath ?? null);
  const selectedPath = sel ?? files[0]?.path ?? null;

  if (files.length === 0) {
    return (
      <div style={{ flex: 1, display: 'grid', placeItems: 'center', color: 'var(--fg-faint)' }}>
        <div style={{ textAlign: 'center' }}>
          <div className="workspace-empty-icon"><DevCopilotWorkbenchIcon name="File" size={32} /></div>
          <p style={{ fontFamily: 'var(--mono)', fontSize: 12, marginTop: 12 }}>暂时没有文件改动。</p>
        </div>
      </div>
    );
  }

  const tree = buildTree(files);
  const selFile = files.find(f => f.path === selectedPath);

  return (
    <div className="files-split">
      {/* File tree */}
      <div className="file-tree">
        {tree.map((e, i) => {
          const indentClass = e.depth === 0 ? '' : e.depth === 1 ? 'indent' : 'indent2';
          if (e.isDir) {
            return (
              <div key={i} className={`tree-row ${indentClass}`}>
                <Icon name="folder" size={13} fill style={{ color: 'var(--blue)' }} />
                <span>{e.name}</span>
              </div>
            );
          }
          return (
            <div key={i} className={`tree-row ${indentClass} ${selectedPath === e.fullPath ? 'sel' : ''}`}
              onClick={() => setSel(e.fullPath)}>
              <Icon name={e.status === 'A' ? 'file' : 'fileEdit'} size={13} style={{ color: 'var(--fg-faint)' }} />
              <span>{e.name}</span>
              {e.status && (
                <span className={`tag-a ${e.status}`} style={{ marginLeft: 'auto', fontSize: 10 }}>
                  {e.status}
                </span>
              )}
            </div>
          );
        })}
      </div>

      {/* Diff / content view */}
      <div className="file-view">
        {selFile ? (
          <>
            <div className="file-view-head">
              <Icon name={selFile.op === 'write' ? 'file' : 'fileEdit'} size={13} />
              {selFile.path.slice(stripPrefix(files.map(f => f.path)).length)}
              <span className="stat" style={{ marginLeft: 'auto', display: 'flex', gap: 9 }}>
                {selFile.op === 'write' && selFile.content && (
                  <span style={{ color: 'var(--green)' }}>+{selFile.content.split('\n').length}</span>
                )}
                {selFile.op === 'smart' && selFile.updatedLines != null && (
                  <span style={{ color: 'var(--green)' }}>{selFile.updatedLines} 行</span>
                )}
                {selFile.op === 'edit' && selFile.search && selFile.replace && (
                  <>
                    <span style={{ color: 'var(--green)' }}>+{selFile.replace.split('\n').length}</span>
                    <span style={{ color: 'var(--red)' }}>−{selFile.search.split('\n').length}</span>
                  </>
                )}
              </span>
            </div>
            <FileDiffView key={`${selFile.path}:${selFile.op}`} file={selFile} />
          </>
        ) : (
          <div style={{ display: 'grid', placeItems: 'center', height: '100%', color: 'var(--fg-faint)', fontFamily: 'var(--mono)', fontSize: 12 }}>
            请选择文件
          </div>
        )}
      </div>
    </div>
  );
}, (previous, next) => sameFiles(previous.files, next.files));

function FileDiffView({ file }: { file: TouchedFile }) {
  const [limit, setLimit] = useState(500);
  if (file.op === 'smart') {
    return (
      <div style={{ padding: '14px 16px', fontFamily: 'var(--mono)', fontSize: 12, color: 'var(--fg-dim)' }}>
        <p style={{ marginBottom: 8, color: 'var(--fg-faint)' }}>快速应用 — 文件已由 {file.model ?? '快速模型'} 完整重写</p>
        <div style={{ background: 'var(--bg-3)', borderRadius: 6, padding: '8px 12px', color: 'var(--fg-dim)', lineHeight: 1.6 }}>
          <span style={{ color: 'var(--fg-faint)' }}>修改： </span>{file.edit ?? '—'}
        </div>
        {file.updatedLines != null && (
          <p style={{ marginTop: 8, color: 'var(--fg-faint)', fontSize: 11 }}>
            结果：{file.updatedLines} 行 · 完整改动请查看助手日志
          </p>
        )}
      </div>
    );
  }

  if (file.op === 'write' && file.content) {
    const lines = file.content.split('\n');
    return (
      <div className="diff">
        {lines.slice(0, limit).map((line, i) => (
          <div key={i} className="ln add">
            <span className="gut">{i + 1}</span>
            <span className="sign">+</span>
            <span className="txt">{safeLine(line) || ' '}</span>
          </div>
        ))}
        {lines.length > limit && <button type="button" onClick={() => setLimit(value => value + 500)}>显示后续 500 行（共 {lines.length} 行）</button>}
      </div>
    );
  }

  if (file.op === 'edit' && file.search != null && file.replace != null) {
    const delLines = file.search.split('\n');
    const addLines = file.replace.split('\n');
    return (
      <div className="diff">
        {delLines.slice(0, limit).map((line, i) => (
          <div key={`d${i}`} className="ln del">
            <span className="gut">{i + 1}</span>
            <span className="sign">-</span>
            <span className="txt">{safeLine(line) || ' '}</span>
          </div>
        ))}
        {addLines.slice(0, Math.max(0, limit - delLines.length)).map((line, i) => (
          <div key={`a${i}`} className="ln add">
            <span className="gut">{delLines.length + i + 1}</span>
            <span className="sign">+</span>
            <span className="txt">{safeLine(line) || ' '}</span>
          </div>
        ))}
        {delLines.length + addLines.length > limit && <button type="button" onClick={() => setLimit(value => value + 500)}>显示后续 500 行（共 {delLines.length + addLines.length} 行）</button>}
      </div>
    );
  }

  return null;
}

function PlanView({ plan, running, sandboxUp }: { plan: PlanStep[]; running: boolean; sandboxUp: boolean }) {
  if (plan.length === 0) {
    return (
      <div className="plan" style={{ display: 'grid', placeItems: 'center' }}>
        <div style={{ textAlign: 'center', color: 'var(--fg-faint)' }}>
          <div className="workspace-empty-icon"><DevCopilotWorkbenchIcon name="numbered-list" size={32} /></div>
          <p style={{ fontFamily: 'var(--mono)', fontSize: 12, marginTop: 12, whiteSpace: 'pre-line' }}>
            {sandboxUp
              ? running ? '助手正在制定计划…' : '会话已完成。'
              : '助手拆解任务后，\n计划会显示在这里。'}
          </p>
        </div>
      </div>
    );
  }

  const done = plan.filter(s => s.status === 'done').length;
  const pct = Math.round((done / plan.length) * 100);

  return (
    <div className="plan">
      <div className="plan-head">
        <DevCopilotWorkbenchIcon name="numbered-list" size={16} />
        <span>计划</span>
        <span className="prog">已完成 {done}/{plan.length}</span>
      </div>
      <div className="plan-bar" role="progressbar" aria-label="计划完成进度" aria-valuemin={0} aria-valuemax={plan.length} aria-valuenow={done} aria-valuetext={`已完成 ${done}/${plan.length}`}><i style={{ width: pct + '%' }} /></div>
      {plan.map((s, i) => (
        <div key={i} className={`todo ${s.status === 'done' ? 'done' : ''} ${s.status === 'in_progress' ? 'active' : ''}`}>
          <span className="todo-check">
            {s.status === 'done'
              ? <Icon name="check" size={12} strokeWidth={2.4} />
              : s.status === 'in_progress'
              // Spin only while the agent is actively working; once the session
              // is idle, show a static marker so a trailing step doesn't look
              // like it's still running.
              ? (running ? <span className="spin" /> : <span className="plan-dot" />)
              : null}
          </span>
          <span className="todo-text">{s.title}</span>
          <span className="todo-num">{String(i + 1).padStart(2, '0')}</span>
        </div>
      ))}
    </div>
  );
}

function PreviewView({ mode, previewUrl, vncUrl, vncLoading, recordingUrl }: {
  mode: PreviewMode;
  previewUrl: string | null;
  vncUrl: string | null;
  vncLoading: boolean;
  recordingUrl: string | null;
}) {
  if (mode === 'recording') return <RecordingView url={recordingUrl} />;
  if (mode === 'vnc') return <VncView url={vncUrl} loading={vncLoading} />;
  return <BrowserView url={previewUrl} />;
}

// Playback of a recorded Playwright run (visual=true). The src is a self-contained
// data:video/webm URL embedded in the tool result, so it plays with no extra round-trip and
// survives across server instances. Autoplay + loop so the user immediately sees the run.
function RecordingView({ url }: { url: string | null }) {
  if (!url) {
    return (
      <div className="preview-empty">
        <div className="inner">
          <div className="workspace-empty-icon"><DevCopilotWorkbenchIcon name="Browser" size={32} /></div>
          <p>暂时没有录制</p>
          <div className="sub">使用视觉模式运行 Playwright 测试，<br />即可在这里观看浏览器操作。</div>
        </div>
      </div>
    );
  }
  return (
    <div className="browser">
      <div className="browser-bar">
        <div className="browser-dots"><i /><i /><i /></div>
        <div className="browser-url">
          <span className="lock"><Icon name="eye" size={12} /></span>
          <span>Playwright 录制 · 视频</span>
        </div>
        <span className="live" style={{ marginLeft: 'auto' }}><span className="d" />回放</span>
      </div>
      <video
        src={url}
        className="browser-frame"
        style={{ background: '#000', objectFit: 'contain' }}
        controls
        autoPlay
        loop
        muted
        playsInline
      />
    </div>
  );
}

// The noVNC stream is its own self-chromed viewer — embed it directly, full-bleed, with a
// "live" header instead of the faux address bar used for the plain page iframe. When the
// user opens Desktop before a stream exists, show a spin-up state while the sandbox boots.
function VncView({ url, loading }: { url: string | null; loading: boolean }) {
  if (!url) {
    return (
      <div className="preview-empty">
        <div className="inner">
          {loading ? (
            <>
              <span className="spin" style={{ width: 22, height: 22, display: 'inline-block' }} />
              <p style={{ marginTop: 14 }}>正在启动桌面…</p>
              <div className="sub">正在启动桌面沙箱并打开应用。</div>
            </>
          ) : (
            <>
              <div className="workspace-empty-icon"><DevCopilotWorkbenchIcon name="Browser" size={32} /></div>
              <p>暂时没有桌面画面</p>
              <div className="sub">请先启动开发服务器并暴露端口，<br />再打开“桌面”通过 noVNC 查看。</div>
            </>
          )}
        </div>
      </div>
    );
  }
  return (
    <div className="browser">
      <div className="browser-bar">
        <div className="browser-dots"><i /><i /><i /></div>
        <div className="browser-url">
          <span className="lock"><Icon name="box" size={12} /></span>
          <span>实时桌面 · noVNC 流</span>
        </div>
        <span className="live" style={{ marginLeft: 'auto' }}><span className="d" />实时</span>
      </div>
      {/* noVNC needs scripts to run; allow-same-origin lets the viewer reach its own
          origin's WebSocket/storage. The frame is cross-origin (e2b.app), so this grants
          no access to our origin. forms/popups aren't needed, so they're left off. */}
      <iframe
        src={url}
        className="browser-frame"
        sandbox="allow-scripts allow-same-origin"
        allow="clipboard-read; clipboard-write"
        title="实时 noVNC 桌面预览"
      />
    </div>
  );
}

function BrowserView({ url }: { url: string | null }) {
  if (!url) {
    return (
      <div className="preview-empty">
        <div className="inner">
          <div className="workspace-empty-icon"><DevCopilotWorkbenchIcon name="Browser" size={32} /></div>
          <p>暂时没有预览</p>
          <div className="sub">请让助手启动开发服务器并开放端口，<br />或通过 noVNC 查看实时桌面。</div>
        </div>
      </div>
    );
  }
  return (
    <div className="browser">
      <div className="browser-bar">
        <div className="browser-dots"><i /><i /><i /></div>
        <div className="browser-url">
          <span className="lock"><Icon name="globe" size={12} /></span>
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{url}</span>
        </div>
        <button className="icon-btn" style={{ width: 26, height: 26 }} title="刷新"
          onClick={() => {}}>
          <Icon name="refresh" size={13} />
        </button>
      </div>
      <iframe src={url} className="browser-frame" sandbox="allow-scripts allow-forms allow-popups" title="实时预览" />
    </div>
  );
}

function SandboxStrip({ up, running, demo = false }: { up: boolean; running: boolean; demo?: boolean }) {
  const [uptime, setUptime] = useState(0);
  const captureMode = typeof window !== 'undefined' && window.location.hash.includes('figmacapture=');

  useEffect(() => {
    if (!up || captureMode) {
      queueMicrotask(() => setUptime(0));
      return;
    }
    const id = setInterval(() => setUptime(u => u + 1), 1000);
    return () => clearInterval(id);
  }, [up, captureMode]);

  const mm = String(Math.floor(uptime / 60)).padStart(2, '0');
  const ss = String(uptime % 60).padStart(2, '0');

  return (
    <div className="sbx-strip">
      <span className="grp">
        <Icon name="box" size={12} style={{ color: up ? 'var(--accent)' : 'var(--fg-ghost)' }} />
        <span className="k">{demo ? '演示环境' : '沙箱'}</span>
        <span className="v">{up ? '运行中' : '未启动'}</span>
      </span>
      {up && (
        <>
          {!captureMode && <span className="grp" style={{ marginLeft: 'auto' }}>
            <span className="k">会话时间</span><span className="v">{mm}:{ss}</span>
          </span>}
          <span className="live"><span className="d" />{running ? '执行中' : '空闲'}</span>
        </>
      )}
      {!up && <span className="grp" style={{ marginLeft: 'auto', color: 'var(--fg-ghost)' }}>空闲</span>}
    </div>
  );
}
