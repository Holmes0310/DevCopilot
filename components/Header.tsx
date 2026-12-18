'use client';

import { useEffect, useRef, useState } from 'react';
import Icon from './Icon';
import DevCopilotWorkbenchIcon from './DevCopilotWorkbenchIcon';
import type { ProviderName, MCPServerConfig, ApiKeys } from '@/lib/types';
import { isSafeSSEUrl, type MCPToolInfo, type MCPServerMeta } from '@/lib/mcp';

// Per-server tool fetch state: a tool list once loaded, or a status sentinel.
type ToolState = MCPToolInfo[] | 'loading' | 'error';

const PROVIDERS = [
  {
    id: 'deepseek' as ProviderName, label: 'DeepSeek', glyph: 'Ds',
    models: [
      { id: 'deepseek-flash', name: 'deepseek-flash', meta: '最新' },
      { id: 'deepseek-v4-pro', name: 'deepseek-v4-pro', meta: '推理' },
    ],
  },
  {
    id: 'qianfan' as ProviderName, label: '百度千帆', glyph: 'Qf',
    models: [
      { id: 'deepseek-r1-distill-qwen-32b', name: 'deepseek-r1-distill-qwen-32b', meta: '推理' },
      { id: 'ernie-4.5-turbo-128k', name: 'ernie-4.5-turbo-128k', meta: '文心' },
    ],
  },
  { id: 'qwen' as ProviderName, label: '通义千问', glyph: 'Qw', models: [
    { id: 'qwen-plus', name: 'qwen-plus', meta: '均衡' },
    { id: 'qwen-turbo', name: 'qwen-turbo', meta: '快速' },
  ] },
];

