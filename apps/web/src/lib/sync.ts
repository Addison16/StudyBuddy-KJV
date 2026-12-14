import { batchLength } from './syncBatch';
// Saving: every change is written on this device first, then sent to the server in the background.
// Changes from other devices arrive through a small event stream and a pull.
import { useLiveQuery } from 'dexie-react-hooks';
import { useSyncExternalStore } from 'react';
import { newId, type Collection, type SyncRecord } from '@sb/shared';
import { api, ApiError } from './api';
import { userDb, type LocalRecord } from './db';

export type SaveState = 'saved' | 'saving' | 'offline' | 'error';
let state: { status: SaveState; pending: number; message?: string } = { status: 'saved', pending: 0 };
const edits = new Set<string>();
export function editingNote(id: string, active: boolean) {
  if (active) edits.add(id);
  else edits.delete(id);
  setState({});
}
const subs = new Set<() => void>();
function setState(s: Partial<typeof state>) {
  state = { ...state, ...s };
  subs.forEach((f) => f());
}
export function useSaveState() {
  const current = useSyncExternalStore(
    (f) => (subs.add(f), () => subs.delete(f)),
    () => state,
  );
  return edits.size && current.status === 'saved' ? { ...current, status: 'saving' as const } : current;
}

const key = (c: string, id: string) => `${c}/${id}`;

/** Write a record on this device and queue it for the server. */
export async function putRecord(collection: Collection, id: string, data: Record<string, any>, db = userDb()) {
  const now = Date.now();
  await db.transaction('rw', db.records, db.outbox, async () => {
    const existing = await db.records.get([collection, id]);
    const pending = await db.outbox.get(key(collection, id));
    await db.records.put({ collection, id, data, deleted: 0, version: existing?.version ?? 0, updatedAt: now });
    await db.outbox.put({
      key: key(collection, id), collection, id, data, deleted: false,
      baseVersion: pending?.baseVersion ?? existing?.version ?? 0, updatedAt: now, changeId: newId(),
    });
  });
  if (db === userDb()) schedulePush();
}

/**
 * Write a record only if this device holds no live record with that id. The reading log uses it:
 * its ids are built from what happened, so the same act twice, or on two devices, makes one record.
 * Returns false when the record was already there.
 */
export async function putRecordIfNew(collection: Collection, id: string, data: Record<string, any>): Promise<boolean> {
  const db = userDb();
  const now = Date.now();
  const added = await db.transaction('rw', db.records, db.outbox, async () => {
    const existing = await db.records.get([collection, id]);
    if (existing && !existing.deleted) return false;
    const pending = await db.outbox.get(key(collection, id));
    await db.records.put({ collection, id, data, deleted: 0, version: existing?.version ?? 0, updatedAt: now });
    await db.outbox.put({
      key: key(collection, id), collection, id, data, deleted: false,
      baseVersion: pending?.baseVersion ?? existing?.version ?? 0, updatedAt: now, changeId: newId(),
    });
    return true;
  });
  if (added) schedulePush();
  return added;
}

/** All live records of one collection, read once. */
export async function allRecords<T = Record<string, any>>(collection: Collection): Promise<{ id: string; data: T; updatedAt: number }[]> {
  return (await userDb().records.where('collection').equals(collection).toArray())
    .filter((r) => !r.deleted && r.data)
    .map((r) => ({ id: r.id, data: r.data as T, updatedAt: r.updatedAt }));
}

export async function patchRecord(collection: Collection, id: string, patch: Record<string, any>) {
  const existing = await userDb().records.get([collection, id]);
  await putRecord(collection, id, { ...(existing && !existing.deleted ? existing.data : {}), ...patch });
}

export async function deleteRecord(collection: Collection, id: string, db = userDb()) {
  const now = Date.now();
  await db.transaction('rw', db.records, db.outbox, async () => {
    const existing = await db.records.get([collection, id]);
    if (!existing) return;
    const pending = await db.outbox.get(key(collection, id));
    await db.records.put({ ...existing, deleted: 1, updatedAt: now });
    await db.outbox.put({
      key: key(collection, id), collection, id, data: null, deleted: true,
      baseVersion: pending?.baseVersion ?? existing.version, updatedAt: now, changeId: newId(),
    });
  });
  if (db === userDb()) schedulePush();
}

