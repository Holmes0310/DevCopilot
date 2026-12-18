'use client';

import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import { createPortal } from 'react-dom';
import DevCopilotWorkbenchIcon, { type DevCopilotWorkbenchIconName } from './DevCopilotWorkbenchIcon';

const NAV_ITEMS: { label: string; icon: DevCopilotWorkbenchIconName }[] = [
  { label: '插件社区', icon: 'marketplace' },
  { label: '我的产物', icon: 'my-craft' },
];

export interface TaskListItem {
  id: string;
  title: string;
  messageCount: number;
  updatedAt: number;
  pinned?: boolean;
}

export default function TaskSidebar({ tasks, currentId, running, onNew, onSelect, onClose, onDelete, onRename, onPin, historyError, collapsed, onToggleCollapsed, historyHint = '历史记录保存在此浏览器', onLogoClick, onOpenArtifacts, artifactsOpen = false }: {
  collapsed: boolean; onToggleCollapsed: () => void;
  tasks: TaskListItem[]; currentId: string; running: boolean;
  onDelete: (id: string) => void; historyError?: string;
  historyHint?: string;
  onLogoClick?: () => void;
  onOpenArtifacts?: () => void;
  artifactsOpen?: boolean;
  onRename?: (id: string, title: string) => void;
  onPin?: (id: string, pinned: boolean) => void;
  onNew: () => void; onSelect: (id: string) => void; onClose: () => void;
}) {
  const [notice, setNotice] = useState(0);
  const [searchOpen, setSearchOpen] = useState(false);
  const [listOpen, setListOpen] = useState(true);
  const [query, setQuery] = useState('');
  const [deleting, setDeleting] = useState<string | null>(null);
  const search = useRef<HTMLInputElement>(null);
  const [menu, setMenu] = useState<{ id: string; top: number; left: number } | null>(null);
  const [rename, setRename] = useState<{ id: string; value: string; top: number; left: number } | null>(null);
  const popup = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement | null>(null);
  const popupId = menu?.id || rename?.id;
  const renaming = Boolean(rename);
  useEffect(() => {
    if (!popupId) return;
    popup.current?.querySelector<HTMLElement>('textarea, button')?.focus();
    function close() { setMenu(null); setRename(null); }
    function outside(event: PointerEvent) {
      if (!popup.current?.contains(event.target as Node) && !trigger.current?.contains(event.target as Node)) close();
    }
    function keyboard(event: KeyboardEvent) {
      if (event.key === 'Escape') { close(); trigger.current?.focus(); }
    }
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', keyboard);
    window.addEventListener('resize', close);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', keyboard);
      window.removeEventListener('resize', close);
    };
  }, [popupId, renaming]);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(0), 3000);
    return () => clearTimeout(timer);
  }, [notice]);
  useEffect(() => { if (searchOpen && !collapsed) search.current?.focus(); }, [searchOpen, collapsed]);
  const unavailable = () => setNotice(value => value + 1);
  const visible = tasks.filter(task => task.title.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()))
    .sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)));
  const menuTask = tasks.find(task => task.id === menu?.id);

  return (
    <aside className={`task-sidebar devcopilot-sidebar${collapsed ? ' collapsed' : ''}`} aria-label="主导航">
      <div className="devcopilot-sidebar-header">
        <button type="button" className="devcopilot-icon-button devcopilot-collapse" onClick={onToggleCollapsed}
          aria-label={collapsed ? '展开导航' : '折叠导航'} aria-expanded={!collapsed} title={collapsed ? '展开导航' : '折叠导航'}>
          <DevCopilotWorkbenchIcon name="ViewLeft_line" />
        </button>
        <button type="button" className="devcopilot-icon-button" onClick={() => {
          if (collapsed) onToggleCollapsed();
          setSearchOpen(true); setListOpen(true); search.current?.focus();
        }} aria-label="搜索任务" title="搜索任务"><DevCopilotWorkbenchIcon name="Search" /></button>
        <button type="button" className="devcopilot-sidebar-logo-button" onClick={onLogoClick} aria-label="返回首页" title="返回首页">
          <Image className="devcopilot-sidebar-logo" src="/devcopilot-logo-full-v2.png" alt="DevCopilot" width={132} height={22} unoptimized />
        </button>
        <button type="button" className="devcopilot-icon-button task-drawer-close" onClick={onClose} aria-label="关闭导航"><DevCopilotWorkbenchIcon name="ViewLeft_line" /></button>
      </div>
      <nav className="devcopilot-sidebar-nav" aria-label="主功能">
        <button type="button" className="devcopilot-nav-entry" onClick={onNew} disabled={running} title="新建任务">
          <DevCopilotWorkbenchIcon name="chatNew" /><span className="devcopilot-nav-label">新建任务</span>
        </button>
        {NAV_ITEMS.map(item => <button type="button" key={item.label} className={`devcopilot-nav-entry${item.icon === 'my-craft' && artifactsOpen ? ' is-active' : ''}`} aria-disabled={item.icon === 'my-craft' && onOpenArtifacts ? undefined : true}
          aria-label={item.label} title={item.icon === 'my-craft' && onOpenArtifacts ? item.label : `${item.label}（点击查看状态）`} onClick={item.icon === 'my-craft' && onOpenArtifacts ? onOpenArtifacts : unavailable}>
          <DevCopilotWorkbenchIcon name={item.icon} /><span className="devcopilot-nav-label">{item.label}</span>
        </button>)}
      </nav>
      <div className="devcopilot-sidebar-projects" aria-label="任务历史">
        <div className="devcopilot-task-heading">
          <button type="button" onClick={() => setListOpen(value => !value)} aria-expanded={listOpen}>
            任务列表<DevCopilotWorkbenchIcon name="Down" size={12} />
          </button>
          <button type="button" className="devcopilot-icon-button" aria-label="任务视图" aria-disabled="true" title="任务视图" onClick={unavailable}><DevCopilotWorkbenchIcon name="list-filter" /></button>
        </div>
        {searchOpen && <label className="task-search">
          <DevCopilotWorkbenchIcon name="Search" size={14} />
          <input ref={search} type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="搜索任务" aria-label="搜索任务" />
        </label>}
        {listOpen && <nav className="task-list" aria-label="任务列表">
          {visible.map(task => {
            const selected = task.id === currentId;
            return <div className="task-list-row" key={task.id}>
              <button type="button" className={`task-list-item${selected ? ' selected' : ''}`}
                aria-current={selected ? 'page' : undefined} disabled={running && !selected}
                onClick={() => onSelect(task.id)} title={`${task.title} · ${selected && running ? '正在执行' : `${task.messageCount} 条消息`}`}>
                {task.pinned && <span className="task-pin-indicator" title="已置顶"><DevCopilotWorkbenchIcon name="pin" size={14} /></span>}
                <span className="task-list-title">{task.title}</span>
                {selected && running && <span className="task-current-dot running" />}
              </button>
              {deleting === task.id ? <div className="task-delete-confirm">
                <span>删除此任务记录？</span>
                <button type="button" disabled={running} onClick={() => { onDelete(task.id); setDeleting(null); }}>删除</button>
                <button type="button" onClick={() => setDeleting(null)}>取消</button>
              </div> : <button type="button" className="task-delete task-more" disabled={running} aria-label={`任务操作：${task.title}`} aria-haspopup="menu" aria-expanded={menu?.id === task.id}
                onClick={event => {
                  if (menu?.id === task.id) { setMenu(null); return; }
                  const rect = event.currentTarget.getBoundingClientRect();
                  trigger.current = event.currentTarget;
                  setRename(null);
                  setMenu({ id: task.id, top: Math.max(8, Math.min(rect.bottom + 4, window.innerHeight - 188)), left: Math.max(8, Math.min(rect.right - 160, window.innerWidth - 168)) });
                }}><DevCopilotWorkbenchIcon name="More" size={16} /></button>}
            </div>;
          })}
          {!visible.length && <div className="task-list-empty">{query.trim() ? '没有匹配的任务' : '新建任务，开始你的第一个项目'}</div>}
        </nav>}
        {historyError && <div className="history-error" role="alert">{historyError}</div>}
      </div>
      <div className="devcopilot-sidebar-account" title={`个人工作空间 · ${historyHint}`}>
        <Image src="/devcopilot-logo.png" alt="" width={26} height={28} unoptimized />
        <span>个人工作空间</span><span className="devcopilot-local-label">本地</span>
      </div>
      {notice > 0 && <div key={notice} className="sidebar-feature-toast" role="status" aria-live="polite">暂未开放</div>}
      {menu && menuTask && createPortal(<div ref={popup} className="taskMenu" role="menu" aria-label="任务操作" style={{ top: menu.top, left: menu.left }} onKeyDown={event => {
        if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
        event.preventDefault();
        const buttons = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('button:not(:disabled)'));
        const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
        buttons[(index + (event.key === 'ArrowDown' ? 1 : buttons.length - 1)) % buttons.length]?.focus();
      }}>
        <button type="button" role="menuitem" className="taskMenuItem" disabled={!onPin} onClick={() => { onPin?.(menu.id, !menuTask.pinned); setMenu(null); trigger.current?.focus(); }}><DevCopilotWorkbenchIcon name={menuTask.pinned ? 'unpin' : 'pin'} />{menuTask.pinned ? '取消置顶' : '置顶任务'}</button>
        <button type="button" role="menuitem" className="taskMenuItem" aria-disabled="true" onClick={unavailable}><DevCopilotWorkbenchIcon name="tree" />文件管理</button>
        <button type="button" role="menuitem" className="taskMenuItem" disabled={!onRename} onClick={() => { setRename({ ...menu, value: menuTask.title }); setMenu(null); }}><DevCopilotWorkbenchIcon name="task-edit" />重命名</button>
        <button type="button" role="menuitem" className="taskMenuItem" aria-disabled="true" onClick={unavailable}><DevCopilotWorkbenchIcon name="share" />分享</button>
        <button type="button" role="menuitem" className="taskMenuItem taskMenuItemDelete" onClick={() => { setDeleting(menu.id); setMenu(null); }}><DevCopilotWorkbenchIcon name="Delete" />删除任务</button>
      </div>, document.body)}
      {rename && createPortal(<div ref={popup} className="task-rename-popover" role="dialog" aria-label="重命名任务" style={{ top: rename.top, left: rename.left }}><form onSubmit={event => {
        event.preventDefault();
        const title = rename.value.trim();
        if (!title) return;
        onRename?.(rename.id, title); setRename(null); trigger.current?.focus();
      }}>
        <label htmlFor="task-rename-input">任务名称</label>
        <textarea id="task-rename-input" rows={2} maxLength={50} value={rename.value} onChange={event => setRename({ ...rename, value: event.target.value })} onKeyDown={event => {
          if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing && event.nativeEvent.keyCode !== 229) { event.preventDefault(); event.currentTarget.form?.requestSubmit(); }
        }} />
        <div className="task-rename-actions"><button type="button" onClick={() => { setRename(null); trigger.current?.focus(); }}>取消</button><button type="submit" disabled={!rename.value.trim()}>确认</button></div>
      </form></div>, document.body)}
    </aside>
  );
}