function useClickOutside(ref: React.RefObject<HTMLElement | null>, onClose: () => void) {
  useEffect(() => {
    function h(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    }
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, [ref, onClose]);
}

export function ProviderPicker({ provider, model, onChange, enabled, automatic = false, onAuto, disabled = false }: {
  provider: ProviderName; model: string;
  enabled: Record<ProviderName, boolean>;
  onChange: (p: ProviderName, m: string) => void;
  automatic?: boolean; onAuto?: () => void; disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useClickOutside(ref, () => setOpen(false));

  // If the currently-displayed selection belongs to a provider with no key, flag it on the
  // pill so the visitor isn't misled — the server would silently fall back to a configured
  // provider rather than run this model.
  const selectionEnabled = enabled[provider];

  return (
    <div className="provider-picker" style={{ position: 'relative' }} ref={ref}>
      <button
        type="button" disabled={disabled} aria-haspopup="menu" aria-expanded={open}
        className={`pill ${open ? 'active' : ''}`}
        onClick={() => setOpen(o => !o)}
        title={selectionEnabled ? undefined : `${model} 尚未配置密钥，请在“密钥”中添加，配置后即可使用此模型`}
        style={selectionEnabled ? undefined : { opacity: 0.55 }}
      >
        <span className="dot" style={{ background: selectionEnabled ? 'var(--accent)' : 'var(--fg-faint)' }} />
        <span style={{ color: 'var(--fg)' }}>{automatic ? 'Auto' : model}</span>
        <DevCopilotWorkbenchIcon name="Down" size={12} />
      </button>
      {open && !disabled && (
        <div className="menu" role="menu" aria-label="选择模型" style={{ minWidth: 264 }}>
          {onAuto && <button type="button" role="menuitemradio" aria-checked={automatic} className={`menu-item model-option ${automatic ? 'sel' : ''}`}
            onClick={() => { onAuto(); setOpen(false); }}>
            <span className="name">Auto</span><span className="meta">默认 deepseek-flash</span><span className="check"><Icon name="check" size={13} /></span>
          </button>}
          {PROVIDERS.map(p => {
            const on = enabled[p.id];
            return (
              <div key={p.id}>
                <div className="menu-label" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <span>{p.label}</span>
                  {!on && (
                    <span style={{ textTransform: 'none', letterSpacing: 0, fontSize: 9, color: 'var(--fg-faint)' }}>未配置密钥</span>
                  )}
                </div>
                {p.models.map(m => {
                  const sel = !automatic && provider === p.id && model === m.id;
                  return (
                    <button type="button" role="menuitemradio" aria-checked={sel} disabled={!on}
                      key={m.id}
                      className={`menu-item model-option ${sel ? 'sel' : ''} ${!on ? 'disabled' : ''}`}
                      onClick={on ? () => { onChange(p.id, m.id); setOpen(false); } : undefined}
                      title={on ? undefined : '请在“密钥”面板中添加对应密钥后使用此模型'}
                    >
                      <span className="lead" style={{ borderRadius: 5, background: 'var(--bg-3)', fontFamily: 'var(--mono)', fontSize: 10, fontWeight: 700, color: 'var(--fg-dim)' }}>
                        {p.glyph}
                      </span>
                      <span className="name">{m.name}</span>
                      <span className="meta">{on ? m.meta : '未配置密钥'}</span>
                      <span className="check"><Icon name="check" size={13} strokeWidth={2.4} /></span>
                    </button>
                  );
                })}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function McpMenu({ servers, envServers, onServersChange }: {
  servers: MCPServerConfig[];
  envServers: MCPServerMeta[];
  onServersChange: (s: MCPServerConfig[]) => void;
}) {
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<'list' | 'add'>('list');
  const [addType, setAddType] = useState<'linear' | 'custom'>('linear');
  const [apiKey, setApiKey] = useState('');
  const [customName, setCustomName] = useState('');
  const [customUrl, setCustomUrl] = useState('');
  const [customAuth, setCustomAuth] = useState('');
  const [err, setErr] = useState('');
  const [expanded, setExpanded] = useState<string | null>(null);
  const [toolState, setToolState] = useState<Record<string, ToolState>>({});
  const ref = useRef<HTMLDivElement>(null);

  useClickOutside(ref, () => setOpen(false));

  // Expand a server row and lazily fetch the tools it exposes (cached per server name).
  // Env servers carry no url/auth here — the route resolves their config server-side.
  async function toggleTools(s: { name: string; url?: string; auth?: string }) {
    const next = expanded === s.name ? null : s.name;
    setExpanded(next);
    if (next === null || toolState[s.name]) return;

    setToolState(prev => ({ ...prev, [s.name]: 'loading' }));
    try {
      const res = await fetch('/api/mcp/tools', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: s.name, url: s.url, auth: s.auth }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? '连接失败');
      setToolState(prev => ({ ...prev, [s.name]: data.tools as MCPToolInfo[] }));
    } catch {
      setToolState(prev => ({ ...prev, [s.name]: 'error' }));
    }
  }

  useEffect(() => {
    if (!open) {
      queueMicrotask(() => {
        setView('list');
        setApiKey('');
        setCustomName('');
        setCustomUrl('');
        setCustomAuth('');
        setAddType('linear');
        setErr('');
        setExpanded(null);
      });
    }
  }, [open]);

  // A name is taken if a user server or an env-configured server already uses it.
  const nameTaken = (name: string) =>
    servers.some(s => s.name === name) || envServers.some(e => e.name === name);

  function handleConnect() {
    setErr('');
    if (addType === 'linear') {
      const key = apiKey.trim();
      if (!key) { setErr('请输入 API 密钥'); return; }
      const name = 'linear';
      if (nameTaken(name)) {
        setErr('Linear 已连接');
        return;
      }
      onServersChange([...servers, {
        name,
        url: 'https://mcp.linear.app/mcp', // Streamable HTTP; the legacy /sse endpoint was shut off after 2026-04-08
        auth: `Bearer ${key}`,
        description: '事项、项目、团队',
      }]);
    } else {
      const name = customName.trim();
      const url = customUrl.trim();
      if (!name) { setErr('请输入名称'); return; }
      if (!url) { setErr('请输入 URL'); return; }
      // #4 — Validate scheme and block internal/metadata hosts (SSRF prevention).
      if (!isSafeSSEUrl(url)) {
        setErr('URL 必须是公开的 https:// 或 http:// 地址');
        return;
      }
      if (nameTaken(name)) {
        setErr(`“${name}” 已连接`);
        return;
      }
      onServersChange([...servers, {
        name,
        url,
        auth: customAuth.trim() || undefined,
        description: '',
      }]);
    }
    // #8 — Reset form fields immediately so they don't linger if the user reopens
    // the add view without closing the menu first.
    setView('list');
    setApiKey('');
    setCustomName('');
    setCustomUrl('');
    setCustomAuth('');
  }

  function handleRemove(name: string) {
    onServersChange(servers.filter(s => s.name !== name));
    if (expanded === name) setExpanded(null);
    // Drop cached tools so a future reconnect re-introspects with fresh credentials.
    setToolState(prev => {
      const rest = { ...prev };
      delete rest[name];
      return rest;
    });
  }

  // Env servers win on name collisions (mirrors the agent route's dedupe), so drop any
  // user entry that shadows one. Env rows render first and are read-only.
  const userServers = servers.filter(s => !envServers.some(e => e.name === s.name));
  const count = envServers.length + userServers.length;

  // The expandable tool list, shared by env and user rows.
  function toolsPanel(name: string) {
    const tools = toolState[name];
    if (expanded !== name) return null;
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 3, padding: '2px 9px 8px 30px' }}>
        {tools === 'loading' && (
          <span style={{ fontFamily: 'var(--mono)', fontSize: 11, color: 'var(--fg-faint)' }}>正在加载工具…</span>
        )}
        {tools === 'error' && (
          <span style={{ fontFamily: 'var(--mono)', fontSize: 11, color: 'var(--red, #f87171)' }}>工具加载失败</span>
        )}
        {Array.isArray(tools) && tools.length === 0 && (
          <span style={{ fontFamily: 'var(--mono)', fontSize: 11, color: 'var(--fg-faint)' }}>没有可用工具</span>
        )}
        {Array.isArray(tools) && tools.map(t => (
          <span
            key={t.name}
            title={t.description}
            style={{ fontFamily: 'var(--mono)', fontSize: 11, color: 'var(--fg-dim)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}
          >
            {t.name}
          </span>
        ))}
      </div>
    );
  }

  // A connected-server row. `env` rows show an "env" badge and omit the disconnect button.
  function serverRow(s: { name: string; description?: string; url?: string; auth?: string }, env: boolean) {
    const isOpen = expanded === s.name;
    return (
      <div key={s.name}>
        <div
          className="menu-item"
          style={{ alignItems: 'flex-start', cursor: 'pointer' }}
          onClick={() => toggleTools(s)}
              title="查看工具"
        >
          <span className="lead" style={{ marginTop: 3 }}>
            <span style={{ width: 7, height: 7, borderRadius: '50%', background: 'var(--green)', boxShadow: '0 0 6px var(--green)', display: 'block' }} />
          </span>
          <span style={{ display: 'flex', flexDirection: 'column', gap: 2, flex: 1, minWidth: 0 }}>
            <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <span style={{ fontFamily: 'var(--mono)', fontSize: 12.5, color: 'var(--fg)' }}>{s.name}</span>
              {env && (
                <span style={{ fontFamily: 'var(--mono)', fontSize: 9, letterSpacing: 0.6, textTransform: 'uppercase', color: 'var(--fg-faint)', border: '1px solid var(--line)', borderRadius: 3, padding: '0 4px', lineHeight: '14px' }}>
                  环境变量
                </span>
              )}
              <Icon name="chevron" size={11} style={{ transform: isOpen ? 'rotate(90deg)' : 'none', opacity: 0.4, transition: 'transform .12s' }} />
            </span>
            {s.description && <span style={{ fontSize: 11, color: 'var(--fg-faint)' }}>{s.description}</span>}
          </span>
          {!env && (
            <button
              onClick={e => { e.stopPropagation(); handleRemove(s.name); }}
              title="断开连接"
              style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 2, color: 'var(--fg-ghost)', marginTop: 1, borderRadius: 3, lineHeight: 1, transition: 'color .12s' }}
              onMouseEnter={e => (e.currentTarget.style.color = 'var(--fg-dim)')}
              onMouseLeave={e => (e.currentTarget.style.color = 'var(--fg-ghost)')}
            >
              <Icon name="x" size={13} />
            </button>
          )}
        </div>
        {toolsPanel(s.name)}
      </div>
    );
  }

  return (
    <div style={{ position: 'relative' }} ref={ref}>
      <button className={`pill ${open ? 'active' : ''}`} onClick={() => setOpen(o => !o)}>
        <Icon name="server" size={13} />
        <span>MCP</span>
        <span style={{ color: count > 0 ? 'var(--accent-bright)' : 'var(--fg-faint)', fontSize: 11 }}>{count}</span>
      </button>

      {open && view === 'list' && (
        <div className="menu" style={{ minWidth: 290 }}>
          <div className="menu-label">MCP 服务 · 已连接 {count} 个</div>

          {count === 0 ? (
            <div className="menu-item" style={{ pointerEvents: 'none', padding: '10px 9px' }}>
              <span style={{ fontSize: 12, color: 'var(--fg-faint)' }}>暂未连接服务</span>
            </div>
          ) : (
            <>
              {envServers.map(s => serverRow(s, true))}
              {userServers.map(s => serverRow(s, false))}
            </>
          )}

          <div className="menu-sep" />
          <div className="menu-item" onClick={() => setView('add')}>
            <span className="lead"><Icon name="plus" size={14} /></span>
            <span style={{ fontFamily: 'var(--mono)', fontSize: 12.5 }}>添加服务</span>
          </div>
        </div>
      )}

      {open && view === 'add' && (
        <div className="menu" style={{ minWidth: 290, padding: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
            <button
              onClick={() => setView('list')}
              style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 2, color: 'var(--fg-faint)', borderRadius: 3, lineHeight: 1 }}
            >
              <Icon name="chevron" size={13} style={{ transform: 'rotate(180deg)' }} />
            </button>
            <span className="menu-label" style={{ padding: 0, margin: 0 }}>添加 MCP 服务</span>
          </div>

          {/* Server type tabs */}
          <div style={{ display: 'flex', gap: 6, marginBottom: 12 }}>
            <button className={`mcp-tab ${addType === 'linear' ? 'active' : ''}`}
              onClick={() => { setAddType('linear'); setErr(''); }}>
              Linear
            </button>
            <button className={`mcp-tab ${addType === 'custom' ? 'active' : ''}`}
              onClick={() => { setAddType('custom'); setErr(''); }}>
              自定义
            </button>
          </div>

          {addType === 'linear' ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <label style={{ fontFamily: 'var(--mono)', fontSize: 10, letterSpacing: 1.2, textTransform: 'uppercase', color: 'var(--fg-faint)' }}>
                Linear API 密钥
              </label>
              <input
                className="mcp-input"
                type="password"
                placeholder="lin_api_..."
                value={apiKey}
                onChange={e => { setApiKey(e.target.value); setErr(''); }}
                onKeyDown={e => e.key === 'Enter' && handleConnect()}
                autoFocus
              />
              <span style={{ fontFamily: 'var(--mono)', fontSize: 10, color: 'var(--fg-faint)', lineHeight: 1.5 }}>
                设置 → API → 个人 API 密钥
              </span>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                <label style={{ fontFamily: 'var(--mono)', fontSize: 10, letterSpacing: 1.2, textTransform: 'uppercase', color: 'var(--fg-faint)' }}>名称</label>
                <input className="mcp-input" placeholder="输入服务名称" value={customName}
                  onChange={e => { setCustomName(e.target.value); setErr(''); }} autoFocus />
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                <label style={{ fontFamily: 'var(--mono)', fontSize: 10, letterSpacing: 1.2, textTransform: 'uppercase', color: 'var(--fg-faint)' }}>服务 URL</label>
                <input className="mcp-input" placeholder="https://…/mcp" value={customUrl}
                  onChange={e => { setCustomUrl(e.target.value); setErr(''); }} />
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                <label style={{ fontFamily: 'var(--mono)', fontSize: 10, letterSpacing: 1.2, textTransform: 'uppercase', color: 'var(--fg-faint)' }}>认证请求头 <span style={{ opacity: 0.5 }}>（可选）</span></label>
                <input className="mcp-input" placeholder="Bearer …" value={customAuth}
                  onChange={e => { setCustomAuth(e.target.value); setErr(''); }}
                  onKeyDown={e => e.key === 'Enter' && handleConnect()} />
              </div>
            </div>
          )}

          {/* nosemgrep: llm-xss-unescaped-output — {err} renders as a text node; React auto-escapes JSX interpolations, no dangerouslySetInnerHTML */}
          {err && (
            <div style={{ marginTop: 8, fontFamily: 'var(--mono)', fontSize: 11, color: 'var(--red, #f87171)' }}>{err}</div>
          )}

          <div style={{ display: 'flex', gap: 7, marginTop: 12 }}>
            <button className="pill" style={{ flex: 1, justifyContent: 'center' }} onClick={() => setView('list')}>
              取消
            </button>
            <button
              className="pill"
              style={{ flex: 1, justifyContent: 'center', background: 'var(--accent)', borderColor: 'var(--accent)', color: '#fff' }}
              onClick={handleConnect}
            >
              连接
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

const KEY_FIELDS: { id: keyof ApiKeys; label: string; placeholder: string; help: string }[] = [
  { id: 'e2b', label: 'E2B', placeholder: 'e2b_…', help: '必填 · e2b.dev' },
  { id: 'deepseek', label: 'DeepSeek', placeholder: 'sk-…', help: 'DeepSeek' },
  { id: 'qwen', label: '通义千问', placeholder: 'sk-…', help: '阿里云百炼' },
  { id: 'qianfan', label: '百度千帆', placeholder: 'bce-v3/…', help: '文心 / 托管模型' },
];

// Bring-your-own-key panel. Keys live only in the visitor's browser (localStorage) and are
// sent with each request so a public deployment runs on the visitor's own accounts.
function KeysMenu({ apiKeys, onKeysChange, dockerMode }: { apiKeys: ApiKeys; onKeysChange: (k: ApiKeys) => void; dockerMode: boolean }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useClickOutside(ref, () => setOpen(false));
  const [draft, setDraft] = useState<ApiKeys>(apiKeys);
  useEffect(() => {
    if (open) queueMicrotask(() => setDraft(apiKeys));
  }, [open, apiKeys]);

  const fields = KEY_FIELDS.filter(f => !dockerMode || f.id !== 'e2b');
  const count = fields.filter(f => (apiKeys[f.id] ?? '').trim()).length;

  function save() {
    const cleaned: ApiKeys = {};
    for (const f of KEY_FIELDS) {
      const v = (draft[f.id] ?? '').trim();
      if (v) cleaned[f.id] = v;
    }
    onKeysChange(cleaned);
    setOpen(false);
  }
  function clearAll() { setDraft({}); onKeysChange({}); setOpen(false); }

  return (
    <div style={{ position: 'relative' }} ref={ref}>
      <button className={`pill ${open ? 'active' : ''}`} onClick={() => setOpen(o => !o)} title="API 密钥仅保存在当前浏览器">
        <Icon name="key" size={13} />
        <span>密钥</span>
        <span style={{ color: count > 0 ? 'var(--accent-bright)' : 'var(--fg-faint)', fontSize: 11 }}>{count}</span>
      </button>

      {open && (
        <div className="menu" style={{ minWidth: 300, padding: 10 }}>
          <div className="menu-label" style={{ padding: '0 0 4px' }}>你的 API 密钥</div>
          <p style={{ fontSize: 11, lineHeight: 1.5, color: 'var(--fg-faint)', margin: '0 0 10px' }}>
            密钥只保存在当前浏览器，并随请求发送到你的模型与沙箱账户，服务端不会保存或记录。
          </p>
          {fields.map(f => (
            <div key={f.id} style={{ marginBottom: 8 }}>
              <label style={{ display: 'flex', justifyContent: 'space-between', fontFamily: 'var(--mono)', fontSize: 10, letterSpacing: 0.4, textTransform: 'uppercase', color: 'var(--fg-faint)', marginBottom: 3 }}>
                <span>{f.label}</span><span style={{ textTransform: 'none', letterSpacing: 0 }}>{f.help}</span>
              </label>
              <input
                className="mcp-input"
                type="password"
                autoComplete="off"
                spellCheck={false}
                placeholder={f.placeholder}
                value={draft[f.id] ?? ''}
                onChange={e => setDraft(d => ({ ...d, [f.id]: e.target.value }))}
              />
            </div>
          ))}
          <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
            <button className="btn" style={{ height: 32, flex: 1 }} onClick={save}>保存</button>
            <button className="btn ghost" style={{ height: 32 }} onClick={clearAll} disabled={count === 0}>清空</button>
          </div>
        </div>
      )}
    </div>
  );
}

interface HeaderProps {
  title: string;
  running: boolean;
  mcpServers: MCPServerConfig[];
  envServers: MCPServerMeta[];
  onMCPChange: (servers: MCPServerConfig[]) => void;
  apiKeys: ApiKeys;
  onKeysChange: (keys: ApiKeys) => void;
  dockerMode?: boolean;
  onOpenNavigation?: () => void;
}

export default function Header({ title, running, mcpServers, envServers, onMCPChange, apiKeys, onKeysChange, dockerMode = true, onOpenNavigation }: HeaderProps) {
  return (
    <header className="conversation-toolbar">
      <button type="button" className="icon-btn task-navigation-toggle" onClick={onOpenNavigation} aria-label="打开导航"><DevCopilotWorkbenchIcon name="ViewLeft_line" /></button>
      <span className="conversation-task-icon"><DevCopilotWorkbenchIcon name="cloud" /></span>
      <span className="conversation-title" title={title}>{title}</span>
      <span className={`conversation-status${running ? ' running' : ''}`} title={running ? '正在执行任务' : '就绪'} aria-label={running ? '正在执行任务' : '就绪'} />
      <div className="conversation-toolbar-actions">
        <KeysMenu apiKeys={apiKeys} onKeysChange={onKeysChange} dockerMode={dockerMode} />
        <McpMenu servers={mcpServers} envServers={envServers} onServersChange={onMCPChange} />
      </div>
    </header>
  );
}
