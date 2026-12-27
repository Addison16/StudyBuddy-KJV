import { useSyncExternalStore } from 'react';
import { motionScale, usePrefs } from './prefs';

// Listen for device changes even while a chapter or a sheet stays mounted.
const media = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;
const reduced = () => !!media?.matches;
function subscribe(fn: () => void) {
  media?.addEventListener?.('change', fn);
  return () => media?.removeEventListener?.('change', fn);
}

export function useMotionSettings(group: 'animateChapters' | 'animatePanels' | 'animateControls' | 'motion' = 'motion') {
  const p = usePrefs();
  const system = useSyncExternalStore(subscribe, reduced, () => true);
  const reduce = system || !p.motion || !p[group];
  const scale = motionScale(p);
  const duration = (seconds: number) => reduce ? 0 : seconds * scale;
  const spring = (stiffness: number, damping: number, mass = 1) => reduce
    ? { duration: 0 }
    : { type: 'spring' as const, stiffness: stiffness / (scale * scale), damping: damping / scale, mass };
  return { reduce, duration, spring };
}
