'use client';

import { useEffect, useState } from 'react';
import DevCopilotWorkbenchIcon, { type DevCopilotWorkbenchIconName } from './DevCopilotWorkbenchIcon';
import { formatDuration } from '@/lib/message-timing';

const USER_ACTIONS: { label: string; icon: DevCopilotWorkbenchIconName }[] = [
  { label: '分享', icon: 'share' }, { label: '删除消息', icon: 'Delete' }, { label: '回退到此处', icon: 'revert' },
];

export function MessageActions({ text, user = false, createdAt, messageId, onRetry, retryDisabled = false }: {
  text: string; user?: boolean; createdAt?: number; messageId?: string; onRetry?: () => void; retryDisabled?: boolean;
}) {
  const [notice, setNotice] = useState('');
  const [vote, setVote] = useState<'Like' | 'Unlike' | null>(null);
  useEffect(() => {
    let cancelled = false;
    try {
      const saved = messageId ? localStorage.getItem('devcopilot:feedback:' + messageId) : null;
      if (saved === 'Like' || saved === 'Unlike') queueMicrotask(() => { if (!cancelled) setVote(saved); });
    } catch {}
    return () => { cancelled = true; };
  }, [messageId]);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(''), 2000);
    return () => clearTimeout(timer);
  }, [notice]);
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setNotice('已复制');
    } catch { setNotice('复制失败，请选中文字后复制'); }
  }
  async function share() {
    if (!navigator.share) { await copy(); return; }
    try { await navigator.share({ title: 'DevCopilot 回答', text }); }
    catch (error) {
      if (error instanceof Error && error.name === 'AbortError') return;
      setNotice('系统分享不可用，请使用复制按钮复制回答');
    }
  }
  function selectVote(next: 'Like' | 'Unlike') {
    const selected = vote === next ? null : next;
    setVote(selected);
    try {
      if (messageId) {
        if (selected) localStorage.setItem('devcopilot:feedback:' + messageId, selected);
        else localStorage.removeItem('devcopilot:feedback:' + messageId);
      }
      setNotice(selected ? '已记录反馈' : '已取消反馈');
    } catch { setNotice('反馈已选择，本次未能保存到浏览器'); }
  }
  const buttons = <div className={user ? 'user-message__action-buttons' : 'assistant-action-bar-buttons'} role="group" aria-label={user ? '用户消息操作' : '助手回答操作'}>
    <button type="button" className="devcopilot-message-action" onClick={copy} disabled={!text} aria-label={user ? '复制消息' : '复制回答'} title={user ? '复制消息' : '复制回答'}>
      <DevCopilotWorkbenchIcon name="Copy" size={user ? 14 : 16} />
    </button>
    {user ? USER_ACTIONS.map(action => <button type="button" key={action.icon} className="devcopilot-message-action" disabled
      aria-label={`${action.label}，暂未开放`} title={`${action.label} · 暂未开放`}><DevCopilotWorkbenchIcon name={action.icon} size={14} /></button>)
      : <>
        <button type="button" className="devcopilot-message-action" aria-label="重新生成" title={onRetry ? '重新生成最新回答，会再次执行任务' : '仅最新回答支持重新生成'}
          disabled={!onRetry || retryDisabled} onClick={onRetry}><DevCopilotWorkbenchIcon name="retry" /></button>
        <button type="button" className="devcopilot-message-action" aria-label="分享回答" title="分享回答"
          disabled={!text} onClick={share}><DevCopilotWorkbenchIcon name="share" /></button>
        {(['Like', 'Unlike'] as const).map(value => <button type="button" key={value} className="devcopilot-message-action" aria-pressed={vote === value}
          aria-label={value === 'Like' ? '有帮助' : '无帮助'} title={value === 'Like' ? '有帮助' : '无帮助'} onClick={() => selectVote(value)}><DevCopilotWorkbenchIcon name={value} /></button>)}
      </>}
  </div>;
  return <div className={user ? 'user-message__bottom-bar' : 'assistant-action-bar'}>
    {user && (createdAt !== undefined ? <time className="user-message__time" dateTime={new Date(createdAt).toISOString()} title={new Date(createdAt).toLocaleString('zh-CN')}>
      {new Date(createdAt).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false })}
    </time> : <span className="user-message__time" title="这条历史消息未记录发送时间">时间未记录</span>)}
    {buttons}
    {notice && <span className="message-action-notice" role="status">{notice}</span>}
  </div>;
}

export function TaskDuration({ durationMs, startedAt, running, expanded, onToggle, summary }: {
  durationMs?: number; startedAt?: number; running: boolean; expanded: boolean; onToggle?: () => void;
  summary?: string;
}) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    if (!running || startedAt === undefined) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [running, startedAt]);
  const elapsed = running && startedAt !== undefined ? Math.max(0, (now ?? startedAt) - startedAt) : durationMs;
  const label = elapsed === undefined ? '任务耗时未记录' : `任务耗时 ${formatDuration(elapsed)}`;
  return <div className="todo-progress-divider-container">
    {onToggle ? <button type="button" className="todo-progress-divider__label" onClick={onToggle} aria-expanded={expanded}>
      {summary ? `${summary} · ${label}` : label}<span className={`todo-progress-divider__icon${expanded ? ' todo-progress-divider__icon--expanded' : ''}`}><DevCopilotWorkbenchIcon name="Right" size={14} /></span>
    </button> : <div className="todo-progress-divider__label is-static">{label}</div>}
    <div className="todo-progress-divider__divider" />
  </div>;
}
