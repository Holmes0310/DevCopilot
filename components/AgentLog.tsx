'use client';

import type { UIMessage, DynamicToolUIPart } from 'ai';
import { memo, useState } from 'react';
import Image from 'next/image';
import Icon from './Icon';
import DevCopilotWorkbenchIcon from './DevCopilotWorkbenchIcon';
import ToolCallCard from './ToolCallCard';
import AnswerMarkdown from './AnswerMarkdown';
import { MessageActions, TaskDuration } from './MessageDetails';
import { messageTiming } from '@/lib/message-timing';

interface Props {
  messages: UIMessage[];
  isStreaming: boolean;
  error?: Error;
  onExample: (repo: string, task: string) => void;
  // Sends a message on the user's behalf — used by the approval card's option buttons.
  onRespond: (text: string) => void;
  // True when neither the server nor the visitor has the keys needed to run — nudge to BYOK.
  needsKeys?: boolean;
  dockerMode?: boolean;
  runStartedAt?: number;
  onRetry?: (messageId: string) => void;
  environment?: { ready: boolean; message: string };
}

export default function AgentLog({ messages, isStreaming, error, onRespond, runStartedAt, onRetry, environment }: Props) {
  if (messages.length === 0 && !error) {
    return (
      <div className="empty dotgrid devcopilot-empty-state">
        <div className="devcopilot-empty-content">
          <div className="devcopilot-empty-brand">
            <Image src="/devcopilot-assistant-avatar.png" alt="DevCopilot" width={48} height={48} unoptimized />
            <span>DevCopilot</span>
          </div>
          <h1>轻松完成全链路研发交付</h1>
          <ul className="devcopilot-empty-features">
            <li><DevCopilotWorkbenchIcon name="check-small" size={18} />支持 PRD、图文、自然语言多源需求输入</li>
            <li><DevCopilotWorkbenchIcon name="check-small" size={18} />分阶段任务流转，人工确认卡点，精准执行</li>
            <li><DevCopilotWorkbenchIcon name="check-small" size={18} />自动需求澄清、代码生成、预览交付</li>
          </ul>
        </div>
      </div>
    );
  }

  return (
    <div className="log-inner">

      {messages.map((msg, i) => (
        <MessageRow
          key={msg.id ?? i}
          message={msg}
          environment={i === messages.findIndex(message => message.role === 'assistant') ? environment : undefined}
          onRespond={onRespond}
          onRetry={i === messages.length - 1 ? onRetry : undefined}
          actionsDisabled={isStreaming}
          approvalAnswer={messages.slice(i + 1).find(message => message.role === 'user')?.parts
            .filter(part => part.type === 'text').map(part => part.text).join('')}
          running={isStreaming && i === messages.length - 1 && msg.role === 'assistant'}
          runStartedAt={runStartedAt}
          // Only the latest message's approval card is actionable, and only once the run has
          // stopped — answering an old request, or one mid-stream, would be incoherent.
          interactive={i === messages.length - 1 && !isStreaming}
        />
      ))}

      {isStreaming && messages.at(-1)?.role !== 'assistant' && (
        <div className="msg-agent devcopilot-agent-message enter">
          <div className="agent-message__header"><Image className="agent-avatar" src="/devcopilot-assistant-avatar.png" alt="" width={18} height={18} unoptimized /><span className="agent-message__title">DevCopilot</span></div>
          <div className="msg-body">
            <details className="process-thinking core-toolcall-base-card" open>
              <summary className="core-toolcall-base-card__header core-toolcall-base-card__header--clickable">
                <span className="core-toolcall-base-card__icon"><DevCopilotWorkbenchIcon name="brain" /></span>
                <span className="thinkingTitleText">思考中…</span>
                <span className="process-thinking-chevron"><DevCopilotWorkbenchIcon name="Right" size={14} /></span>
              </summary>
              <div className="core-toolcall-base-card__body-row"><div className="core-toolcall-base-card__connector core-toolcall-base-card__connector--visible" /><div className="core-toolcall-base-card__body thinkingContent"><span className="thinking"><span className="bar"><i /><i /><i /></span>正在分析任务…</span></div></div>
            </details>
          </div>
        </div>
      )}

      {error && (
        <div className="err-banner enter">
          <Icon name="x" size={14} />
          {extractErrorMessage(error)}
        </div>
      )}
    </div>
  );
}

function extractErrorMessage(error: Error): string {
  const raw = error.message?.trim();
  if (!raw) return '请求失败，请检查页面上方的模型配置和 Docker 运行状态后重试。';
  try {
    const parsed = JSON.parse(raw);
    return parsed.error || parsed.message || raw;
  } catch { return raw; }
}

