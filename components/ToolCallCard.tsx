'use client';

import { memo, useState } from 'react';
import type { DynamicToolUIPart } from 'ai';
import Icon from './Icon';
import ApprovalCard from './ApprovalCard';
import DevCopilotWorkbenchIcon from './DevCopilotWorkbenchIcon';

// Sanitize untrusted output strings before rendering.
// React auto-escapes JSX text nodes, but explicit sanitization provides
// defense-in-depth and satisfies static analysis tools.
function safeText(value: unknown, fallback = '发生错误'): string {
  return String(value ?? fallback).slice(0, 500).replace(/[<>&"]/g, '');
}

// Only allow https:// URLs from tool output — rejects javascript: and other schemes.
function safeUrl(value: unknown): string | null {
  const s = String(value ?? '').trim();
  return s.startsWith('https://') || /^\/api\/sandbox-preview\/[a-f0-9]{32}\/(3000|5173|8000|8080)\/$/.test(s) ? s : null;
}

const TOOL_LABELS: Record<string, string> = {
  clone_repo: '克隆仓库', list_files: '浏览文件', read_file: '读取文件',
  write_file: '写入文件', apply_edit: '应用修改', apply_edit_smart: '智能修改',
  run_command: '执行命令', expose_port: '开放预览端口', update_plan: '更新计划',
  run_playwright_test: '运行浏览器测试',
};

type ToolState = 'running' | 'done' | 'error';
type IO = Record<string, unknown>;

interface ToolEntry {
  toolName: string;
  state: ToolState;
  input: IO;
  output: IO | null;
}

function partToEntry(part: DynamicToolUIPart): ToolEntry {
  const output = part.state === 'output-available' ? part.output as IO : null;
  const failed = output?.ok === false || Boolean(output?.error)
    || (typeof output?.exitCode === 'number' && output.exitCode !== 0);
  return {
    toolName: part.toolName,
    state: part.state === 'output-available' ? failed ? 'error' : 'done'
         : part.state === 'output-error' ? 'error'
         : 'running',
    input: (part.input as IO) ?? {},
    output,
  };
}

interface ToolCallCardProps {
  part: DynamicToolUIPart;
  // Present for request_approval cards the user can still act on: sends the chosen option
  // back as the next message. Omitted (or interactive=false) for past/streaming cards.
  onRespond?: (text: string) => void;
  interactive?: boolean;
  approvalAnswer?: string;
}

const ToolCallCard = memo(function ToolCallCard({ part, onRespond, interactive, approvalAnswer }: ToolCallCardProps) {
  const entry = partToEntry(part);
  const running = entry.state === 'running';
  const err = entry.state === 'error';
  const defaultOpen = ['run_command', 'apply_edit', 'apply_edit_smart', 'clone_repo', 'update_plan', 'request_approval'].includes(entry.toolName);
  const [open, setOpen] = useState(defaultOpen);

  if (entry.toolName === 'request_approval') {
    const options = (Array.isArray(entry.input.options) ? entry.input.options : [])
      .filter((option): option is string => typeof option === 'string' && Boolean(option.trim()));
    return <ApprovalCard key={part.toolCallId} summary={typeof entry.input.summary === 'string' ? entry.input.summary : ''}
      options={options} running={running} errored={err} interactive={Boolean(interactive)}
      answer={approvalAnswer} onRespond={onRespond} />;
  }

  const argLabel = (() => {
    const i = entry.input;
    if (entry.toolName === 'run_command') return String(i.cmd ?? '');
    if (entry.toolName === 'expose_port') return ':' + String(i.port ?? '');
    if (entry.toolName === 'update_plan') {
      const n = Array.isArray(i.steps) ? i.steps.length : 0;
      return `${n} 个步骤`;
    }
    return String(i.path ?? i.repo ?? '');
  })();

  return (
    <div className={`tc process-tool core-toolcall-base-card enter ${running ? 'running' : ''}`}>
      <button className="tc-head" onClick={() => setOpen(o => !o)}>
        <span className="tc-status">
          {running ? <span className="spin" />
            : err ? <span className="err"><Icon name="x" size={13} /></span>
            : <span className="ok"><Icon name="check" size={13} strokeWidth={2.4} /></span>}
        </span>
        <span className="tc-icon">
          {entry.toolName === 'run_command' ? <DevCopilotWorkbenchIcon name="terminal" />
            : <DevCopilotWorkbenchIcon name={entry.toolName === 'update_plan' ? 'numbered-list' : entry.toolName === 'expose_port' ? 'Browser' : 'File'} />}
        </span>
        <span className="tc-name" title={entry.toolName}>{entry.toolName === 'run_command' ? running ? '命令执行中' : err ? '命令执行失败' : '命令已执行' : TOOL_LABELS[entry.toolName] ?? entry.toolName}</span>
        <span className="tc-arg" title={argLabel}>{argLabel}</span>

        <span className="tc-meta">
          {running && <span style={{ color: 'var(--accent)' }}>执行中…</span>}
          <span className={`tc-chev ${open ? 'open' : ''}`}><Icon name="chevron" size={13} /></span>
        </span>
      </button>
      {entry.toolName === 'run_command' && <button type="button" className="process-copy" aria-label="复制命令" title="复制命令" onClick={event => {
        const button = event.currentTarget;
        void navigator.clipboard.writeText(String(entry.input.cmd ?? '')).then(() => { button.title = '已复制'; }).catch(() => { button.title = '复制失败，请选中命令复制'; });
      }}><DevCopilotWorkbenchIcon name="Copy" /></button>}
      {open && <div className="core-toolcall-base-card__body-row"><div className="core-toolcall-base-card__connector core-toolcall-base-card__connector--visible" /><div className="core-toolcall-base-card__body"><div className="tc-body"><ToolBody entry={entry} running={running} /></div></div></div>}
    </div>
  );
}, (previous, next) => {
  const a = previous.part, b = next.part;
  return previous.onRespond === next.onRespond && previous.interactive === next.interactive && previous.approvalAnswer === next.approvalAnswer
    && a.toolCallId === b.toolCallId && a.toolName === b.toolName && a.state === b.state
    && ((a.state === 'output-available' || a.state === 'output-error') || a === b);
});
export default ToolCallCard;


function ToolBody({ entry, running }: { entry: ToolEntry; running: boolean }) {
  const { toolName, input, output } = entry;

  if (toolName === 'update_plan') {
    const steps = (Array.isArray(input.steps) ? input.steps : []) as { title?: unknown; status?: unknown }[];
    return (
      <div className="tc-plan">
        {steps.map((s, i) => {
          const status = String(s.status ?? 'pending');
          return (
            <div key={i} className={`tc-plan-row ${status}`}>
              <span className="tc-plan-mark">
                {status === 'done' ? '✓' : status === 'in_progress' ? '▸' : '○'}
              </span>
              <span className="tc-plan-text">{safeText(s.title, '')}</span>
            </div>
          );
        })}
      </div>
    );
  }

  if (toolName === 'run_command') {
    const stdout = String(output?.stdout ?? '');
    const stderr = String(output?.stderr ?? '');
    const exitCode = output?.exitCode as number | undefined;
    const bg = input.background as boolean | undefined;
    return (
      <div className="term">
        <div className="term-cmd">
          <span className="pr">$</span>
          <span className="term-command-text">{String(input.cmd ?? '')}</span>
          {bg && <span className="bg-tag">后台运行</span>}
        </div>
        {running ? (
          <div className="term-out" style={{ color: 'var(--fg-faint)' }}>
            <span className="cursor-blink" />
          </div>
        ) : (
          <>
            {stdout && <div className="term-out">{stdout}</div>}
            {stderr && <div className="term-out" style={{ color: 'var(--red)' }}>{stderr}</div>}
            {exitCode === null ? (
              <div className="term-exit ok">▸ 正在后台运行</div>
            ) : exitCode !== undefined && (
              <div className={`term-exit ${exitCode === 0 ? 'ok' : 'err'}`}>
                {exitCode === 0 ? '✓' : '✗'} 退出码 {exitCode}
              </div>
            )}
          </>
        )}
      </div>
    );
  }

  if (toolName === 'read_file') {
    if (running) return <div className="fileblock"><pre style={{ color: 'var(--fg-faint)' }}>正在读取 {String(input.path)}…</pre></div>;
    const content = String(output?.content ?? '');
    const lines = content.split('\n');
    return (
      <div className="fileblock">
        <pre>{lines.map((l, i) => (
          <div key={i}><span className="codeline-no">{String(i + 1).padStart(3, ' ')}  </span>{l}</div>
        ))}</pre>
      </div>
    );
  }

  if (toolName === 'write_file') {
    if (running) return <div className="written" style={{ color: 'var(--fg-faint)' }}>正在写入…<span className="cursor-blink" /></div>;
    return (
      <>
        <div className="diff-file">
          <Icon name="file" size={13} />{String(input.path ?? '')}
          <span className="stat"><span className="add">+{String(output?.bytes ?? '')}b</span></span>
        </div>
        <div className="written"><Icon name="check" size={13} strokeWidth={2.4} />已写入 {String(output?.bytes ?? '')} 字节</div>
      </>
    );
  }

  if (toolName === 'apply_edit') {
    if (running) return <div className="written" style={{ color: 'var(--fg-faint)' }}>正在应用修改…<span className="cursor-blink" /></div>;
    if (output?.ok === false) return <div className="written" style={{ color: 'var(--red)' }}>{safeText(output.error)}</div>;
    const search = String(input.search ?? '');
    const replace = String(input.replace ?? '');
    const searchLines = search.split('\n');
    const replaceLines = replace.split('\n');
    return (
      <>
        <div className="diff-file">
          <Icon name="fileEdit" size={13} />{String(input.path ?? '')}
          <span className="stat">
            <span className="add">+{replaceLines.length}</span>
            <span className="del">−{searchLines.length}</span>
          </span>
        </div>
        <div className="diff" style={{ maxHeight: 320, overflowY: 'auto' }}>
          {searchLines.map((l, i) => (
            <div key={`d${i}`} className="ln del">
              <span className="sign">-</span>
              <span className="txt">{l || ' '}</span>
            </div>
          ))}
          {replaceLines.map((l, i) => (
            <div key={`a${i}`} className="ln add">
              <span className="sign">+</span>
              <span className="txt">{l || ' '}</span>
            </div>
          ))}
        </div>
      </>
    );
  }

  if (toolName === 'apply_edit_smart') {
    if (running) {
      return (
        <div className="written" style={{ color: 'var(--fg-faint)' }}>
          正在智能应用修改…<span className="cursor-blink" />
        </div>
      );
    }
    // Check state explicitly — output is null for error/pending states.
    const ok = entry.state === 'done' && output?.ok !== false;
    const model = output?.model ? String(output.model) : null;
    const updatedLines = typeof output?.updatedLines === 'number' ? output.updatedLines : null;
    const noChange = Boolean(output?.noChange);
    return (
      <>
        <div className="diff-file">
          <Icon name="fileEdit" size={13} />{String(input.path ?? '')}
          {ok && updatedLines !== null && (
            <span className="stat"><span className="add">{updatedLines} 行</span></span>
          )}
          {model && <span style={{ marginLeft: 'auto', fontFamily: 'var(--mono)', fontSize: 10, color: 'var(--fg-faint)' }}>使用 {model}</span>}
        </div>
        {ok ? (
          <div className="written">
            <Icon name="check" size={13} strokeWidth={2.4} />
            {noChange ? '无需修改' : `已应用 · ${updatedLines ?? '?'} 行`}
          </div>
        ) : (
          <div className="written" style={{ color: 'var(--red)' }}>{safeText(output?.error)}</div>
        )}
      </>
    );
  }

  if (toolName === 'list_files') {
    if (running) return <div className="filelist" style={{ color: 'var(--fg-faint)' }}>正在扫描…</div>;
    const entries = (output?.entries as string[]) ?? [];
    return (
      <div className="filelist">
        {entries.map((e, i) => (
          <div key={i}>
            <span className={e.endsWith('/') ? 'd' : 'f'}>
              {e.endsWith('/') ? '▸ ' : '  '}{e}
            </span>
          </div>
        ))}
      </div>
    );
  }

  if (toolName === 'expose_port') {
    if (running) return <div className="expose" style={{ color: 'var(--fg-faint)' }}>正在开放端口 {String(input.port)}…</div>;
    return (
      <div className="expose">
        <span className="port-badge">:{String(input.port ?? '')}</span>
        {safeUrl(output?.url) ? (
          <a href={safeUrl(output?.url)!} target="_blank" rel="noopener noreferrer">
            {safeUrl(output?.url)}<Icon name="external" size={12} />
          </a>
        ) : (
          <span style={{ color: 'var(--red)' }}>预览地址无效</span>
        )}
      </div>
    );
  }

  return null;
}
