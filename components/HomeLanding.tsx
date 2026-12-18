'use client';

import Image from 'next/image';
import { useRef, useState, type ReactNode } from 'react';
import Icon from './Icon';
import DevCopilotShowcaseIcon, { type DevCopilotShowcaseIconName } from './DevCopilotShowcaseIcon';
import DeepSeekGrid from './DeepSeekGrid';
import HomeMeshGradient from './HomeMeshGradient';
import DevCopilotHomeComposer, { type DevCopilotHomeComposerHandle } from './DevCopilotHomeComposer';
import HomeTitleInteraction from './HomeTitleInteraction';
import HomeAntimetalField from './HomeAntimetalField';
import styles from './HomeLanding.module.css';
import type { Attachment } from '@/lib/attachments';
import type { ExecutionMode, TaskAttachment } from '@/lib/task-input';

interface Props {
  ready: boolean;
  onEnter: (text: string, repo: string, attachments: TaskAttachment[]) => void;
  onContinue: () => void;
  modelPicker?: ReactNode;
  mode?: ExecutionMode;
  onModeChange?: (mode: ExecutionMode) => void;
}

const examples: { icon: DevCopilotShowcaseIconName; label: string; text: string }[] = [
  { icon: 'app_application', label: '应用开发', text: '帮我创建一个 AI 产品体验营活动报名页' },
  { icon: 'project_understanding', label: '项目理解', text: '帮我梳理当前项目的结构和主要功能' },
  { icon: 'game', label: '游戏创意', text: '帮我制作一个可以在浏览器中玩的小游戏' },
  { icon: 'automation_tools', label: '工具脚本', text: '帮我编写一个批量整理文件的工具脚本' },
];

export default function HomeLanding({ ready, onEnter, onContinue, modelPicker, mode = 'demo', onModeChange }: Props) {
  const captureMode = typeof window !== 'undefined' && window.location.hash.includes('figmacapture=');
  const [text, setText] = useState('');
  const [repo, setRepo] = useState('');
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const editor = useRef<DevCopilotHomeComposerHandle>(null);
  const [readingAttachments, setReadingAttachments] = useState(false);
  const canEnter = ready && !readingAttachments;

  function submit() {
    if (!canEnter || (!text.trim() && !repo.trim() && !attachments.length)) return;
    onEnter(text.trim() || '请根据所提供的附件或仓库完成任务。', repo.trim(), attachments.map(({ id, name, size, content, truncated, mediaType, dataUrl }) => ({ id, name, size, content, truncated, mediaType, dataUrl })));
  }

  return (
    <div className={styles.page}>
      {!captureMode && <div className={styles.grid} aria-hidden="true"><DeepSeekGrid /></div>}
      {!captureMode && <div className={styles.motion} aria-hidden="true" data-home-effect="mesh-gradient"><HomeMeshGradient /></div>}
      <HomeAntimetalField />
      <header className={styles.header}>
        <div className={styles.headerBar}>
          <Image src="/devcopilot-logo-full-v2.png" alt="DevCopilot" width={143} height={24} priority unoptimized />
          <div className={styles.headerActions}>
          {onModeChange && <div className={styles.modeSwitch} role="group" aria-label="执行模式">
            <button type="button" aria-pressed={mode === 'real'} onClick={() => onModeChange('real')}>真实执行</button>
            <button type="button" aria-pressed={mode === 'demo'} onClick={() => onModeChange('demo')}>演示模式</button>
          </div>}
          <button type="button" onClick={() => {
            if (text.trim() || repo.trim() || attachments.length) submit();
            else onContinue();
          }} className={styles.enter} disabled={!canEnter}>进入工作台 <Icon name="chevron" size={15} /></button>
          </div>
        </div>
      </header>

      <main className={styles.main}>
        <div className={styles.heroCopy}>
          <p className={styles.announcement} data-cursor="blend">
            <span className={styles.sparkle} aria-hidden="true"><Image src="/deepseek/homepage-sparkle-60fps.png" alt="" width={14} height={14} unoptimized /></span>
            <span className={styles.announcementText}>上传 PRD、粘贴链接或描述你的想法，DevCopilot 会自动拆解任务、生成代码并完成测试校验，在关键节点暂停并等待你确认后再继续推进。</span>
          </p>
          <HomeTitleInteraction><h1><span>一句需求</span> <span className={styles.titleHighlight}>直达代码</span></h1></HomeTitleInteraction>
        </div>
        <DevCopilotHomeComposer ref={editor} text={text} ready={canEnter} onChange={setText} onSubmit={submit} modelPicker={modelPicker} repo={repo} onRepoChange={setRepo} attachments={attachments} onAttachmentsChange={setAttachments} onBusyChange={setReadingAttachments} />
        {attachments.some(file => file.content === undefined && !file.mediaType?.startsWith('image/')) && <p className={styles.attachmentNote}>
          {mode === 'demo' ? 'PDF、文档及压缩包使用演示解析，正文未读取。' : 'PDF、文档及压缩包当前仅传递文件信息，请同时补充文字说明。'}
        </p>}

        <div className={styles.examples} aria-label="需求示例">
          {examples.map(example => <button key={example.label} type="button" onClick={() => { setText(example.text); editor.current?.focus(); }}><span className={styles.exampleIcon}><DevCopilotShowcaseIcon name={example.icon} /></span><span className={styles.exampleText}>{example.label}</span></button>)}
        </div>
      </main>
    </div>
  );
}