// Handle both DynamicToolUIPart (type:'dynamic-tool') and static ToolUIPart (type:'tool-{name}')
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function isToolPart(part: any): boolean {
  return part.type === 'dynamic-tool' || (typeof part.type === 'string' && part.type.startsWith('tool-'));
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function toDynamicTool(part: any): DynamicToolUIPart {
  if (part.type === 'dynamic-tool') return part as DynamicToolUIPart;
  // Wrap static ToolUIPart as DynamicToolUIPart shape for the card renderer
  const toolName = (part.type as string).slice(5);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const p = part as any;
  return { ...p, type: 'dynamic-tool', toolName } as DynamicToolUIPart;
}

const MessageRow = memo(function MessageRow({ message, onRespond, interactive, running, runStartedAt, onRetry, actionsDisabled, approvalAnswer, environment }: {
  message: UIMessage; onRespond: (text: string) => void; interactive: boolean; running: boolean; runStartedAt?: number;
  onRetry?: (messageId: string) => void; actionsDisabled: boolean;
  approvalAnswer?: string;
  environment?: Props['environment'];
}) {
  const [expanded, setExpanded] = useState(true);
  const [userExpanded, setUserExpanded] = useState(false);
  const timing = messageTiming(message);
  const text = message.parts.filter(part => part.type === 'text').map(part => part.text).join('\n');
  const hasTools = message.parts.some(isToolPart);
  const tools = message.parts.filter(isToolPart).map(toDynamicTool);
  const commands = tools.filter(part => part.toolName === 'run_command' && (part.state === 'output-available' || part.state === 'output-error')).length;
  const processSummary = commands ? `已执行 ${commands} 条命令` : tools.length ? `已调用 ${tools.length} 项工具` : undefined;
  if (message.role === 'user') {
    const repoMatch = text.match(/^(https?:\/\/\S+|[\w.-]+\/[\w.-]+)\s*\n?/);
    const repo = repoMatch ? repoMatch[1].replace(/^https?:\/\//, '') : null;
    const taskText = repo ? text.slice(repoMatch![0].length).trim() : text;

    return (
      <section className="user-message enter">
        <div className="msg-user">
          <div className={`user-message__text-content${taskText.length > 600 && !userExpanded ? ' user-message__text-content--collapsed' : ''}`}>
            {repo && <div className="repo"><Icon name="github" size={12} />{repo}</div>}
            {taskText}
          </div>
          {taskText.length > 600 && <div className="user-message__expand-float"><button type="button" className="user-message__expand-button" onClick={() => setUserExpanded(value => !value)} aria-expanded={userExpanded}>{userExpanded ? '收起' : '展示更多'}</button></div>}
        </div>
        <MessageActions text={text} user createdAt={timing.createdAt} />
      </section>
    );
  }

  return (
    <section className="msg-agent devcopilot-agent-message enter">
      <div className="agent-message__header"><Image className="agent-avatar" src="/devcopilot-assistant-avatar.png" alt="" width={18} height={18} unoptimized /><span className="agent-message__title">DevCopilot</span></div>
      <TaskDuration durationMs={timing.durationMs} startedAt={running ? runStartedAt : timing.startedAt} running={running}
        summary={processSummary}
        expanded={expanded} onToggle={hasTools ? () => setExpanded(value => !value) : undefined} />
      <div className="msg-body">
      {environment && <details className="process-thinking core-toolcall-base-card">
        <summary className="core-toolcall-base-card__header core-toolcall-base-card__header--clickable">
          <span className="core-toolcall-base-card__icon"><DevCopilotWorkbenchIcon name="environment-repair" /></span>
          <span className="thinkingTitleText">{environment.ready ? '环境已准备' : '环境待准备'}</span>
          <span className="process-thinking-chevron"><DevCopilotWorkbenchIcon name="Right" size={14} /></span>
        </summary>
        <div className="core-toolcall-base-card__body-row"><div className="core-toolcall-base-card__connector core-toolcall-base-card__connector--visible" /><div className="core-toolcall-base-card__body thinkingContent">{environment.message}</div></div>
      </details>}
        {message.parts?.map((part, i) => {
          if (part.type === 'reasoning' && part.text.trim()) {
            if (!expanded) return null;
            return <ThinkingBlock key={i} running={running && part.state === 'streaming'}>{part.text}</ThinkingBlock>;
          }
          if (part.type === 'text' && part.text) {
            return (
              <div key={i} className="msg-text"><AnswerMarkdown text={part.text} /></div>
            );
          }
          if (part.type === 'data-analysis') {
            const data = (part as { data?: { title?: string; items?: string[] } }).data;
            if (!expanded) return null;
            return <ThinkingBlock key={i} running={running} simulated>
              <ul>{(data?.items || []).map((item, index) => <li key={index}>{item}</li>)}</ul>
            </ThinkingBlock>;
          }
          if (isToolPart(part)) {
            // Approval controls stay visible even when the execution trace is folded.
            if (!expanded && toDynamicTool(part).toolName !== 'request_approval') return null;
            return <ToolCallCard key={i} part={toDynamicTool(part)} onRespond={onRespond} interactive={interactive} approvalAnswer={approvalAnswer} />;
          }
          return null;
        })}
        {running && <div className="thinking"><span className="bar"><i /><i /><i /></span>正在执行…</div>}
      </div>
      {!running && <MessageActions key={message.id + ':' + (timing.finishedAt ?? '')} text={text} messageId={message.id}
        onRetry={onRetry ? () => onRetry(message.id) : undefined} retryDisabled={actionsDisabled} />}
    </section>
  );
});

function ThinkingBlock({ children, running, simulated = false }: { children: React.ReactNode; running: boolean; simulated?: boolean }) {
  return <details className="analysis-summary process-thinking core-toolcall-base-card" open={running}>
    <summary className="analysis-summary-title core-toolcall-base-card__header core-toolcall-base-card__header--clickable">
      <span className="core-toolcall-base-card__icon"><DevCopilotWorkbenchIcon name="brain" /></span>
      <span className="thinkingTitleText">{running ? '正在思考…' : '思考'}{simulated ? ' · 演示分析摘要' : ''}</span>
      <span className="process-thinking-chevron"><DevCopilotWorkbenchIcon name="Right" size={14} /></span>
    </summary>
    <div className="core-toolcall-base-card__body-row">
      <div className="core-toolcall-base-card__connector core-toolcall-base-card__connector--visible" />
      <div className="core-toolcall-base-card__body thinkingContent">{children}</div>
    </div>
  </details>;
}
