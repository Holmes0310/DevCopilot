'use client';

import ScrollToLatest from '@/components/ScrollToLatest';
import ArtifactLibrary from '@/components/ArtifactLibrary';
import { collectTaskArtifacts, type TaskArtifact } from '@/lib/task-artifacts';


import { useChat } from '@ai-sdk/react';
import { DefaultChatTransport } from 'ai';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { UIMessage } from 'ai';
import Header, { ProviderPicker } from '@/components/Header';
import AgentLog from '@/components/AgentLog';
import Composer from '@/components/Composer';
import HomeLanding from '@/components/HomeLanding';
import Workspace from '@/components/Workspace';
import ResizableWorkbench from '@/components/ResizableWorkbench';
import TaskSidebar, { type TaskListItem } from '@/components/TaskSidebar';
import TaskStageBar from '@/components/TaskStageBar';
import DemoWorkbench from '@/components/DemoWorkbench';
import type { ProviderName, MCPServerConfig, PlanStep, ApiKeys } from '@/lib/types';
import type { ExecutionMode, TaskAttachment } from '@/lib/task-input';
import { prepareTaskInput } from '@/lib/prepare-task-input';
import type { RequirementSummary } from '@/lib/demo-flow';
import { supportedKeys } from '@/lib/providers';
import type { MCPServerMeta } from '@/lib/mcp';
import { completedFiles } from '@/lib/completed-files';
import { finishMessageTiming } from '@/lib/message-timing';
import { loadTaskHistory, saveTaskHistory, deleteTaskHistory, restoreMessages, taskTitle, type TaskSnapshot } from '@/lib/task-history';

import { createClientId } from '@/lib/client-id';

function newSessionId() { return createClientId(); }

// AI SDK v6 sends tool parts in two possible formats:
//   DynamicToolUIPart — type: 'dynamic-tool', toolName field
//   Static ToolUIPart — type: 'tool-{toolName}' (no separate toolName field)
// Both must be handled.

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function getToolName(part: any): string | null {
  if (part.type === 'dynamic-tool') return part.toolName ?? null;
  if (typeof part.type === 'string' && part.type.startsWith('tool-')) return part.type.slice(5);
  return null;
}
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function getToolOutput(part: any): Record<string, unknown> | null {
  if (part.state !== 'output-available') return null;
  return part.output as Record<string, unknown> ?? null;
}

function usePreviewUrl(messages: UIMessage[]): string | null {
  for (let i = messages.length - 1; i >= 0; i--) {
    for (const part of messages[i].parts ?? []) {
      if (getToolName(part) === 'expose_port') {
        const out = getToolOutput(part);
        if (out?.url) return out.url as string;
      }
    }
  }
  return null;
}

function usePlaywrightVideoUrl(messages: UIMessage[]): string | null {
  for (let i = messages.length - 1; i >= 0; i--) {
    for (const part of messages[i].parts ?? []) {
      if (getToolName(part) === 'run_playwright_test') {
        const out = getToolOutput(part);
        if (typeof out?.videoUrl === 'string') return out.videoUrl;
      }
    }
  }
  return null;
}

function usePlan(messages: UIMessage[]): PlanStep[] {
  // The latest update_plan call wins — each call replaces the whole plan.
  for (let i = messages.length - 1; i >= 0; i--) {
    const parts = messages[i].parts ?? [];
    for (let j = parts.length - 1; j >= 0; j--) {
      if (getToolName(parts[j]) === 'update_plan') {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const input = (parts[j] as any).input as { steps?: PlanStep[] } | undefined;
        if (input?.steps?.length) return input.steps;
      }
    }
  }
  return [];
}

function useSandboxUp(messages: UIMessage[]): boolean {
  return messages.some(m =>
    m.role === 'assistant' && m.parts?.some(p => getToolName(p) !== null)
  );
}

function normalizeRepoUrl(repo: string): string {
  const trimmed = repo.trim();
  if (!trimmed) return trimmed;
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) return trimmed;
  if (trimmed.includes('/')) {
    return trimmed.includes('.') ? `https://${trimmed}` : `https://github.com/${trimmed}`;
  }
  return trimmed;
}

