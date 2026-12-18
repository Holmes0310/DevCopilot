'use client';

import dynamic from 'next/dynamic';
import { useSyncExternalStore } from 'react';

const MeshGradient = dynamic(
  () => import('@paper-design/shaders-react').then(module => module.MeshGradient),
  { ssr: false },
);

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

export default function HomeMeshGradient() {
  const paused = useSyncExternalStore(subscribeMotion, shouldPause, () => true);

  return <MeshGradient
    width="100%"
    height="100%"
    colors={['#eef5ff', '#d5e4ff', '#e9f1ff', '#a9badd', '#dbe8ff', '#8ea9db']}
    speed={paused ? 0 : 0.152}
    distortion={0.35}
    swirl={0.12}
    grainMixer={0}
    grainOverlay={0}
    scale={0.85}
    maxPixelCount={1920 * 1080}
  />;
}
