// The sync rules, tested against a real server on a throwaway data folder.
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';

const library = join(import.meta.dirname, '../library/content.json');
const dataDir = mkdtempSync(join(tmpdir(), 'sb-test-'));
process.env.DATA_DIR = dataDir;
process.env.LOG_LEVEL = 'silent';

let app: FastifyInstance;
let cookie = '';

async function call(method: 'GET' | 'POST', url: string, payload?: unknown) {
  const res = await app.inject({ method, url, payload: payload as object, headers: { 'x-sb': '1', cookie } });
  const set = res.headers['set-cookie'];
  if (set) cookie = (Array.isArray(set) ? set[0] : set).split(';')[0];
  return { status: res.statusCode, body: res.json() as any };
}

let n = 0;
const change = (over: Record<string, unknown>) => ({
  collection: 'notes', id: 'note-1', data: { text: 'hello' }, deleted: false, baseVersion: 0,
  updatedAt: Date.now(), changeId: `c${++n}`, ...over,
});
const push = (...changes: Record<string, unknown>[]) => call('POST', '/api/v1/sync/push', { changes });

// The server needs the built study library; "pnpm data" makes it.
describe.skipIf(!existsSync(library))('sync', () => {
  beforeAll(async () => {
    const { buildApp } = await import('../src/index');
    app = await buildApp({ logger: false });
    const res = await call('POST', '/api/v1/setup', {
      admin: { username: 'tester', displayName: 'Tester', password: 'a long test password' },
      serverName: 'Test', joinMode: 'invite',
    });
    expect(res.status).toBe(200);
  });

  afterAll(async () => {
    await app?.close();
    (await import('../src/db')).closeDb();
    rmSync(dataDir, { recursive: true, force: true });
  });

  it('refuses requests without the safety header', async () => {
    const res = await app.inject({ method: 'POST', url: '/api/v1/sync/push', payload: { changes: [] }, headers: { cookie } });
    expect(res.statusCode).toBe(403);
  });

  it('stores a new record at version 1 and returns it on pull', async () => {
    const { body } = await push(change({}));
    expect(body.results[0]).toMatchObject({ id: 'note-1', version: 1 });
    const pull = await call('GET', '/api/v1/sync/pull?since=0');
    expect(pull.body.changes.map((c: any) => c.id)).toContain('note-1');
  });

  it('applies the same change only once when it is sent twice', async () => {
    const c = change({ id: 'note-2' });
    const a = await push(c);
    const b = await push(c);
    expect(b.body.results[0].version).toBe(a.body.results[0].version);
  });

  it('accepts an edit made on top of the current version', async () => {
    const { body } = await push(change({ data: { text: 'edited' }, baseVersion: 1 }));
    expect(body.results[0].version).toBe(2);
  });

  it('keeps both versions of a note when two devices edit it at once', async () => {
    // Both devices started from version 2. The first edit lands, then the second arrives stale.
    await push(change({ data: { text: 'from the phone' }, baseVersion: 2, updatedAt: Date.now() - 1000 }));
    const { body } = await push(change({ data: { text: 'from the laptop' }, baseVersion: 2 }));
    expect(body.results[0].conflict).toBe(true);
    const pull = await call('GET', '/api/v1/sync/pull?since=0');
    const rec = pull.body.changes.find((c: any) => c.id === 'note-1');
    expect(rec.data.text).toBe('from the laptop');
    expect(rec.data._conflict.data.text).toBe('from the phone');
  });

  it('lets the later edit win for other collections', async () => {
    await push(change({ collection: 'highlights', id: 'h1', data: { color: 'gold' } }));
    await push(change({ collection: 'highlights', id: 'h1', data: { color: 'green' }, baseVersion: 1 }));
    // An older edit made from version 1 arrives late and is not applied.
    const { body } = await push(change({ collection: 'highlights', id: 'h1', data: { color: 'blue' }, baseVersion: 1, updatedAt: Date.now() - 60_000 }));
    expect(body.results[0].kept).toBe(true);
  });

  it('keeps an edit when another device deletes the record without having seen it', async () => {
    await push(change({ id: 'note-3', data: { text: 'v1' } }));
    await push(change({ id: 'note-3', data: { text: 'v2' }, baseVersion: 1 }));
    const { body } = await push(change({ id: 'note-3', data: null, deleted: true, baseVersion: 1 }));
    expect(body.results[0].kept).toBe(true);
    const pull = await call('GET', '/api/v1/sync/pull?since=0');
    const rec = pull.body.changes.find((c: any) => c.id === 'note-3');
    expect(rec.deleted).toBe(false);
    expect(rec.data.text).toBe('v2');
  });

  it('deletes when the device had the latest version', async () => {
    const { body } = await push(change({ id: 'note-3', data: null, deleted: true, baseVersion: 2 }));
    expect(body.results[0].version).toBe(3);
  });

  it('pulls only what changed since the last sequence number', async () => {
    const first = await call('GET', '/api/v1/sync/pull?since=0');
    await push(change({ id: 'note-4' }));
    const next = await call('GET', `/api/v1/sync/pull?since=${first.body.seq}`);
    expect(next.body.changes.map((c: any) => c.id)).toEqual(['note-4']);
  });

  it('replaces an edit time far in the future with the arrival time', async () => {
    await push(change({ id: 'note-5', updatedAt: Date.now() + 365 * 24 * 3600 * 1000 }));
    const pull = await call('GET', '/api/v1/sync/pull?since=0');
    const rec = pull.body.changes.find((c: any) => c.id === 'note-5');
    expect(rec.updatedAt).toBeLessThanOrEqual(Date.now());
  });

  it('tells a device to start over when it has seen more than the server holds, as after a restore', async () => {
    const res = await call('GET', '/api/v1/sync/pull?since=999999');
    expect(res.body).toMatchObject({ reset: 'restore', seq: 0, changes: [] });
  });

  it('lets the AI read a person\'s notes on a passage only when they allow it', async () => {
    const { runTool } = await import('../src/ai/tools');
    const me = await call('GET', '/api/v1/auth/me');
    await push(change({ id: 'note-ai', data: { v: 43003016, end: 43003016, text: 'God so loved the world' } }));
    const ctx = { userId: me.body.user.id, allowNotes: true };
    expect(runTool('get_my_notes', { reference: 'John 3' }, ctx).text).toContain('God so loved the world');
    expect(runTool('get_my_notes', { reference: 'John 4' }, ctx).text).toBe('No notes on that passage.');
    expect(runTool('get_my_notes', { reference: 'John 3' }, { ...ctx, allowNotes: false }).text).not.toContain('loved');
  });

  it('tells a device to start over when deletions it never saw have been pruned', async () => {
    const { pruneTombstones } = await import('../src/routes/sync');
    const before = (await call('GET', '/api/v1/sync/pull?since=0')).body.seq;
    await push(change({ id: 'note-gone' }));
    await push(change({ id: 'note-gone', data: null, deleted: true, baseVersion: 1 }));
    pruneTombstones(-60_000);
    const stale = await call('GET', `/api/v1/sync/pull?since=${before}`);
    expect(stale.body).toMatchObject({ reset: 'expired', seq: 0 });
    const head = (await call('GET', '/api/v1/sync/pull?since=0')).body;
    expect(head.changes.some((c: any) => c.id === 'note-gone')).toBe(false);
    const current = await call('GET', `/api/v1/sync/pull?since=${head.seq}`);
    expect(current.body.reset).toBeUndefined();
  });

  it('keeps one person\'s records away from another', async () => {
    const mine = cookie;
    cookie = '';
    const res = await call('GET', '/api/v1/sync/pull?since=0');
    expect(res.status).toBe(401);
    cookie = mine;
  });
});
