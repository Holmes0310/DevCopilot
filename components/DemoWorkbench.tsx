'use client';

import ScrollToLatest from '@/components/ScrollToLatest';
import { createClientId } from '@/lib/client-id';
import ArtifactLibrary from '@/components/ArtifactLibrary';
import { collectTaskArtifacts, type TaskArtifact } from '@/lib/task-artifacts';


import { useEffect, useReducer, useRef, useState, type ComponentProps } from 'react';
import AgentLog from './AgentLog';
import Composer from './Composer';
import Header, { ProviderPicker } from './Header';
import ResizableWorkbench from './ResizableWorkbench';
import TaskSidebar from './TaskSidebar';
import TaskStageBar, { type StageStatus } from './TaskStageBar';
import Workspace from './Workspace';
import type { TaskAttachment, TaskInput } from '@/lib/task-input';
import type { ApiKeys, MCPServerConfig, ProviderName } from '@/lib/types';
import { demoReducer, demoRunning, emptyDemo, type DemoPhase, type DemoScenario, type DemoState } from '@/lib/demo-flow';
import { POMODORO_PROMPT } from '@/lib/demo-pomodoro';
import { ERROR_REPAIR_PROMPT } from '@/lib/demo-error-repair';

const POMODORO_PROJECT_ID = 'demo-pomodoro';
const ERROR_PROJECT_ID = 'demo-error-repair';
function errorProject(): DemoState {
  return { ...emptyDemo(ERROR_PROJECT_ID), requirement: {
    title: '异常状态处理与修复', request: ERROR_REPAIR_PROMPT, scope: '', attachments: [], confirmed: false,
  } };
}
function pomodoroProject(): DemoState {
  return { ...emptyDemo(POMODORO_PROJECT_ID), requirement: {
    title: '番茄钟', request: POMODORO_PROMPT, scope: '', attachments: [], confirmed: false,
  } };
}

