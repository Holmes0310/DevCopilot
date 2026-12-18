'use client';

import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import DevCopilotWorkbenchIcon from './DevCopilotWorkbenchIcon';
import { ATTACHMENT_ACCEPT, readTaskAttachments, type ExecutionMode, type TaskAttachment } from '@/lib/task-input';

export interface TaskAttachmentsHandle { open: () => void }

const TaskAttachments = forwardRef<TaskAttachmentsHandle, {
  value: TaskAttachment[];
  onChange: (files: TaskAttachment[]) => void;
  mode: ExecutionMode;
  disabled?: boolean;
  onBusyChange?: (busy: boolean) => void;
}>(function TaskAttachments({ value, onChange, mode, disabled = false, onBusyChange }, ref) {
  const input = useRef<HTMLInputElement>(null);
  const active = useRef(true);
  const reading = useRef(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);
  useImperativeHandle(ref, () => ({ open: () => { if (!disabled && !reading.current) input.current?.click(); } }));

  return <div className="task-attachments">
    <input ref={input} type="file" multiple accept={ATTACHMENT_ACCEPT} hidden aria-label="上传任务附件" disabled={disabled || busy}
      onChange={async event => {
        const files = Array.from(event.currentTarget.files ?? []);
        event.currentTarget.value = '';
        if (!files.length || reading.current || disabled) return;
        reading.current = true; setBusy(true); onBusyChange?.(true); setNotice('');
        const result = await readTaskAttachments(files, value);
        if (!active.current) return;
        onChange(result.attachments); setNotice(result.errors.join('；'));
        reading.current = false; setBusy(false); onBusyChange?.(false);
      }} />
    {value.length > 0 && <ul aria-label="已添加的附件">{value.map(file => <li key={file.id}>
      <DevCopilotWorkbenchIcon name="File" size={16} /><span title={file.name}>{file.name}</span>
      <small>{Math.ceil(file.size / 1024)} KB · {file.content !== undefined ? file.truncated ? '部分文本已读取' : '文本已读取' : mode === 'demo' ? '演示解析' : file.dataUrl ? '发送后自动识别' : '仅文件信息'}</small>
      <button type="button" className="devcopilot-icon-button" disabled={disabled || busy} aria-label={`移除 ${file.name}`}
        onClick={() => onChange(value.filter(item => item.id !== file.id))}><DevCopilotWorkbenchIcon name="Delete" size={14} /></button>
    </li>)}</ul>}
    {busy && <p role="status">正在读取附件…</p>}
    {notice && <p role="alert">{notice}</p>}
    {value.some(file => file.content === undefined && !file.dataUrl) && <p>{mode === 'demo'
      ? 'PDF、文档和压缩包仅演示解析流程，正文未读取。'
      : 'PDF、文档和压缩包仅附带文件信息，请补充文字说明。'}</p>}
  </div>;
});

export default TaskAttachments;