export async function getRecord<T = Record<string, any>>(collection: Collection, id: string): Promise<T | undefined> {
  const r = await userDb().records.get([collection, id]);
  return r && !r.deleted ? (r.data as T) : undefined;
}

/** All live records of one collection, kept current as they change. */
export function useCollection<T = Record<string, any>>(collection: Collection): (T & { id: string; updatedAt: number })[] | undefined {
  return useLiveQuery(
    async () =>
      (await userDb().records.where('collection').equals(collection).toArray())
        .filter((r) => !r.deleted && r.data)
        .map((r) => ({ ...(r.data as T), id: r.id, updatedAt: r.updatedAt })),
    [collection],
  );
}

export function useRecord<T = Record<string, any>>(collection: Collection, id: string | undefined): T | null | undefined {
  return useLiveQuery(async () => {
    if (!id) return null;
    const r = await userDb().records.get([collection, id]);
    return r && !r.deleted ? (r.data as T) : null;
  }, [collection, id]);
}

// ---------------------------------------------------------------- the engine

let pushTimer: ReturnType<typeof setTimeout> | undefined;
// End pending work at account boundaries. A late response cannot start a new
// request with the previous account's outbox and the next account's cookie.
let session: AbortController | undefined;
let running = false;
let again = false;
let events: EventSource | null = null;
let backoff = 2000;

function schedulePush(delay = 400) {
  const signal = session?.signal;
  if (!signal) return;
  clearTimeout(pushTimer);
  pushTimer = setTimeout(() => void syncNow(), delay);
  void userDb().outbox.count().then(n => {
    if (!signal.aborted) setState({ pending: n, status: navigator.onLine ? 'saving' : 'offline' });
  });
}

export async function syncNow(): Promise<void> {
  const signal = session?.signal;
  if (!signal) return;
  if (running) {
    again = true;
    return;
  }
  running = true;
  const db = userDb();
  try {
    // Send what this device changed.
    for (;;) {
      const candidates = await db.outbox.orderBy('updatedAt').filter((e) => !e.failed).limit(200).toArray();
      if (signal.aborted) return;
      if (!candidates.length) break;
      const changes = candidates.map(({ key, failed, ...wire }) => wire);
      const count = batchLength(changes);
      if (!count) {
        const first = candidates[0];
        await db.outbox.where('key').equals(first.key).filter(e => e.changeId === first.changeId).modify({ failed: 'too_large' });
        continue;
      }
      const batch = candidates.slice(0, count);
      const pending = await db.outbox.count();
      if (signal.aborted) return;
      setState({ status: 'saving', pending });
      const res = await api<{ results: { id: string; collection: Collection; version?: number; error?: string }[] }>('/sync/push', {
        signal, body: { changes: changes.slice(0, count) },
      });
      await db.transaction('rw', db.records, db.outbox, async () => {
        for (const sent of batch) {
          const r = res.results.find((x) => x.id === sent.id && x.collection === sent.collection);
          const now = await db.outbox.get(sent.key);
          if (!r) throw new Error('The server did not confirm this change. It will be retried.');
          // A refused change stays queued and marked, so it is neither lost nor overwritten by a pull.
          if (r?.error) {
            if (now && now.changeId === sent.changeId) await db.outbox.update(sent.key, { failed: r.error });
            continue;
          }
          // Only clear the queue entry if nothing new was typed while it was on its way.
          if (now && now.changeId === sent.changeId) await db.outbox.delete(sent.key);
          else if (now && r?.version) await db.outbox.update(sent.key, { baseVersion: r.version });
          if (r?.version) {
            const rec = await db.records.get([sent.collection, sent.id]);
            if (rec) await db.records.update([sent.collection, sent.id], { version: r.version });
          }
        }
      });
    }
    // Bring in what other devices changed.
    let since = ((await db.meta.get('seq'))?.value as number) ?? 0;
    for (;;) {
      const res = await api<{ changes: SyncRecord[]; seq: number; more: boolean; reset?: 'restore' | 'expired' }>(`/sync/pull?since=${since}`, { signal });
      if (signal.aborted) return;
      if (res.reset) {
        await startOver(res.reset, signal);
        if (signal.aborted) return;
        again = true;
        break;
      }
      await db.transaction('rw', db.records, db.outbox, db.meta, async () => {
        for (const c of res.changes) {
          if (await db.outbox.get(key(c.collection, c.id))) continue;
          const rec: LocalRecord = { collection: c.collection, id: c.id, data: c.data, deleted: c.deleted ? 1 : 0, version: c.version, updatedAt: c.updatedAt };
          await db.records.put(rec);
        }
        await db.meta.put({ key: 'seq', value: res.seq });
      });
      since = res.seq;
      if (!res.more) break;
    }
    if (signal.aborted) return;
    backoff = 2000;
    markSynced();
    await flushLater();
    const refused = await db.outbox.filter((e) => !!e.failed).count();
    const pending = await db.outbox.count();
    if (signal.aborted) return;
    if (refused) {
      setState({
        status: 'error', pending,
        message: refused === 1 ? 'One change needs attention. It is still on this device.'
          : `${refused} changes need attention. They are still on this device.`,
      });
    } else {
      setState({ status: pending ? 'saving' : 'saved', pending, message: undefined });
    }
  } catch (e) {
    const offline = e instanceof ApiError && e.status === 0;
    const pending = await db.outbox.count().catch(() => 0);
    if (signal.aborted) return;
    setState({ status: offline ? 'offline' : 'error', message: (e as Error).message, pending });
    if (!(e instanceof ApiError && e.status === 401)) {
      clearTimeout(pushTimer);
      pushTimer = setTimeout(() => void syncNow(), backoff);
      backoff = Math.min(backoff * 2, 60_000);
    }
  } finally {
    if (signal.aborted) return;
    running = false;
    if (again) {
      again = false;
      void syncNow();
    }
  }
}

