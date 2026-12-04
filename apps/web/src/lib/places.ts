// The places map's data: every place the KJV names and the outline of the Bible lands. Fetched once and
// kept by the service worker (cache "sb-places"), so the map opens with no connection after that.
import { useEffect, useSyncExternalStore } from 'react';
import type { PlacesIndex } from '@sb/shared';
import { get } from './api';

let index: PlacesIndex | null = null;
let failed = false;
let loading: Promise<PlacesIndex | null> | null = null;
const subs = new Set<() => void>();
let version = 0;

export function loadPlaces(): Promise<PlacesIndex | null> {
  if (index) return Promise.resolve(index);
  return (loading ??= get<PlacesIndex>('/places').then(
    (p) => {
      index = p?.places ? p : null;
      failed = !index;
      return index;
    },
    () => {
      failed = true;
      loading = null;
      return null;
    },
  ).finally(() => {
    version++;
    subs.forEach((f) => f());
  }));
}

/** The places index, null while it loads; `failed` when it could not be had. */
export function usePlaces(): { places: PlacesIndex | null; failed: boolean } {
  useSyncExternalStore((f) => (subs.add(f), () => subs.delete(f)), () => version);
  useEffect(() => {
    void loadPlaces();
  }, []);
  return { places: index, failed: failed && !index };
}

/** Fetches the map in the background when the device is idle, so it is there offline later. */
export function warmPlaces() {
  if (index || loading || !navigator.onLine) return;
  const w = window as Window & { requestIdleCallback?: (f: () => void) => void };
  (w.requestIdleCallback ?? ((f: () => void) => setTimeout(f, 3000)))(() => void loadPlaces());
}
