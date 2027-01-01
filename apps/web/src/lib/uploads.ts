// Uploads go up in pieces and pick up where they stopped after a dropped connection or a closed tab.
// The file itself waits in the device database until the server has all of it.
import { useSyncExternalStore } from 'react';
import { Upload } from 'tus-js-client';
import { newId } from '@sb/shared';
import { get } from './api';
import { hasUserDb, userDb, type UploadRow } from './db';

export interface UploadView extends Omit<UploadRow, 'blob'> {
  speed: number; // bytes per second
}
export interface StoredFile { id: string; mime: string; size: number; name: string }

const items = new Map<string, UploadView>();
const running = new Map<string, Upload>();
const waiters = new Map<string, { resolve: (f: StoredFile) => void; reject: (e: Error) => void }[]>();
const subs = new Set<() => void>();
let snapshot: UploadView[] = [];
function emit() {
  snapshot = [...items.values()].sort((a, b) => a.createdAt - b.createdAt);
  subs.forEach((f) => f());
}
export function useUploads(): UploadView[] {
  return useSyncExternalStore((f) => (subs.add(f), () => subs.delete(f)), () => snapshot);
}
export const activeUploads = () => snapshot.filter((u) => u.status === 'uploading' || u.status === 'queued');

function setItem(id: string, patch: Partial<UploadView>) {
  const cur = items.get(id);
  if (!cur) return;
  items.set(id, { ...cur, ...patch });
  emit();
  const { speed, ...row } = { ...cur, ...patch };
  void speed;
  void userDb().uploads.update(id, row).catch(() => undefined);
}

/** Start uploading a file. The promise settles when the server has stored it. */
export async function startUpload(file: File | Blob, purpose: 'note' | 'study' | 'avatar' | 'import' | 'cover', name = (file as File).name ?? 'file'): Promise<StoredFile> {
  const id = newId();
  const row: UploadRow = { id, name, size: file.size, type: file.type, purpose, blob: file, status: 'queued', sent: 0, createdAt: Date.now() };
  await userDb().uploads.put(row);
  const { blob, ...view } = row;
  void blob;
  items.set(id, { ...view, speed: 0 });
  emit();
  const p = new Promise<StoredFile>((resolve, reject) => waiters.set(id, [{ resolve, reject }]));
  run(id, file);
  return p;
}

function run(id: string, blob: Blob) {
  const item = items.get(id)!;
  let lastBytes = item.sent;
  let lastAt = Date.now();
  let tusId = item.tusUrl?.split('/').pop();
  const up = new Upload(blob, {
    endpoint: '/api/v1/uploads',
    uploadUrl: item.tusUrl,
    chunkSize: 2 * 1024 * 1024,
    retryDelays: [0, 1000, 3000, 5000, 10000, 20000],
    headers: { 'X-SB': '1' },
    metadata: { filename: item.name, filetype: item.type || 'application/octet-stream', purpose: item.purpose },
    storeFingerprintForResuming: false,
    onUploadUrlAvailable() {
      const url = up.url ?? undefined;
      tusId = url?.split('/').pop();
      setItem(id, { tusUrl: url ?? undefined });
    },
    onProgress(sent) {
      const now = Date.now();
      if (now - lastAt > 500) {
        const speed = ((sent - lastBytes) * 1000) / (now - lastAt);
        lastBytes = sent;
        lastAt = now;
        setItem(id, { sent, speed: items.get(id)!.speed ? items.get(id)!.speed * 0.6 + speed * 0.4 : speed, status: 'uploading' });
      } else {
        const cur = items.get(id);
        if (cur) {
          items.set(id, { ...cur, sent, status: 'uploading' });
          emit();
        }
      }
    },
    async onSuccess() {
      running.delete(id);
      try {
        const res = await get<{ finished: boolean; error?: string; file: StoredFile | null }>(`/uploads/${tusId}/result`);
        if (!res.file) throw new Error(res.error ?? 'The server could not keep that file.');
        setItem(id, { status: 'done', sent: item.size, fileId: res.file.id });
        await userDb().uploads.update(id, { blob: new Blob([]) });
        waiters.get(id)?.forEach((w) => w.resolve(res.file!));
        // Finished uploads leave the tray after a moment.
        setTimeout(() => {
          items.delete(id);
          emit();
          void userDb().uploads.delete(id);
        }, 4000);
      } catch (e) {
        setItem(id, { status: 'error', error: (e as Error).message });
        waiters.get(id)?.forEach((w) => w.reject(e as Error));
      }
      waiters.delete(id);
    },
    onError(err) {
      running.delete(id);
      const msg = (err as { originalResponse?: { getBody(): string } }).originalResponse?.getBody?.();
      let text = err.message;
      try {
        text = JSON.parse(msg ?? '').error.message;
      } catch {
        /* keep the library's message */
      }
      // A cover is only attached by its open editor. Let that editor retry
      // instead of leaving Save pending behind the upload tray.
      if (item.purpose === 'cover') {
        waiters.get(id)?.forEach(w => w.reject(new Error(navigator.onLine ? text : 'Reconnect to save a new photo.')));
        waiters.delete(id);
        void cancel(id);
        return;
      }
      setItem(id, { status: 'error', error: navigator.onLine ? text : 'Waiting for a connection.' });
      if (!navigator.onLine) window.addEventListener('online', () => resume(id), { once: true });
    },
  });
  running.set(id, up);
  setItem(id, { status: 'uploading' });
  up.start();
}

export function pause(id: string) {
  void running.get(id)?.abort();
  running.delete(id);
  setItem(id, { status: 'paused', speed: 0 });
}

export async function resume(id: string) {
  if (running.has(id)) return;
  const row = await userDb().uploads.get(id);
  if (!row) return;
  setItem(id, { status: 'queued', error: undefined });
  run(id, row.blob);
}

export async function cancel(id: string) {
  const up = running.get(id);
  running.delete(id);
  if (up) await up.abort(true).catch(() => undefined);
  items.delete(id);
  emit();
  waiters.get(id)?.forEach((w) => w.reject(new Error('Upload cancelled')));
  waiters.delete(id);
  await userDb().uploads.delete(id);
}

/** After a reload, unfinished uploads continue from where they stopped. */
export async function restoreUploads() {
  if (!hasUserDb()) return;
  const rows = await userDb().uploads.toArray();
  for (const r of rows) {
    if (r.status === 'done') {
      await userDb().uploads.delete(r.id);
      continue;
    }
    const { blob, ...view } = r;
    items.set(r.id, { ...view, speed: 0, status: r.status === 'error' ? 'error' : 'paused' });
    if (r.status === 'uploading' || r.status === 'queued') {
      items.set(r.id, { ...view, speed: 0, status: 'queued' });
      run(r.id, blob);
    }
  }
  emit();
}

export function clearUploads() {
  for (const up of running.values()) void up.abort();
  running.clear();
  items.clear();
  emit();
}

window.addEventListener('beforeunload', (e) => {
  if (activeUploads().length) {
    e.preventDefault();
    e.returnValue = '';
  }
});