// ---------------------------------------------------------------- requests that must get through

interface LaterRequest { method: 'PUT' | 'DELETE'; path: string; body?: unknown }
const LATER = 'later:';

/**
 * Sends a request that is not a record change but must still reach the server, such as taking a
 * shared prayer off the group page. It is kept on this device first and sent again after every sync
 * until it goes through, so going offline cannot lose it. A newer request under the same key
 * replaces an older one that has not gone yet.
 */
export async function sendLater(key: string, req: LaterRequest): Promise<void> {
  await userDb().meta.put({ key: LATER + key, value: req });
  await flushLater().catch(() => undefined);
}

let flushing: Promise<void> | null = null;
function flushLater(): Promise<void> {
  const signal = session?.signal;
  if (!signal) return Promise.resolve();
  flushing ??= (async () => {
    const db = userDb();
    try {
      for (const item of await db.meta.where('key').startsWith(LATER).toArray()) {
        const req = item.value as LaterRequest;
        try {
          await api(req.path, { signal, method: req.method, body: req.body });
        } catch (e) {
          if (signal.aborted) return;
          // Offline or the server is struggling: try again after the next sync. Anything else (the
          // group page was turned off, the prayer is already gone) will never go through, so it is dropped.
          if (!(e instanceof ApiError) || e.status === 0 || e.status >= 500) break;
        }
        const now = await db.meta.get(item.key);
        if (now && JSON.stringify(now.value) === JSON.stringify(req)) await db.meta.delete(item.key);
      }
    } finally {
      if (!signal.aborted) flushing = null;
    }
  })();
  return flushing;
}

/**
 * Load everything the server has again. Changes still waiting to be sent are always kept.
 *
 * 'restore': the server was restored from a backup, so it knows less than this device.
 * Whatever this device holds that is newer or missing there is queued to be sent back.
 * Deletions are not sent again, so a restore can bring back something deleted.
 *
 * 'expired': this device was away so long that the server has pruned deletions it never saw.
 * Anything the server no longer has was deleted elsewhere, so it is removed here too.
 */
