'use client';

import { Children, useCallback, useEffect, useRef, useState } from 'react';
import type { KeyboardEvent, PointerEvent, ReactNode } from 'react';
import { COLLAPSED_SIDEBAR_WIDTH, DEFAULT_WORKBENCH_LAYOUT, constrainWorkbench, dragWorkbench, type WorkbenchLayout } from '@/lib/workbench-layout';

const STORAGE_KEY = 'devcopilot:workbench-layout:v1';
type Divider = 'sidebar' | 'chat';

export default function ResizableWorkbench({ children, navigationOpen, onCloseNavigation, sidebarCollapsed = false, collection }: {
  collection?: ReactNode;
  sidebarCollapsed?: boolean; children: ReactNode; navigationOpen: boolean; onCloseNavigation: () => void;
}) {
  const [navigation, chat, output] = Children.toArray(children);
  const container = useRef<HTMLDivElement>(null);
  const layoutRef = useRef(DEFAULT_WORKBENCH_LAYOUT);
  const pointer = useRef<{ id: number; divider: Divider } | null>(null);
  const [layout, setLayout] = useState(DEFAULT_WORKBENCH_LAYOUT);
  const [dragging, setDragging] = useState(false);

  const update = useCallback((value: WorkbenchLayout, persist = false) => {
    const width = container.current?.getBoundingClientRect().width ?? 0;
    if (width <= 880) return;
    const next = constrainWorkbench(value, width, sidebarCollapsed);
    layoutRef.current = next;
    setLayout(previous => previous.sidebar === next.sidebar && previous.chat === next.chat ? previous : next);
    if (persist) {
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); } catch {}
    }
  }, [sidebarCollapsed]);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      const saved = raw ? JSON.parse(raw) : null;
      if (saved && typeof saved.sidebar === 'number' && typeof saved.chat === 'number') {
        layoutRef.current = constrainWorkbench(saved, container.current?.getBoundingClientRect().width ?? 1680, sidebarCollapsed);
        queueMicrotask(() => setLayout(layoutRef.current));
      }
    } catch {}
    const element = container.current;
    if (!element) return;
    const observer = new ResizeObserver(() => update(layoutRef.current));
    observer.observe(element);
    return () => observer.disconnect();
  }, [update, sidebarCollapsed]);

  useEffect(() => {
    if (!navigationOpen) return;
    const closeOnEscape = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') onCloseNavigation();
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [navigationOpen, onCloseNavigation]);

  function finish(event: PointerEvent<HTMLDivElement>) {
    if (pointer.current?.id !== event.pointerId) return;
    pointer.current = null;
    setDragging(false);
    update(layoutRef.current, true);
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>, divider: Divider) {
    const current = layoutRef.current[divider];
    const increment = (divider === 'sidebar' ? 16 : 2) * (event.shiftKey ? 5 : 1);
    const values: Record<string, number> = {
      ArrowLeft: current - increment, ArrowRight: current + increment,
      Home: divider === 'sidebar' ? 176 : 20, End: divider === 'sidebar' ? 360 : 80,
      Enter: DEFAULT_WORKBENCH_LAYOUT[divider],
    };
    if (values[event.key] === undefined) return;
    event.preventDefault();
    update({ ...layoutRef.current, [divider]: values[event.key] }, true);
  }

  function startDrag(event: PointerEvent<HTMLDivElement>, divider: Divider) {
    if (event.button !== 0 || !event.isPrimary) return;
    event.preventDefault();
    event.currentTarget.focus();
    event.currentTarget.setPointerCapture(event.pointerId);
    pointer.current = { id: event.pointerId, divider };
    setDragging(true);
  }
  function moveDrag(event: PointerEvent<HTMLDivElement>, divider: Divider) {
    if (pointer.current?.id !== event.pointerId) return;
    const rect = container.current?.getBoundingClientRect();
    if (rect) update(dragWorkbench(layoutRef.current, divider, event.clientX - rect.left, rect.width, sidebarCollapsed));
  }
  function resetDivider(divider: Divider) {
    update({ ...layoutRef.current, [divider]: DEFAULT_WORKBENCH_LAYOUT[divider] }, true);
  }

  return (
    <div ref={container}
      className={`main resizable-workbench three-column-workbench devcopilot-workbench${dragging ? ' is-resizing' : ''}${navigationOpen ? ' navigation-open' : ''}${sidebarCollapsed ? ' sidebar-collapsed' : ''}${collection ? ' collection-active' : ''}`}
      style={{ gridTemplateColumns: `${sidebarCollapsed ? COLLAPSED_SIDEBAR_WIDTH : layout.sidebar}px 8px minmax(320px, ${layout.chat}fr) 8px minmax(360px, ${100 - layout.chat}fr)` }}
    >
      {navigationOpen && <button type="button" className="navigation-backdrop" onClick={onCloseNavigation} aria-label="关闭任务导航" />}
      <div id="workbench-navigation" className="workbench-navigation">{navigation}</div>
      {sidebarCollapsed ? <div className="collapsed-divider navigation-divider" /> : <WorkbenchDivider divider="sidebar" layout={layout} onStart={startDrag} onMove={moveDrag} onFinish={finish} onReset={resetDivider} onKey={onKeyDown} />}
      <div id="workbench-chat" className="workbench-pane">{chat}</div>
      <WorkbenchDivider divider="chat" layout={layout} onStart={startDrag} onMove={moveDrag} onFinish={finish} onReset={resetDivider} onKey={onKeyDown} />
      <div id="workbench-output" className="workbench-pane workbench-output">{output}</div>
      {collection && <div className="workbench-collection workbench-pane">{collection}</div>}
      {dragging && <div className="workbench-drag-shield" aria-hidden="true" />}
      <style>{`@media (min-width: 881px) and (max-width: 1040px) { .three-column-workbench { grid-template-columns: minmax(320px, ${layout.chat}fr) 8px minmax(360px, ${100 - layout.chat}fr) !important; } }`}</style>
    </div>
  );
}

function WorkbenchDivider({ divider, layout, onStart, onMove, onFinish, onReset, onKey }: {
  divider: Divider; layout: WorkbenchLayout;
  onStart: (event: PointerEvent<HTMLDivElement>, divider: Divider) => void;
  onMove: (event: PointerEvent<HTMLDivElement>, divider: Divider) => void;
  onFinish: (event: PointerEvent<HTMLDivElement>) => void;
  onReset: (divider: Divider) => void;
  onKey: (event: KeyboardEvent<HTMLDivElement>, divider: Divider) => void;
}) {
  const sidebar = divider === 'sidebar';
  return <div className={`workbench-divider${sidebar ? ' navigation-divider' : ''}`}
    role="separator" aria-orientation="vertical" tabIndex={0}
    aria-label={sidebar ? '调整任务导航栏宽度' : '调整对话区和工作区宽度'}
    aria-controls={sidebar ? 'workbench-navigation workbench-chat' : 'workbench-chat workbench-output'}
    aria-valuemin={sidebar ? 176 : 20} aria-valuemax={sidebar ? 360 : 80} aria-valuenow={Math.round(layout[divider])}
    title="左右拖动调整宽度；双击恢复默认；也可使用方向键调整"
    onDoubleClick={() => onReset(divider)} onKeyDown={event => onKey(event, divider)}
    onPointerDown={event => onStart(event, divider)} onPointerMove={event => onMove(event, divider)}
    onPointerUp={onFinish} onPointerCancel={onFinish} onLostPointerCapture={onFinish}><span /></div>;
}
