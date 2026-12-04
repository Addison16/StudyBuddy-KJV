// The Bible timeline (Ussher's dates). Small, so it is kept on the device as well as by the service worker.
import { useEffect, useState } from 'react';
import type { Timeline } from '@sb/shared';
import { get } from './api';

const KEY = 'sb-timeline';
let data: Timeline | null = null;
let loading: Promise<Timeline | null> | null = null;

function stored(): Timeline | null {
  try {
    const s = localStorage.getItem(KEY);
    return s ? (JSON.parse(s) as Timeline) : null;
  } catch {
    return null;
  }
}

export function loadTimeline(): Promise<Timeline | null> {
  if (data) return Promise.resolve(data);
  data = stored();
  const fresh = (loading ??= get<Timeline>('/timeline').then(
    (t) => {
      if (t?.events) {
        data = t;
        try {
          localStorage.setItem(KEY, JSON.stringify(t));
        } catch {
          // Kept in memory only.
        }
      }
      return data;
    },
    () => {
      loading = null;
      return data;
    },
  ));
  return data ? Promise.resolve(data) : fresh;
}

export function useTimeline(): { timeline: Timeline | null; failed: boolean } {
  const [t, setT] = useState<Timeline | null>(data ?? stored());
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    void loadTimeline().then((x) => {
      if (!live) return;
      setT(x);
      setFailed(!x);
    });
    return () => {
      live = false;
    };
  }, []);
  return { timeline: t, failed };
}
