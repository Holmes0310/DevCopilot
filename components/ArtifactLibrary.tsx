'use client';

import { useState } from 'react';
import DevCopilotWorkbenchIcon from './DevCopilotWorkbenchIcon';
import type { ArtifactKind, TaskArtifact } from '@/lib/task-artifacts';

const categories: { id: ArtifactKind | 'all'; title: string }[] = [
  { id: 'all', title: '全部' }, { id: 'web', title: '网页' }, { id: 'document', title: '文档' }, { id: 'code', title: '代码' }, { id: 'image', title: '图片' },
];
export default function ArtifactLibrary({ artifacts, onOpen, onBack, demo = false, runningTaskId }: {
  artifacts: TaskArtifact[]; onOpen: (artifact: TaskArtifact) => void; onBack: () => void; demo?: boolean; runningTaskId?: string;
}) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<ArtifactKind | 'all'>('all');
  const visible = artifacts.filter(artifact => (category === 'all' || artifact.kind === category)
    && `${artifact.name} ${artifact.taskTitle}`.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()));
  function download(artifact: TaskArtifact) {
    if (artifact.content === undefined) return;
    const url = URL.createObjectURL(new Blob([artifact.content], { type: 'text/plain;charset=utf-8' }));
    const link = document.createElement('a'); link.href = url; link.download = artifact.name; link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return <section className="artifact-library" aria-label="我的产物">
    <header className="artifact-library-heading"><div><h1>我的产物</h1><p>{demo ? '当前页面的演示产物，随时回来继续编辑' : '你的创作都在这里，随时回来继续编辑'}</p></div><button type="button" className="artifact-back" onClick={onBack}>返回任务</button></header>
    <div className="artifact-library-toolbar"><div className="artifact-categories" role="group" aria-label="产物类型">{categories.map(item => <button type="button" key={item.id} aria-pressed={category === item.id} onClick={() => setCategory(item.id)}>{item.title}</button>)}</div>
      <label className="artifact-search"><DevCopilotWorkbenchIcon name="Search" /><input type="search" placeholder="搜索文件…" aria-label="搜索产物" value={query} onChange={event => setQuery(event.target.value)} /></label>
    </div>
    {visible.length ? <div className="artifact-grid">{visible.map(artifact => <article className="artifact-card" key={artifact.id}>
      <button type="button" className="artifact-open" disabled={Boolean(runningTaskId && runningTaskId !== artifact.taskId)} onClick={() => onOpen(artifact)} title={`${artifact.taskTitle} · ${artifact.path}`}>
        <div className="artifact-thumbnail">{artifact.kind === 'web' && artifact.content ? <iframe title={`${artifact.name} 缩略预览`} srcDoc={artifact.content} sandbox="" loading="lazy" tabIndex={-1} /> : <pre>{artifact.content?.slice(0, 600) || '打开任务查看最新产物'}</pre>}</div>
        <div className="artifact-file-info"><DevCopilotWorkbenchIcon name={artifact.kind === 'web' ? 'Browser' : 'File'} size={24} /><span><strong>{artifact.name}</strong><small>{artifact.taskTitle}</small><time dateTime={new Date(artifact.updatedAt).toISOString()}>{new Date(artifact.updatedAt).toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })}</time></span></div>
      </button>
      <button type="button" className="artifact-download" disabled={artifact.content === undefined} onClick={() => download(artifact)} aria-label={`下载 ${artifact.name}`}>下载</button>
    </article>)}</div> : <div className="artifact-empty"><DevCopilotWorkbenchIcon name="my-craft" size={40} /><p>{query || category !== 'all' ? '没有匹配的产物' : '完成文件生成后，产物会显示在这里。'}</p></div>}
  </section>;
}
