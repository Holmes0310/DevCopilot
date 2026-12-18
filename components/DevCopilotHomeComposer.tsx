'use client';

import { forwardRef, useEffect, useImperativeHandle, useRef, useState, useCallback, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { devcopilotHomeMarkup } from './devcopilot-home-markup';
import './devcopilot-home-vendor.css';
import styles from './DevCopilotHomeComposer.module.css';
import AttachmentList from './AttachmentList';
import { readAttachment, MAX_ATTACHMENT_BYTES, type Attachment } from '@/lib/attachments';

export interface DevCopilotHomeComposerHandle { focus: () => void }

interface Props {
  text: string;
  ready: boolean;
  onChange: (text: string) => void;
  onSubmit: () => void;
  modelPicker?: ReactNode;
  repo?: string;
  onRepoChange?: (repo: string) => void;
  attachments?: Attachment[];
  onAttachmentsChange?: (files: Attachment[]) => void;
  onBusyChange?: (busy: boolean) => void;
}

// React compares this prop by identity. Recreating it on each render rewrites
// innerHTML and detaches the browser's active editor, caret and IME session.
const initialMarkup = { __html: devcopilotHomeMarkup };

// Keep the package's editor, SVGs and layout, with its plugin toolbar removed
// at user request. Functional controls share the workbench's state and picker.
const DevCopilotHomeComposer = forwardRef<DevCopilotHomeComposerHandle, Props>(function DevCopilotHomeComposer({ text, ready, onChange, onSubmit, modelPicker, repo = '', onRepoChange, attachments = [], onAttachmentsChange, onBusyChange }, ref) {
  const root = useRef<HTMLDivElement>(null);
  const repositoryPanel = useRef<HTMLDivElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const uploadLock = useRef(false);
  const [uploadError, setUploadError] = useState('');
  async function acceptFiles(selected: File[]) {
    if (!selected.length || !onAttachmentsChange || !ready || uploadLock.current) return;
    if (selected.length + attachments.length > 5 || [...selected, ...attachments].reduce((sum, file) => sum + file.size, 0) > MAX_ATTACHMENT_BYTES) { setUploadError('最多上传 5 个文件，合计不超过 10 MB。'); return; }
    uploadLock.current = true; setUploading(true); onBusyChange?.(true); setUploadError('');
    try { onAttachmentsChange([...attachments, ...await Promise.all(selected.map(readAttachment))]); }
    catch (error) { setUploadError(error instanceof Error ? error.message : '文件读取失败，请重试。'); }
    finally { uploadLock.current = false; setUploading(false); onBusyChange?.(false); }
  }
  const [modelSlot, setModelSlot] = useState<Element | null>(null);
  const [attachmentSlot, setAttachmentSlot] = useState<Element | null>(null);
  const [repoOpen, setRepoOpen] = useState(false);
  const attachRoot = useCallback((node: HTMLDivElement | null) => {
    root.current = node;
    setModelSlot(node?.querySelector('.core-model-select') ?? null);
    setAttachmentSlot(node?.querySelector('.chat-input-v2-upper-area') ?? null);
  }, []);
  const composing = useRef(false);
  const editor = () => root.current?.querySelector<HTMLElement>('[contenteditable="true"]');

  useImperativeHandle(ref, () => ({ focus: () => editor()?.focus() }));

  useEffect(() => {
    if (!repoOpen) return;
    function closeOutside(event: globalThis.PointerEvent) {
      const target = event.target as Node;
      const trigger = root.current?.querySelector('[data-testid="work-github-connect"]');
      if (!repositoryPanel.current?.contains(target) && !trigger?.contains(target)) setRepoOpen(false);
    }
    document.addEventListener('pointerdown', closeOutside);
    return () => document.removeEventListener('pointerdown', closeOutside);
  }, [repoOpen]);

  useEffect(() => {
    const button = root.current?.querySelector<HTMLButtonElement>('[aria-label="添加文件及更多"]');
    if (button && onAttachmentsChange) {
      button.disabled = !ready || uploading;
      button.title = '上传文件或图片';
    }
  }, [ready, uploading, onAttachmentsChange]);

  useEffect(() => {
    const button = root.current?.querySelector<HTMLButtonElement>('[data-testid="work-github-connect"]');
    if (!button || !onRepoChange) return;
    button.disabled = !ready;
    button.title = '添加 GitHub 仓库（选填）';
    button.setAttribute('aria-expanded', String(repoOpen));
    button.setAttribute('aria-controls', 'home-repository');
    const label = button.lastChild;
    if (label?.nodeType === Node.TEXT_NODE) label.textContent = repo.trim() || '连接到 GitHub';
  }, [ready, repo, repoOpen, onRepoChange]);

  useEffect(() => {
    const field = editor();
    if (field && !composing.current && field.innerText !== text) {
      const paragraph = document.createElement('p');
      paragraph.className = 'chat-input-v2__paragraph';
      paragraph.textContent = text;
      if (!text) paragraph.appendChild(document.createElement('br'));
      field.replaceChildren(paragraph);
    }
    const placeholder = root.current?.querySelector<HTMLElement>('.chat-input-v2-placeholder');
    if (placeholder) placeholder.style.display = text || attachments.length ? 'none' : 'block';
    const send = root.current?.querySelector<HTMLButtonElement>('[data-home-send]');
    if (send) {
      send.disabled = !ready || uploading || (!text.trim() && !attachments.length);
      send.classList.toggle('disabled', send.disabled);
    }
    root.current?.querySelector('.chat-input-v2-container')?.classList.toggle('chat-input-v2-container--empty', !text);
  }, [text, ready, uploading, attachments.length]);

  function setFocus(focused: boolean) {
    const container = root.current?.querySelector('.chat-input-v2-container');
    container?.classList.toggle('chat-input-v2-container--has-focus', focused);
    container?.classList.toggle('chat-input-v2-container--no-focus', !focused);
  }

  return <div className={styles.frame}>
    <input ref={fileInput} type="file" multiple hidden aria-label="上传文件或图片" onChange={async event => {
      const selected = Array.from(event.target.files ?? []);
      event.target.value = '';
      if (!selected.length || !onAttachmentsChange) return;
      await acceptFiles(selected);
    }} />
    {uploadError && <p role="alert">{uploadError}</p>}
    <div ref={attachRoot} className={styles.host} data-devcopilot-home data-theme="light" data-live-model={modelPicker ? 'true' : undefined}
    onDragOver={event => { if (event.dataTransfer.types.includes('Files')) { event.preventDefault(); event.dataTransfer.dropEffect = 'copy'; } }}
    onDrop={event => { if (event.dataTransfer.files.length) { event.preventDefault(); void acceptFiles(Array.from(event.dataTransfer.files)); } }}
    onInput={event => {
      if ((event.target as HTMLElement).isContentEditable) onChange(editor()?.innerText ?? '');
    }}
    onCompositionStart={() => { composing.current = true; }}
    onCompositionEnd={() => {
      composing.current = false;
      onChange(editor()?.innerText ?? '');
    }}
    onFocusCapture={() => setFocus(true)}
    onBlurCapture={event => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setFocus(false); }}
    onKeyDown={event => {
      if (!(event.target as HTMLElement).isContentEditable) return;
      if (event.key === 'Enter' && !event.shiftKey && !composing.current && !event.nativeEvent.isComposing && event.nativeEvent.keyCode !== 229) {
        event.preventDefault();
        if (ready && !uploading && (text.trim() || attachments.length)) onSubmit();
      }
    }}
    onPaste={event => {
      if (!(event.target as HTMLElement).isContentEditable) return;
      event.preventDefault();
      const field = editor();
      const selection = window.getSelection();
      if (!field || !selection?.rangeCount) return;
      const range = selection.getRangeAt(0);
      if (!field.contains(range.commonAncestorContainer)) return;
      range.deleteContents();
      const node = document.createTextNode(event.clipboardData.getData('text/plain'));
      range.insertNode(node);
      range.setStartAfter(node);
      range.collapse(true);
      selection.removeAllRanges();
      selection.addRange(range);
      onChange(field.innerText);
    }}
    onClick={event => {
      if ((event.target as Element).closest('[aria-label="添加文件及更多"]') && ready && !uploading && onAttachmentsChange) fileInput.current?.click();
      const repositoryButton = (event.target as Element).closest<HTMLButtonElement>('[data-testid="work-github-connect"]');
      if (repositoryButton && !repositoryButton.disabled && onRepoChange) setRepoOpen(open => !open);
      const button = (event.target as Element).closest<HTMLButtonElement>('button[data-home-send]');
      if (button && !button.disabled && ready && !uploading && (text.trim() || attachments.length)) onSubmit();
    }}
    dangerouslySetInnerHTML={initialMarkup} />
    {modelSlot && modelPicker && createPortal(modelPicker, modelSlot)}
    {attachmentSlot && attachments.length > 0 && createPortal(
      <AttachmentList files={attachments} onRemove={id => onAttachmentsChange?.(attachments.filter(file => file.id !== id))} />,
      attachmentSlot,
    )}
    {repoOpen && onRepoChange && <div ref={repositoryPanel} className={styles.repository} id="home-repository">
      <label htmlFor="home-repository-url">GitHub 仓库地址（选填）</label>
      <input id="home-repository-url" value={repo} onChange={event => onRepoChange(event.target.value)} placeholder="https://github.com/owner/repository" autoFocus spellCheck={false}
        onKeyDown={event => { if (!event.nativeEvent.isComposing && event.nativeEvent.keyCode !== 229 && (event.key === 'Enter' || event.key === 'Escape')) { event.preventDefault(); setRepoOpen(false); editor()?.focus(); } }} />
    </div>}
  </div>;
});

export default DevCopilotHomeComposer;