export default function DemoWorkbench({ initialInput, onExit, headerConfig, capturePlan = false }: {
  initialInput?: TaskInput;
  onExit?: () => void;
  capturePlan?: boolean;
  headerConfig?: Omit<ComponentProps<typeof Header>, 'title' | 'running' | 'onOpenNavigation'>;
}) {
  const [state, dispatch] = useReducer(demoReducer, initialInput, input => {
    const initial = emptyDemo(createClientId());
    return input?.text.trim() ? demoReducer(initial, { type: 'start', input, now: Date.now() }) : initial;
  });
  const [draft, setDraft] = useState('');
  const [repo, setRepo] = useState('');
  const [attachments, setAttachments] = useState<TaskAttachment[]>([]);
  const [history, setHistory] = useState<DemoState[]>(() => [pomodoroProject(), errorProject()]);
  const [artifactsOpen, setArtifactsOpen] = useState(false);
  const [openArtifact, setOpenArtifact] = useState<TaskArtifact | null>(null);
  const [taskMetadata, setTaskMetadata] = useState<Record<string, { title?: string; pinned?: boolean }>>({});
  const [collapsed, setCollapsed] = useState(false);
  const [navigationOpen, setNavigationOpen] = useState(false);
  const [provider, setProvider] = useState<ProviderName>('deepseek');
  const [model, setModel] = useState('deepseek-flash');
  const [automatic, setAutomatic] = useState(true);
  const [apiKeys, setApiKeys] = useState<ApiKeys>({});
  const [mcpServers, setMcpServers] = useState<MCPServerConfig[]>([]);
  const log = useRef<HTMLDivElement>(null);
  const followLog = useRef(true);

  useEffect(() => {
    const delays: Partial<Record<DemoPhase, number>> = { analyzing: 900, generating: 850, validating: 800, repairing: 850, previewing: 850 };
    const delay = delays[state.phase];
    if (!delay) return;
    const timer = window.setTimeout(() => dispatch({ type: 'advance', now: Date.now() }), delay);
    return () => window.clearTimeout(timer);
  }, [state.phase, state.updatedAt]);
  useEffect(() => {
    if (log.current && followLog.current) log.current.scrollTop = log.current.scrollHeight;
  }, [state.messages]);

  const running = demoRunning(state.phase);
  const recoverable = state.phase === 'stopped' || state.phase.endsWith('_error');
  const taskTitle = taskMetadata[state.id]?.title || state.requirement?.title || '新任务';
  const tasks = [state, ...history.filter(item => item.id !== state.id)].filter(item => item.messages.length > 0);

  function rememberCurrent() {
    if (state.messages.length) setHistory(items => [state, ...items.filter(item => item.id !== state.id)]);
  }
  function newTask() {
    setArtifactsOpen(false); setOpenArtifact(null);
    if (running) return;
    rememberCurrent();
    dispatch({ type: 'reset', id: createClientId() });
    setDraft(''); setAttachments([]); setRepo(''); setNavigationOpen(false);
    followLog.current = true;
  }
  function send() {
    if (running || recoverable) return;
    const text = [draft.trim(), repo.trim() ? `参考仓库 ${repo.trim()}` : ''].filter(Boolean).join('\n');
    if (!text) return;
    followLog.current = true;
    if (state.phase === 'idle') dispatch({ type: 'start', input: { text, attachments }, now: Date.now() });
    else dispatch({ type: 'reply', text, now: Date.now(), attachments });
    setDraft(''); setAttachments([]);
  }

  const previewState = state.phase === 'complete' || state.phase === 'repair_review' ? 'ready' : state.phase === 'preview_error' ? 'error' : state.phase === 'previewing' ? 'loading' : 'empty';
  const stagePhase = state.phase === 'stopped' ? state.resumePhase : state.phase;
  const stage = stagePhase === 'analyzing' ? 0 : state.requirement?.confirmed ? 2 : 1;
  const stageStatus: StageStatus = state.phase === 'complete' ? 'done'
    : state.phase.endsWith('_error') ? 'error' : state.phase === 'stopped' ? 'stopped'
    : state.phase === 'clarifying' || state.phase === 'reviewing' || state.phase === 'repair_review' ? 'waiting' : 'active';
  return <div className="app density-regular">
    <ResizableWorkbench sidebarCollapsed={collapsed} navigationOpen={navigationOpen} onCloseNavigation={() => setNavigationOpen(false)} collection={artifactsOpen ? <ArtifactLibrary demo
      artifacts={collectTaskArtifacts(tasks.map(item => ({ ...item, title: taskMetadata[item.id]?.title || item.requirement?.title || '新任务' })))}
      runningTaskId={running ? state.id : undefined} onBack={() => setArtifactsOpen(false)} onOpen={artifact => {
        const selected = tasks.find(item => item.id === artifact.taskId);
        if (!selected) return;
        if (selected.id !== state.id) { rememberCurrent(); dispatch({ type: 'restore', state: selected }); }
        setOpenArtifact(artifact); setArtifactsOpen(false);
      }} /> : null}>
      <TaskSidebar onOpenArtifacts={() => { setArtifactsOpen(true); setNavigationOpen(false); }} artifactsOpen={artifactsOpen} tasks={[state, ...history.filter(item => item.id !== state.id)].map(item => ({ id: item.id, title: taskMetadata[item.id]?.title || item.requirement?.title || '新任务', pinned: taskMetadata[item.id]?.pinned, messageCount: item.messages.length, updatedAt: item.updatedAt }))}
        onRename={(id, title) => setTaskMetadata(previous => ({ ...previous, [id]: { ...previous[id], title } }))}
        onPin={(id, pinned) => setTaskMetadata(previous => ({ ...previous, [id]: { ...previous[id], pinned } }))}
        historyHint="演示记录仅保留在当前页面"
        onLogoClick={onExit}
        currentId={state.id} running={running} collapsed={collapsed} onToggleCollapsed={() => setCollapsed(value => !value)} onNew={newTask}
        onSelect={id => {
          setArtifactsOpen(false); setOpenArtifact(null);
          const selected = [state, ...history].find(item => item.id === id);
          if (!selected || running) return;
          if ([POMODORO_PROJECT_ID, ERROR_PROJECT_ID].includes(id) && !selected.messages.length) {
            rememberCurrent(); dispatch({ type: 'restore', state: selected });
            setDraft(selected.requirement!.request); setRepo(''); setAttachments([]); setNavigationOpen(false);
            followLog.current = true;
            log.current?.closest('.col-log')?.querySelector<HTMLTextAreaElement>('[aria-label="任务描述"]')?.focus();
            return;
          }
          if (selected.id === state.id) return;
          rememberCurrent(); dispatch({ type: 'restore', state: selected });
          setDraft(''); setRepo(''); setAttachments([]); setNavigationOpen(false);
        }} onDelete={id => {
          if (running) return;
          setHistory(items => items.filter(item => item.id !== id));
          if (id === state.id) { dispatch({ type: 'reset', id: createClientId() }); setDraft(''); setAttachments([]); }
        }} onClose={() => setNavigationOpen(false)} />
      <div className="col-log">
        <Header title={taskTitle} running={running} mcpServers={mcpServers} envServers={[]}
          onMCPChange={setMcpServers} apiKeys={apiKeys} onKeysChange={setApiKeys} dockerMode
          {...headerConfig}
          onOpenNavigation={() => { setCollapsed(false); setNavigationOpen(true); }} />
        <select hidden aria-label="演示场景" value={state.scenario} disabled={running}
          onChange={event => dispatch({ type: 'scenario', scenario: event.target.value as DemoScenario })}>
          <option value="normal">正常流程</option><option value="generation_error">生成异常</option><option value="preview_error">预览异常</option>
        </select>
        {state.messages.length > 0 && <TaskStageBar stage={stage} status={stageStatus} />}
        <div className="conversation-log-shell">
          <div className="log" ref={log} onScroll={event => {
          const element = event.currentTarget;
          followLog.current = element.scrollHeight - element.scrollTop - element.clientHeight < 100;
        }}>
          <AgentLog messages={state.messages} isStreaming={running} runStartedAt={state.updatedAt || undefined}
              environment={{ ready: true, message: '演示环境准备完成 · 使用前端模拟数据' }}
              onExample={() => setDraft(POMODORO_PROMPT)}
              onRespond={text => { followLog.current = true; dispatch({ type: 'reply', text, now: Date.now() }); }} />
        </div>
          <ScrollToLatest log={log} follow={followLog} content={state.messages} />
          </div>
        {recoverable && <div className="demo-recovery" role={state.phase === 'stopped' ? 'status' : 'alert'}>
          <span>{state.phase === 'stopped' ? '任务已停止，进度已保留。' : state.phase === 'generation_error' ? '模拟生成验证失败，文件与已确认需求已保留。' : '模拟预览加载失败，可重试恢复。'}</span>
          <button type="button" className="preview-retry" onClick={() => dispatch({ type: 'retry', now: Date.now() })}>{state.phase === 'stopped' ? '继续执行' : state.phase === 'generation_error' ? '重试生成' : '重新加载预览'}</button>
        </div>}
        <Composer modelPicker={<ProviderPicker provider={provider} model={model} automatic={automatic} enabled={{ deepseek: true, qianfan: true, qwen: true }} disabled={running}
          onAuto={() => { setAutomatic(true); setProvider('deepseek'); setModel('deepseek-flash'); }} onChange={(nextProvider, nextModel) => { setAutomatic(false); setProvider(nextProvider); setModel(nextModel); }} />}
          repo={repo} setRepo={setRepo} task={draft} setTask={setDraft} running={running} disabled={recoverable} onRun={send}
          onStop={() => dispatch({ type: 'stop', now: Date.now() })} attachments={attachments} setAttachments={setAttachments} mode="demo" />
      </div>
      <Workspace openArtifact={openArtifact} key={state.id} previewUrl={null} vncUrl={null} vncLoading={false} recordingUrl={null} onStartDesktop={() => {}}
        touchedFiles={state.files} plan={state.plan} sandboxUp={false} running={running} desktopEnabled={false}
        requirement={state.requirement} demoHtml={state.html} demoPreviewState={previewState} demoPhase={state.phase} capturePlan={capturePlan}
        onRetryPreview={() => dispatch({ type: 'retry', now: Date.now() })} />
    </ResizableWorkbench>
  </div>;
}

