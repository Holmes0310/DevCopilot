'use client';

import { useEffect, useRef } from 'react';
import styles from './HomeLanding.module.css';

export default function HomeAntimetalField() {
  const field = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const media = window.matchMedia('(hover: hover) and (pointer: fine)');
    if (!media.matches) return;
    const move = (event: PointerEvent) => {
      const element = field.current;
      if (!element) return;
      element.style.setProperty('--mx', `${event.clientX}px`);
      element.style.setProperty('--my', `${event.clientY}px`);
      element.dataset.active = 'true';
    };
    const leave = () => { if (field.current) delete field.current.dataset.active; };
    window.addEventListener('pointermove', move, { passive: true });
    window.addEventListener('blur', leave);
    return () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('blur', leave);
    };
  }, []);

  return <div ref={field} className={styles.antimetalField} aria-hidden="true"><span className={styles.antimetalDots} /></div>;
}