async function startOver(reason: 'restore' | 'expired', signal: AbortSignal) {
  const sendBack = reason === 'restore';
  const db = userDb();
  const server = new Map<string, SyncRecord>();
  let since = 0;
  let seq = 0;
  for (;;) {
    const res = await api<{ changes: SyncRecord[]; seq: number; more: boolean }>(`/sync/pull?since=${since}`, { signal });
    for (const c of res.changes) server.set(key(c.collection, c.id), c);
    seq = since = res.seq;
    if (!res.more) break;
  }
  await db.transaction('rw', db.records, db.outbox, db.meta, async () => {
    const queue = (r: LocalRecord, baseVersion: number) =>
      db.outbox.put({ key: key(r.collection, r.id), collection: r.collection, id: r.id, data: r.data, deleted: false, baseVersion, updatedAt: r.updatedAt, changeId: newId() });
    for (const local of await db.records.toArray()) {
      const k = key(local.collection, local.id);
      if (await db.outbox.get(k)) continue;
      const s = server.get(k);
      if (!s) {
        if (local.deleted || !sendBack) await db.records.delete([local.collection, local.id]);
        else {
          await db.records.update([local.collection, local.id], { version: 0 });
          await queue(local, 0);
        }
      } else if (sendBack && !local.deleted && local.updatedAt > s.updatedAt) {
        await db.records.update([local.collection, local.id], { version: s.version });
        await queue(local, s.version);
      }
    }
    for (const [k, c] of server) {
      const pending = await db.outbox.get(k);
      if (pending && pending.baseVersion === c.version) continue;
      if (pending) {
        await db.outbox.update(k, { baseVersion: c.version });
        continue;
      }
      await db.records.put({ collection: c.collection, id: c.id, data: c.data, deleted: c.deleted ? 1 : 0, version: c.version, updatedAt: c.updatedAt });
    }
    await db.meta.put({ key: 'seq', value: seq });
  });
}

export function startSync(): Promise<void> {
  if (session) stopSync();
  session = new AbortController();
  const first = syncNow();
  events?.close();
  events = new EventSource('/api/v1/sync/events');
  events.addEventListener('change', () => void syncNow());
  events.addEventListener('hello', () => void syncNow());
  window.addEventListener('online', onOnline);
  window.addEventListener('offline', onOffline);
  document.addEventListener('visibilitychange', onVisible);
  return first;
}
export function stopSync() {
  session?.abort();
  session = undefined;
  running = again = false;
  flushing = null;
  backoff = 2000;
  syncedOnce = false;
  edits.clear();
  setState({ status: 'saved', pending: 0, message: undefined });
  events?.close();
  events = null;
  clearTimeout(pushTimer);
  window.removeEventListener('online', onOnline);
  window.removeEventListener('offline', onOffline);
  document.removeEventListener('visibilitychange', onVisible);
}
const onOnline = () => void syncNow();
const onOffline = () => setState({ status: 'offline' });
const onVisible = () => {
  if (document.visibilityState === 'visible') void syncNow();
};

let syncedOnce = false;
const syncedWaiters: (() => void)[] = [];
function markSynced() {
  if (syncedOnce) return;
  syncedOnce = true;
  syncedWaiters.splice(0).forEach((f) => f());
}
/** Resolves once this device has pulled from the server since the app opened, or after a wait when offline. */
export function whenSyncedOrOffline(ms = 8000): Promise<void> {
  if (syncedOnce) return Promise.resolve();
  return new Promise((resolve) => {
    syncedWaiters.push(resolve);
    setTimeout(resolve, ms);
  });
}

export function useFailedChanges() {
  return useLiveQuery(async () => (await userDb().outbox.filter(e => !!e.failed).toArray()).map(e => ({
    key: e.key, collection: e.collection, id: e.id, reason: e.failed, verse: e.data?.v as number | undefined,
  })), []);
}

export async function retryChanges() {
  await userDb().outbox.filter(e => !!e.failed).modify(e => { delete e.failed; });
  await syncNow();
}

export async function pendingCount() {
  return userDb().outbox.count();
}
