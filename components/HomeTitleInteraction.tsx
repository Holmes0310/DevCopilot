'use client';

import { useRef, useState, type PointerEvent, type ReactNode } from 'react';
import styles from './HomeLanding.module.css';

export default function HomeTitleInteraction({ children }: { children: ReactNode }) {
  const region = useRef<HTMLDivElement>(null);
  const [point, setPoint] = useState({ x: 0, y: 0, visible: false });

  function move(event: PointerEvent<HTMLDivElement>) {
    if (!region.current) return;
    setPoint({ x: event.clientX, y: event.clientY, visible: true });
  }

  return <div
    ref={region}
    className={styles.titleInteraction}
    data-cursor="blend"
    onPointerMove={move}
    onPointerEnter={move}
    onPointerLeave={() => setPoint(current => ({ ...current, visible: false }))}
  >
    {children}
    <span
      className={`${styles.titleCursor}${point.visible ? ` ${styles.titleCursorVisible}` : ''}`}
      aria-hidden="true"
      style={{ transform: `translate3d(${point.x - 32}px, ${point.y - 32}px, 0)` }}
    />
  </div>;
}
