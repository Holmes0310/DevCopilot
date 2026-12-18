'use client';

import { useRef, useState, type ReactNode } from 'react';
import Icon from './Icon';
import DevCopilotWorkbenchIcon from './DevCopilotWorkbenchIcon';
import useVoiceInput from './useVoiceInput';
import TaskAttachments, { type TaskAttachmentsHandle } from './TaskAttachments';
import type { ExecutionMode, TaskAttachment } from '@/lib/task-input';

interface Props {
  modelPicker: ReactNode;
  repo: string;
  setRepo: (v: string) => void;
  task: string;
  setTask: (v: string) => void;
  running: boolean;
  onRun: () => void;
  onStop: () => void;
  attachments?: TaskAttachment[];
  setAttachments?: (files: TaskAttachment[]) => void;
  mode?: ExecutionMode;
  disabled?: boolean;
}

export default function Composer({ modelPicker, repo, setRepo, task, setTask, running, onRun, onStop, attachments = [], setAttachments, mode = 'real', disabled = false }: Props) {
  const composing = useRef(false);
  const attachmentsRef = useRef<TaskAttachmentsHandle>(null);
  const [readingAttachments, setReadingAttachments] = useState(false);
  const voice = useVoiceInput(task, setTask, running || disabled);
  function send() { if (running || disabled || readingAttachments) return; voice.abort(); onRun(); }
  function onKey(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey && !composing.current && !e.nativeEvent.isComposing && e.nativeEvent.keyCode !== 229) {
      e.preventDefault();
      if (!running && (task.trim() || repo.trim() || attachments.length)) send();
    }
  }

  return (
    <div className="composer devcopilot-composer">
      <div className="devcopilot-composer-shell">
        <div className="composer-box">
          {setAttachments && <TaskAttachments ref={attachmentsRef} value={attachments} onChange={setAttachments} mode={mode} disabled={running || disabled} onBusyChange={setReadingAttachments} />}
          <textarea
            value={task}
            onChange={e => { voice.abort(); setTask(e.target.value); }}
            onKeyDown={onKey}
            onCompositionStart={() => { composing.current = true; }}
            onCompositionEnd={() => { composing.current = false; }}
            rows={3}
            placeholder="描述你的开发需求，开始创建项目…"
            aria-label="任务描述"
            disabled={disabled}
          />
          <div className="composer-foot">
            <div className="devcopilot-composer-tools">
              {setAttachments ? <button type="button" className="devcopilot-icon-button" disabled={running || disabled || readingAttachments} title="添加附件，最多 5 个，每个不超过 10 MB" aria-label="添加附件" onClick={() => attachmentsRef.current?.open()}><DevCopilotWorkbenchIcon name="add" /></button> :
                <button type="button" className="devcopilot-icon-button" disabled title="添加上下文 · 暂未开放" aria-label="添加上下文，暂未开放"><DevCopilotWorkbenchIcon name="add" /></button>}
            </div>
            <div className="devcopilot-composer-controls">
              <div className="composer-model">{modelPicker}</div>
              <button type="button" className={`devcopilot-icon-button${voice.listening ? ' is-listening' : ''}`} disabled={running || disabled}
                aria-pressed={voice.listening} title={voice.listening ? '结束语音输入' : '语音输入'} aria-label={voice.listening ? '结束语音输入' : '语音输入'}
                onClick={voice.toggle}><DevCopilotWorkbenchIcon name="microphone" /></button>
              <button type="button" className={`devcopilot-send-button${running ? ' is-running' : ''}`}
                onClick={running ? onStop : send}
                disabled={!running && (disabled || readingAttachments || (!repo.trim() && !task.trim() && !attachments.length))}
                aria-label={running ? '停止任务' : '发送任务'}
                title={running ? '停止任务' : '发送任务（Enter 发送，Shift+Enter 换行）'}>
                {running ? <span className="devcopilot-stop-icon" /> : <DevCopilotWorkbenchIcon name="up" size={18} />}
              </button>
            </div>
          </div>
          {voice.notice && <div className="voice-input-status" role="status">{voice.notice}</div>}
        </div>
        <label className="composer-repo devcopilot-repo-bar">
          <Icon name="github" size={16} />
          <input value={repo} onChange={e => setRepo(e.target.value)}
            disabled={running || disabled}
            placeholder="添加 GitHub 仓库（选填）" aria-label="代码仓库地址" spellCheck={false} />
        </label>
      </div>
    </div>
  );
}
