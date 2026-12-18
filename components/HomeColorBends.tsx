'use client';

import dynamic from 'next/dynamic';
import { useSyncExternalStore } from 'react';

// Original React Bits component, with its shader and lifecycle kept upstream.
const ColorBends = dynamic(() => import('./vendor/ColorBends/ColorBends'), { ssr: false });

function subscribeMotion(onChange: () => void) {
  const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
  preference.addEventListener('change', onChange);
  document.addEventListener('visibilitychange', onChange);
  return () => {
    preference.removeEventListener('change', onChange);
    document.removeEventListener('visibilitychange', onChange);
  };
}

function shouldPause() {
  return document.hidden || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export default function HomeColorBends() {
  const paused = useSyncExternalStore(subscribeMotion, shouldPause, () => true);

  return <ColorBends
    colors={['#3b82f6']} rotation={87} scale={1.6}
    // The original shader uses this as falloff: lower values broaden the bands.
    bandWidth={3}
    speed={paused ? 0 : 0.2} transparent
    mouseInfluence={0} parallax={0}
  />;
}
