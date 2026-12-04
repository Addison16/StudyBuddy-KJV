// Human-voice readings of the KJV from LibriVox: which recording reads each chapter, and keeping a
// book's recordings on the device so they play with no connection.
import { useEffect, useSyncExternalStore } from 'react';
import type { AudioEntry, AudioIndex } from '@sb/shared';
import { get } from './api';

const CACHE = 'sb-audio';
const KEY = 'sb-audio-index';

let index: AudioIndex | null = null;
let loading: Promise<AudioIndex | null> | null = null;
const subs = new Set<() => void>();
let version = 0;
const emit = () => {
  version++;
  subs.forEach((f) => f());
};
const useVersion = () => useSyncExternalStore((f) => (subs.add(f), () => subs.delete(f)), () => version);

function stored(): AudioIndex | null {
  try {
    const s = localStorage.getItem(KEY);
    return s ? (JSON.parse(s) as AudioIndex) : null;
  } catch {
    return null;
  }
}

/** The index, from this device when it has one, refreshed from the server when online. */
export function loadAudioIndex(): Promise<AudioIndex | null> {
  if (index) return Promise.resolve(index);
  index = stored();
  if (index) {
    emit();
    void refresh();
    return Promise.resolve(index);
  }
  return (loading ??= refresh());
}
async function refresh(): Promise<AudioIndex | null> {
  try {
    const fresh = await get<AudioIndex>('/audio');
    if (fresh?.chapters) {
      index = fresh;
      try {
        localStorage.setItem(KEY, JSON.stringify(fresh));
      } catch {
        // A full device keeps the index in memory only.
      }
      emit();
    }
  } catch {
    // Offline, or this server has no recordings list: the device voice still reads aloud.
  }
  return index;
}

export function useAudioIndex(): AudioIndex | null {
  useVersion();
  useEffect(() => {
    void loadAudioIndex();
  }, []);
  return index;
}

export function audioFor(idx: AudioIndex | null, book: string, ch: number): AudioEntry | null {
  return idx?.chapters[book]?.[ch - 1] ?? null;
}

// ---------------------------------------------------------------- keeping recordings on the device

type KeepState = { status: 'saving' | 'done' | 'error'; loaded: number; total: number; files: number; of: number; error?: string };
const keep: Record<string, KeepState> = {};
let kept: Set<string> | null = null;

export function useKeepState(): { keep: Record<string, KeepState>; kept: Set<string> | null } {
  useVersion();
  useEffect(() => {
    if (!kept) void refreshKept();
  }, []);
  return { keep, kept };
}

async function refreshKept() {
  if (!('caches' in window)) return;
  const c = await caches.open(CACHE);
  kept = new Set((await c.keys()).map((r) => r.url));
  emit();
}

/** The files a book's chapters are read from, each once. */
export function bookFiles(idx: AudioIndex, book: string): string[] {
  return [...new Set((idx.chapters[book] ?? []).map((e) => e.u))];
}

/** Whether every file of a book is on this device. */
export function bookKept(idx: AudioIndex | null, book: string): boolean {
  return !!idx && !!kept && bookFiles(idx, book).every((u) => kept!.has(u));
}

/** Downloads a book's recordings into the device's cache, with progress. Files already kept are skipped. */
export async function keepBook(idx: AudioIndex, book: string, sizeGuess = 0) {
  if (keep[book]?.status === 'saving') return;
  const c = await caches.open(CACHE);
  const files = bookFiles(idx, book);
  const s: KeepState = (keep[book] = { status: 'saving', loaded: 0, total: sizeGuess, files: 0, of: files.length });
  emit();
  try {
    for (const url of files) {
      if (!(await c.match(url))) {
        const res = await fetch(url, { mode: 'cors' });
        if (!res.ok || !res.body) throw new Error(`Download failed (${res.status})`);
        const size = Number(res.headers.get('content-length')) || 0;
        if (s.files === 0 && size) s.total = Math.max(s.total, size * files.length);
        const reader = res.body.getReader();
        const parts: BlobPart[] = [];
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          parts.push(value);
          s.loaded += value.length;
          if (s.loaded > s.total) s.total = s.loaded;
          emit();
        }
        // Stored as a plain response, so the service worker can answer the player's range requests from it.
        await c.put(url, new Response(new Blob(parts, { type: 'audio/mpeg' }), { headers: { 'content-type': 'audio/mpeg' } }));
      }
      s.files++;
      emit();
    }
    s.status = 'done';
    s.total = s.loaded || s.total;
    await refreshKept();
  } catch (e) {
    s.status = 'error';
    s.error = (e as Error).message;
    emit();
  }
}

/** Removes every kept recording. */
export async function removeKeptAudio() {
  if (!('caches' in window)) return;
  await caches.delete(CACHE);
  for (const k of Object.keys(keep)) delete keep[k];
  await refreshKept();
}

/** How much the kept recordings take, in bytes. */
export async function keptBytes(): Promise<number> {
  if (!('caches' in window)) return 0;
  const c = await caches.open(CACHE);
  let n = 0;
  for (const r of await c.keys()) {
    const res = await c.match(r);
    n += Number(res?.headers.get('content-length')) || (await res?.clone().blob())?.size || 0;
  }
  return n;
}
