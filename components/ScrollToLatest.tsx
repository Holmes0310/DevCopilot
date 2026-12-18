'use client';

import { useEffect, useState, type RefObject } from 'react';
import DevCopilotWorkbenchIcon from './DevCopilotWorkbenchIcon';

export default function ScrollToLatest({ log, follow: followRef, content }: {
  log: RefObject<HTMLDivElement | null>;
  follow: RefObject<boolean>;
  content: unknown;
}) {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const element = log.current;
    if (!element) return;
    const update = () => setVisible(element.scrollHeight - element.scrollTop - element.clientHeight > 100);
    element.addEventListener('scroll', update, { passive: true });
    const observer = new ResizeObserver(update);
    if (element.firstElementChild) observer.observe(element.firstElementChild);
    const frame = requestAnimationFrame(update);
    return () => { element.removeEventListener('scroll', update); observer.disconnect(); cancelAnimationFrame(frame); };
  }, [log, content]);
  if (!visible) return null;
  return <button type="button" className="virtualized-message-list-view__scroll-to-bottom" aria-label="回到最新消息" title="回到最新消息" onClick={() => {
    followRef.current = true;
    log.current?.scrollTo({ top: log.current.scrollHeight, behavior: 'smooth' });
  }}><DevCopilotWorkbenchIcon name="arrow-down" size={16} /></button>;
}