export default function Page() {
  const [sessionId, setSessionId] = useState(newSessionId);
  const [workspaceKey, setWorkspaceKey] = useState(0);
  const [provider, setProvider] = useState<ProviderName>('deepseek');
  const [model, setModel] = useState('deepseek-flash');
  const [automaticModel, setAutomaticModel] = useState(true);
  const [repo, setRepo] = useState('');
  const [task, setTask] = useState('');
  const [attachments, setAttachments] = useState<TaskAttachment[]>([]);
  const [preparingImages, setPreparingImages] = useState(false);
  const [imageError, setImageError] = useState('');
  const recognitionController = useRef<AbortController | null>(null);
  const [executionMode, setExecutionMode] = useState<ExecutionMode>('real');
  const [demoInput, setDemoInput] = useState<{ text: string; attachments: TaskAttachment[] }>();
  const [showHome, setShowHome] = useState(true);
  const [artifactsOpen, setArtifactsOpen] = useState(false);
  const [artifactHistory, setArtifactHistory] = useState<TaskSnapshot[]>([]);
  const [openArtifact, setOpenArtifact] = useState<TaskArtifact | null>(null);
  const homeSubmission = useRef<{ sessionId: string; text: string; attachments: TaskAttachment[] } | null>(null);
  const [handoffPreviewUrl, setHandoffPreviewUrl] = useState<string | null>(null);
  const [navigationOpen, setNavigationOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  useEffect(() => {
    try { if (localStorage.getItem('devcopilot:sidebar-collapsed') === 'true') queueMicrotask(() => setSidebarCollapsed(true)); } catch {}
  }, []);
  function toggleSidebar() {
    setSidebarCollapsed(value => {
      try { localStorage.setItem('devcopilot:sidebar-collapsed', String(!value)); } catch {}
      return !value;
    });
  }
  const [taskEntries, setTaskEntries] = useState<TaskListItem[]>([]);
  const [historyReady, setHistoryReady] = useState(false);
  const [historyError, setHistoryError] = useState('');
  const [runStartedAt, setRunStartedAt] = useState<number | null>(null);
  const pendingRun = useRef<{ sessionId: string; startedAt: number } | null>(null);
  const pendingHistory = useRef(new Map<string, TaskSnapshot>());
  const historyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const snapshots = useRef(new Map<string, TaskSnapshot>());
  // #6 — Start with [] on both server and client to avoid SSR/client hydration mismatch.
  // Load from localStorage in a useEffect (client-only) after first render.
  const [mcpServers, setMCPServers] = useState<MCPServerConfig[]>([]);
  // Servers configured via env vars (e.g. LINEAR_API_KEY) — read-only, credential lives
  // server-side. Surfaced so the user can see/inspect them but not edit or disconnect them.
  const [envServers, setEnvServers] = useState<MCPServerMeta[]>([]);
  // BYOK: the visitor's own API keys, entered in the UI. Empty on the server and on first
  // render to avoid hydration mismatch; loaded from localStorage in a client-only effect.
  const [apiKeys, setApiKeys] = useState<ApiKeys>({});
  const logRef = useRef<HTMLDivElement>(null);
  const followLog = useRef(true);

  // Refs for per-call body — avoids stale closure and JSON.stringify getter issues.
  const sessionIdRef = useRef(sessionId);
  const providerRef = useRef(provider);
  const modelRef = useRef(model);
  const mcpServersRef = useRef(mcpServers);
  const apiKeysRef = useRef(apiKeys);
  useEffect(() => { sessionIdRef.current = sessionId; }, [sessionId]);
  useEffect(() => { providerRef.current = provider; }, [provider]);
  useEffect(() => { modelRef.current = model; }, [model]);
  useEffect(() => { mcpServersRef.current = mcpServers; }, [mcpServers]);
  useEffect(() => { apiKeysRef.current = apiKeys; }, [apiKeys]);

  useEffect(() => {
    try {
      // Server metadata (name/url/description) persists across sessions.
      // Auth tokens (Bearer keys) are session-only — not written to localStorage.
      const bases = JSON.parse(localStorage.getItem('mcpServers') ?? '[]');
      const authMap: Record<string, string> = JSON.parse(sessionStorage.getItem('mcpAuth') ?? '{}');
      if (Array.isArray(bases)) {
        const restored = bases.map((s: MCPServerConfig) => ({
          ...s,
          auth: typeof authMap[s.name] === 'string' ? authMap[s.name] : undefined,
        }));
        queueMicrotask(() => setMCPServers(restored));
      }
    } catch {}
  }, []);

  useEffect(() => {
    fetch('/api/mcp')
      .then(r => r.json())
      .then(d => { if (Array.isArray(d?.servers)) setEnvServers(d.servers); })
      .catch(() => {});
  }, []);

  // Load BYOK keys from localStorage (client-only). They never leave the browser except
  // as request bodies to this app's own API routes, which use them per-request.
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('apiKeys') ?? '{}');
      if (saved && typeof saved === 'object') {
        const cleaned = supportedKeys(saved);
        localStorage.setItem('apiKeys', JSON.stringify(cleaned));
        queueMicrotask(() => setApiKeys(cleaned));
      }
    } catch {}
  }, []);

  // Does THIS deployment run on its own server keys? If not (public BYOK deploy), and the
  // visitor hasn't supplied keys, the empty state nudges them to add their own.
  const [runtime, setRuntime] = useState({ backend: 'docker', ready: false, message: '正在检查 Docker 运行环境…', desktop: false });
  // Which providers the SERVER has an env key for (client uses this + BYOK keys to decide
  // which models the picker enables). All-false on first render; real values arrive from
  // /api/config. Starting false matches an unconfigured-by-default public deploy, so the
  // picker only enables a provider once it has proof of a key.
  const [serverProviders, setServerProviders] = useState<Record<ProviderName, boolean>>({
    deepseek: false, qianfan: false, qwen: false,
  });
  useEffect(() => {
    fetch('/api/config')
      .then(r => r.json())
      .then(d => {
        if (d?.runtime) setRuntime(d.runtime);
        const p = d?.providers as Record<ProviderName, boolean> | undefined;
        if (p && typeof p === 'object') {
          setServerProviders({
            deepseek: Boolean(p.deepseek),
            qianfan: Boolean(p.qianfan),
            qwen: Boolean(p.qwen),
          });
        }
      })
      .catch(() => setRuntime({ backend: 'docker', ready: false, message: '运行环境检查失败，请刷新页面重试。', desktop: false }));
  }, []);
  // A provider is usable when the server has a key for it OR the visitor supplied one
  // (BYOK). This mirrors resolveModel's isConfigured() check server-side, so a disabled
  // model here is one the server would silently fall back away from.
  const enabledProviders: Record<ProviderName, boolean> = {
    deepseek: serverProviders.deepseek || Boolean(apiKeys.deepseek),
    qianfan: serverProviders.qianfan || Boolean(apiKeys.qianfan),
    qwen: serverProviders.qwen || Boolean(apiKeys.qwen),
  };
  // Handoff from the recognition page (/recognize): a generated test arrives as a task in
  // sessionStorage. Pick it up once, prefill the composer, and clear it. The state update
  // is deferred to a microtask so it isn't a synchronous setState in the effect body.
  useEffect(() => {
    if (!historyReady) return;
    let handoff: string | null = null;
    try { handoff = sessionStorage.getItem('acaHandoffTask'); } catch {}
    if (!handoff) return;
    try { sessionStorage.removeItem('acaHandoffTask'); } catch {}
    let payload: { task: string; provider?: ProviderName; model?: string; appUrl?: string } | null = null;
    try {
      const parsed = JSON.parse(handoff) as unknown;
      if (parsed && typeof parsed === 'object') {
        const record = parsed as { task?: unknown; provider?: unknown; model?: unknown; appUrl?: unknown };
        const providerValue = record.provider;
        if (typeof record.task === 'string') {
          payload = {
            task: record.task,
            provider: providerValue === 'deepseek' || providerValue === 'qianfan' || providerValue === 'qwen'
              ? providerValue
              : undefined,
            model: typeof record.model === 'string' ? record.model : undefined,
            appUrl: typeof record.appUrl === 'string' ? record.appUrl : undefined,
          };
        }
      }
    } catch {}
    const next = payload ?? { task: handoff };
    queueMicrotask(() => {
      setTask(next.task);
      setShowHome(false);
      if (next.provider) setProvider(next.provider);
      if (next.model) setModel(next.model);
      setHandoffPreviewUrl(next.appUrl || null);
    });
  }, [historyReady]);

  const needsKeys = !enabledProviders[provider] || (runtime.backend === 'e2b' && !runtime.ready && !apiKeys.e2b);

  function handleKeysChange(keys: ApiKeys) {
    setApiKeys(keys);
    try { localStorage.setItem('apiKeys', JSON.stringify(keys)); } catch {}
  }

  function handleMCPChange(servers: MCPServerConfig[]) {
    setMCPServers(servers);
    // Persist server metadata without credentials.
    localStorage.setItem('mcpServers', JSON.stringify(
      servers.map((server) => {
        const { auth, ...rest } = server;
        void auth;
        return rest;
      })
    ));
    // Persist auth tokens in sessionStorage only (cleared on browser close).
    const authMap: Record<string, string> = {};
    for (const s of servers) { if (s.auth) authMap[s.name] = s.auth; }
    sessionStorage.setItem('mcpAuth', JSON.stringify(authMap));
  }

  // Stable transport — body is passed per sendMessage call, not here.
  const transport = useMemo(() => new DefaultChatTransport({ api: '/api/agent' }), []);

  const { messages, sendMessage, regenerate, stop, status, error, setMessages, clearError } = useChat({
    transport, experimental_throttle: 100,
    onFinish: ({ message }) => {
      const run = pendingRun.current;
      pendingRun.current = null;
      setRunStartedAt(null);
      if (!run || run.sessionId !== sessionIdRef.current) return;
      // AI SDK invokes this lifecycle callback after the stream, never during render.
      // eslint-disable-next-line react-hooks/purity
      const finishedAt = Date.now();
      setMessages(previous => finishMessageTiming(previous, message.id, run.startedAt, finishedAt));
    },
  });

  const isStreaming = status === 'streaming' || status === 'submitted';
  const previewUrl = usePreviewUrl(messages);
  const activePreviewUrl = previewUrl || handoffPreviewUrl;
  const playwrightVideoUrl = usePlaywrightVideoUrl(messages);
  const touchedFiles = useMemo(() => completedFiles(messages), [messages]);
  const plan = usePlan(messages);
  const sandboxUp = useSandboxUp(messages);

  // The desktop (noVNC) stream is user-initiated only: it exists once the user clicks the
  // Desktop toggle, which spins one up on demand. The agent never starts it.
  const [manualVncUrl, setManualVncUrl] = useState<string | null>(null);
  const [vncLoading, setVncLoading] = useState(false);
  const vncUrl = manualVncUrl;
  // A recorded Playwright run (visual=true) — played back in the Preview pane.
  const recordingUrl = playwrightVideoUrl;

  const flushHistory = useCallback(() => {
    if (historyTimer.current) clearTimeout(historyTimer.current);
    historyTimer.current = null;
    const dirty = Array.from(pendingHistory.current.values());
    if (!dirty.length) return;
    pendingHistory.current.clear();
    void saveTaskHistory(dirty, sessionIdRef.current).then(() => setHistoryError('')).catch(() => {
      for (const snapshot of dirty) {
        if (!pendingHistory.current.has(snapshot.id)) pendingHistory.current.set(snapshot.id, snapshot);
      }
      setHistoryError('历史记录未能保存，请检查浏览器存储空间和权限。');
    });
  }, []);

  useEffect(() => {
    let cancelled = false;
    void loadTaskHistory().then(({ tasks, activeId }) => {
      if (cancelled) return;
      for (const item of tasks) snapshots.current.set(item.id, { ...item, messages: restoreMessages(item.messages) });
      setTaskEntries(tasks.map(item => ({ id: item.id, title: item.title, pinned: item.pinned, updatedAt: item.updatedAt, messageCount: item.messages.length })));
      const saved = snapshots.current.get(activeId ?? '') ?? (tasks[0] && snapshots.current.get(tasks[0].id));
      if (saved) {
        sessionIdRef.current = saved.id;
        setSessionId(saved.id);
        setMessages(saved.messages);
        setRepo(saved.repo);
        setTask(saved.draft);
        setHandoffPreviewUrl(saved.handoffPreviewUrl);
      }
    }).catch(() => {
      if (!cancelled) setHistoryError('无法读取历史记录，当前任务暂存在页面中。');
    }).finally(() => { if (!cancelled) setHistoryReady(true); });
    return () => { cancelled = true; };
  }, [setMessages]);

  useEffect(() => {
    if (!historyReady) return;
    const previous = snapshots.current.get(sessionId);
    const title = previous?.customTitle || taskTitle(messages, repo);
    const changed = !previous || previous.messages !== messages || previous.repo !== repo || previous.draft !== task;
    const snapshot: TaskSnapshot = { id: sessionId, messages, repo, draft: task, handoffPreviewUrl,
      vncUrl: manualVncUrl, title, customTitle: previous?.customTitle, pinned: previous?.pinned, updatedAt: changed ? Date.now() : previous.updatedAt, wasRunning: isStreaming };
    snapshots.current.set(sessionId, snapshot);
    pendingHistory.current.set(sessionId, snapshot);
    queueMicrotask(() => setTaskEntries(previousEntries => {
      const existing = previousEntries.find(item => item.id === sessionId);
      if (existing?.title === title && existing.messageCount === messages.length) return previousEntries;
      return [{ id: sessionId, title, pinned: snapshot.pinned, messageCount: messages.length, updatedAt: snapshot.updatedAt },
        ...previousEntries.filter(item => item.id !== sessionId)];
    }));
    if (previous?.wasRunning && !isStreaming) flushHistory();
    else if (!historyTimer.current) historyTimer.current = setTimeout(flushHistory, 1000);
  }, [historyReady, sessionId, messages, repo, task, handoffPreviewUrl, manualVncUrl, isStreaming, flushHistory]);

  useEffect(() => {
    const onHidden = () => { if (document.visibilityState === 'hidden') flushHistory(); };
    window.addEventListener('pagehide', flushHistory);
    document.addEventListener('visibilitychange', onHidden);
    return () => {
      window.removeEventListener('pagehide', flushHistory);
      document.removeEventListener('visibilitychange', onHidden);
      flushHistory();
    };
  }, [flushHistory]);

  // User clicked Desktop with no stream yet — open the current preview URL in a fresh
  // desktop sandbox (separate from the coding sandbox).
  async function startDesktopPreview() {
    if (vncUrl || vncLoading || !activePreviewUrl) return;
    setVncLoading(true);
    try {
      const res = await fetch('/api/preview', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ sessionId: sessionIdRef.current, url: activePreviewUrl, e2bKey: apiKeysRef.current.e2b }),
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.streamUrl) setManualVncUrl(data.streamUrl as string);
    } finally {
      setVncLoading(false);
    }
  }

  // Tear down every sandbox for a session (coding + desktop preview).
  function teardownSandboxes(id: string) {
    void fetch('/api/preview', {
      method: 'DELETE',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ sessionId: id, e2bKey: apiKeysRef.current.e2b }),
      keepalive: true,
    }).catch(() => {});
  }

  function handleStop() {
    recognitionController.current?.abort();
    stop();
    teardownSandboxes(sessionIdRef.current);
  }

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const el = logRef.current;
      if (el && followLog.current) el.scrollTop = el.scrollHeight;
    });
    return () => cancelAnimationFrame(frame);
  }, [messages, isStreaming, error]);

  const sendWithBody = useCallback((text: string) => {
    // Never send while a turn is in flight — the approval buttons already gate on this, but
    // guarding here too closes the double-send race for any caller (including onRespond).
    if (isStreaming || !historyReady) return;
    followLog.current = true;
    const startedAt = Date.now();
    pendingRun.current = { sessionId: sessionIdRef.current, startedAt };
    setRunStartedAt(startedAt);
    sendMessage(
      { text, metadata: { createdAt: startedAt } },
      { body: { sessionId: sessionIdRef.current, provider: providerRef.current, model: modelRef.current, mcpServers: mcpServersRef.current, keys: apiKeysRef.current } }
    );
  }, [isStreaming, historyReady, sendMessage]);

  const submitTaskInput = useCallback(async (text: string, files: TaskAttachment[]) => {
    if (recognitionController.current || isStreaming || !historyReady) return;
    const controller = new AbortController();
    recognitionController.current = controller;
    setImageError('');
    setPreparingImages(files.some(file => Boolean(file.dataUrl)));
    try {
      const prepared = await prepareTaskInput({ text, attachments: files }, apiKeysRef.current.qwen, controller.signal);
      if (!controller.signal.aborted) sendWithBody(prepared);
    } catch (error) {
      setTask(text); setRepo(''); setAttachments(files);
      setImageError(controller.signal.aborted ? '图片识别已停止，输入和附件已保留。' : error instanceof Error ? error.message : '图片识别失败，请重试。');
    } finally {
      recognitionController.current = null;
      setPreparingImages(false);
    }
  }, [isStreaming, historyReady, sendWithBody]);

  // Wait until the new session and cleared SDK messages have committed before
  // sending the homepage request. Consume it once, including in Strict Mode.
  useEffect(() => {
    const pending = homeSubmission.current;
    if (!pending || pending.sessionId !== sessionId || showHome || executionMode !== 'real' || !historyReady || isStreaming) return;
    homeSubmission.current = null;
    void submitTaskInput(pending.text, pending.attachments);
  }, [sessionId, showHome, executionMode, historyReady, isStreaming, submitTaskInput]);

  function retryAnswer(messageId?: string) {
    if (isStreaming || preparingImages || !historyReady) return;
    const startedAt = Date.now();
    pendingRun.current = { sessionId: sessionIdRef.current, startedAt };
    setRunStartedAt(startedAt);
    followLog.current = true;
    clearError();
    void regenerate({ messageId, body: {
      sessionId: sessionIdRef.current, provider: providerRef.current, model: modelRef.current,
      mcpServers: mcpServersRef.current, keys: apiKeysRef.current,
    } });
  }

  function handleRun() {
    if (isStreaming || preparingImages || !historyReady) return;
    const repoUrl = normalizeRepoUrl(repo);
    const text = [repoUrl || null, task.trim() || (attachments.length ? '请根据附件完成任务。' : null)].filter(Boolean).join('\n');
    if (!text) return;
    void submitTaskInput(text, attachments);
    setTask('');
    setAttachments([]);
  }

  function handleExample(exRepo: string, exTask: string) {
    if (!historyReady || isStreaming) return;
    const repoUrl = normalizeRepoUrl(exRepo);
    setRepo(repoUrl);
    setTask(exTask);
    sendWithBody(`${repoUrl}\n${exTask}`);
  }

  function newSession() {
    setArtifactsOpen(false); setOpenArtifact(null);
    if (isStreaming || preparingImages || !historyReady) return;
    flushHistory();
    // Keep previous tasks' containers until their existing idle timeout so they can be resumed.
    const id = newSessionId();
    sessionIdRef.current = id;
    clearError();
    setMessages([]);
    setManualVncUrl(null);
    setSessionId(id);
    setWorkspaceKey(k => k + 1);
    setRepo('');
    setTask('');
    setAttachments([]);
    setHandoffPreviewUrl(null);
    setNavigationOpen(false);
    return id;
  }

  function selectTask(id: string) {
    setArtifactsOpen(false); setOpenArtifact(null);
    if (isStreaming || preparingImages || id === sessionId) { setNavigationOpen(false); return; }
    const snapshot = snapshots.current.get(id);
    if (!snapshot) return;
    flushHistory();
    sessionIdRef.current = id;
    clearError();
    setSessionId(id);
    followLog.current = true;
    setMessages(snapshot.messages);
    setRepo(snapshot.repo);
    setTask(snapshot.draft);
    setHandoffPreviewUrl(snapshot.handoffPreviewUrl);
    setManualVncUrl(snapshot.vncUrl);
    setWorkspaceKey(key => key + 1);
    setNavigationOpen(false);
  }

  async function deleteTask(id: string) {
    if (isStreaming || preparingImages) return;
    flushHistory();
    pendingHistory.current.delete(id);
    try {
      await deleteTaskHistory(id);
      snapshots.current.delete(id);
      setTaskEntries(entries => entries.filter(entry => entry.id !== id));
      if (id === sessionId) newSession();
    } catch { setHistoryError('删除失败，请重试。'); }
  }

  function updateTaskMetadata(id: string, patch: { customTitle?: string; pinned?: boolean }) {
    const previous = snapshots.current.get(id);
    if (!previous) return;
    const snapshot = { ...previous, ...patch, title: patch.customTitle || previous.title };
    snapshots.current.set(id, snapshot);
    pendingHistory.current.set(id, snapshot);
    setTaskEntries(entries => entries.map(entry => entry.id === id ? { ...entry, title: snapshot.title, pinned: snapshot.pinned } : entry));
    flushHistory();
  }

  if (showHome) {
    return <HomeLanding ready={historyReady && !preparingImages && !isStreaming}
      modelPicker={<ProviderPicker provider={provider} model={model} automatic={automaticModel}
        enabled={executionMode === 'demo' ? { deepseek: true, qianfan: true, qwen: true } : enabledProviders}
        onAuto={() => { setAutomaticModel(true); setProvider('deepseek'); setModel('deepseek-flash'); }}
        onChange={(nextProvider, nextModel) => { setAutomaticModel(false); setProvider(nextProvider); setModel(nextModel); }} />}
      mode={executionMode} onModeChange={setExecutionMode}
      onContinue={() => { if (executionMode === 'real') setShowHome(false); else { setDemoInput(undefined); setShowHome(false); } }}
      onEnter={(text, repository, enteredAttachments = []) => {
        if (!historyReady || isStreaming) return;
        if (executionMode === 'demo') {
          setDemoInput({ text: [repository ? `参考仓库 ${repository}` : '', text].filter(Boolean).join('\n'), attachments: enteredAttachments });
        } else {
          const id = newSession();
          if (!id) return;
          setRepo(repository);
          homeSubmission.current = { sessionId: id, text: [normalizeRepoUrl(repository), text].filter(Boolean).join('\n'), attachments: enteredAttachments };
        }
        setShowHome(false);
      }} />;
  }

  if (executionMode === 'demo') return <DemoWorkbench initialInput={demoInput} onExit={() => setShowHome(true)}
    headerConfig={{ mcpServers, envServers, onMCPChange: handleMCPChange, apiKeys,
      onKeysChange: handleKeysChange, dockerMode: runtime.backend === 'docker' }} />;

  const approvalIndex = messages.findLastIndex(message => message.parts.some(part => getToolName(part) === 'request_approval'));
  const approval = approvalIndex >= 0 ? messages[approvalIndex].parts.find(part => getToolName(part) === 'request_approval') : undefined;
  const approvalInput = approval && 'input' in approval ? approval.input as { summary?: string } : undefined;
  const approvalAnswered = approvalIndex >= 0 && messages.slice(approvalIndex + 1).some(message => message.role === 'user');
  const firstRequest = messages.find(message => message.role === 'user')?.parts.filter(part => part.type === 'text').map(part => part.text).join('\n') ?? '';
  const requirement: RequirementSummary | null = approvalInput?.summary ? {
    title: taskEntries.find(entry => entry.id === sessionId)?.title || firstRequest.slice(0, 48),
    request: firstRequest, scope: approvalInput.summary, confirmed: approvalAnswered, attachments: [],
  } : null;
  const executionIndex = messages.findLastIndex(message => message.parts.some(part =>
    ['write_file', 'apply_edit', 'apply_edit_smart', 'run_playwright_test', 'expose_port'].includes(getToolName(part) ?? '')));
  const generating = executionIndex > approvalIndex;
  const stage = generating ? 2 : messages.some(message => message.role === 'assistant') ? 1 : 0;
  const complete = generating && !isStreaming && plan.length > 0 && plan.every(step => step.status === 'done');
  const stageStatus = error ? 'error' : complete ? 'done'
    : approvalIndex >= 0 && !approvalAnswered ? 'waiting' : isStreaming || preparingImages ? 'active' : 'pending';

  return (
    <div className="app density-regular">
      <ResizableWorkbench sidebarCollapsed={sidebarCollapsed} navigationOpen={navigationOpen} onCloseNavigation={() => setNavigationOpen(false)} collection={artifactsOpen ? <ArtifactLibrary
        artifacts={collectTaskArtifacts([
          ...artifactHistory.filter(item => item.id !== sessionId),
          { id: sessionId, title: taskEntries.find(entry => entry.id === sessionId)?.title || '新任务', updatedAt: taskEntries.find(entry => entry.id === sessionId)?.updatedAt || 0, messages },
        ])} runningTaskId={isStreaming || preparingImages ? sessionId : undefined}
        onBack={() => setArtifactsOpen(false)} onOpen={artifact => { selectTask(artifact.taskId); setOpenArtifact(artifact); }} /> : null}>
        <TaskSidebar onOpenArtifacts={() => { setArtifactHistory(Array.from(snapshots.current.values())); setArtifactsOpen(true); setNavigationOpen(false); }} artifactsOpen={artifactsOpen} collapsed={sidebarCollapsed} onToggleCollapsed={toggleSidebar} tasks={taskEntries} currentId={sessionId} running={isStreaming || preparingImages || !historyReady} historyError={historyError} onDelete={deleteTask}
          onRename={(id, title) => updateTaskMetadata(id, { customTitle: title })} onPin={(id, pinned) => updateTaskMetadata(id, { pinned })}
          onNew={newSession} onSelect={selectTask} onClose={() => setNavigationOpen(false)} onLogoClick={() => setShowHome(true)} />
        <div className="col-log">
      <Header
        title={taskEntries.find(entry => entry.id === sessionId)?.title || '新任务'}
        running={isStreaming || preparingImages || !historyReady}
        mcpServers={mcpServers}
        envServers={envServers}
        onMCPChange={handleMCPChange}
        apiKeys={apiKeys}
        onKeysChange={handleKeysChange}
        dockerMode={runtime.backend === 'docker'}
        onOpenNavigation={() => { setSidebarCollapsed(false); setNavigationOpen(true); }}
      />
          {(messages.length > 0 || preparingImages) && <TaskStageBar stage={stage} status={stageStatus} />}
          {preparingImages && <div className="image-recognition-status" role="status"><span className="spin" />正在识别图片，完成后自动开始执行…</div>}
          {imageError && <div className="demo-recovery" role="alert">{imageError}</div>}
          <div className="conversation-log-shell">
          <div className="log" ref={logRef} onScroll={event => {
            const el = event.currentTarget;
            followLog.current = el.scrollHeight - el.scrollTop - el.clientHeight < 100;
          }}>
            <AgentLog
              environment={runtime}
              messages={messages}
              isStreaming={isStreaming}
              runStartedAt={runStartedAt ?? undefined}
              error={error ?? undefined}
              onExample={handleExample}
              onRespond={sendWithBody}
              onRetry={retryAnswer}
              needsKeys={needsKeys}
              dockerMode={runtime.backend === 'docker'}
            />
          </div>
          <ScrollToLatest log={logRef} follow={followLog} content={messages} />
          </div>
          {error && <div className="demo-recovery" role="status"><span>执行遇到异常，调整模型配置或运行环境后可重试。</span><button type="button" className="preview-retry" disabled={isStreaming} onClick={() => retryAnswer()}>重试执行</button></div>}
          <Composer
            modelPicker={<ProviderPicker provider={provider} model={model} enabled={enabledProviders}
              automatic={automaticModel && provider === 'deepseek' && model === 'deepseek-flash'} disabled={isStreaming || preparingImages || !historyReady}
              onAuto={() => { setAutomaticModel(true); setProvider('deepseek'); setModel('deepseek-flash'); }}
              onChange={(p, m) => { setAutomaticModel(false); setProvider(p); setModel(m); }} />}
            repo={repo} setRepo={setRepo}
            task={task} setTask={setTask}
            attachments={attachments} setAttachments={setAttachments} mode="real"
            running={isStreaming || preparingImages || !historyReady}
            onRun={handleRun}
            onStop={handleStop}
          />
        </div>

        <Workspace
          key={workspaceKey}
          openArtifact={openArtifact}
          previewUrl={activePreviewUrl}
          vncUrl={vncUrl}
          vncLoading={vncLoading}
          recordingUrl={recordingUrl}
          onStartDesktop={startDesktopPreview}
          touchedFiles={touchedFiles}
          plan={plan}
          sandboxUp={sandboxUp}
          running={isStreaming}
          desktopEnabled={runtime.desktop}
          requirement={requirement}
        />
      </ResizableWorkbench>
    </div>
  );
}
