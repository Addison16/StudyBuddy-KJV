// Admin account management, forced password changes, and the review board, against a real server.
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';

const library = join(import.meta.dirname, '../library/content.json');
const dataDir = mkdtempSync(join(tmpdir(), 'sb-admin-test-'));
process.env.DATA_DIR = dataDir;
process.env.LOG_LEVEL = 'silent';

let app: FastifyInstance;

/** A browser with its own cookie. */
function agent() {
  let cookie = '';
  return async (method: 'GET' | 'POST' | 'PATCH', url: string, payload?: unknown) => {
    const res = await app.inject({ method, url, payload: payload as object, headers: { 'x-sb': '1', cookie } });
    const set = res.headers['set-cookie'];
    if (set) cookie = (Array.isArray(set) ? set[0] : set).split(';')[0];
    return { status: res.statusCode, body: res.json() as any };
  };
}

const admin = agent();
const sarah = agent();
const study = { title: 'Walking with God', promise: 'A short study.', depth: 1, sessions: [{ title: 'Enoch', blocks: [{ type: 'read', ref: 'Genesis 5:21-24' }] }] };

describe.skipIf(!existsSync(library))('admin', () => {
  let sarahId = '';
  let password = '';
  let studyId = '';

  beforeAll(async () => {
    const { buildApp } = await import('../src/index');
    app = await buildApp({ logger: false });
    const res = await admin('POST', '/api/v1/setup', {
      admin: { username: 'pastor', displayName: 'Pastor', password: 'a long test password' },
      serverName: 'Test', joinMode: 'invite',
    });
    expect(res.status).toBe(200);
  });

  afterAll(async () => {
    await app?.close();
    (await import('../src/db')).closeDb();
    rmSync(dataDir, { recursive: true, force: true });
  });

  it('adds a person with a temporary password', async () => {
    const res = await admin('POST', '/api/v1/admin/users', { displayName: 'Sarah', username: 'sarah', email: '' });
    expect(res.status).toBe(200);
    sarahId = res.body.id;
    password = res.body.password;
    expect(password).toMatch(/^[a-z]+-[a-z]+-[a-z]+-[a-z]+-\d+$/);
  });

  it('makes them choose a new password before anything else', async () => {
    const login = await sarah('POST', '/api/v1/auth/login', { login: 'sarah', password });
    expect(login.body.user.mustChangePassword).toBe(true);
    expect((await sarah('GET', '/api/v1/auth/me')).status).toBe(200);
    const blocked = await sarah('GET', '/api/v1/studies');
    expect(blocked.status).toBe(403);
    expect(blocked.body.error.code).toBe('password_change_required');
    expect((await sarah('POST', '/api/v1/me/password', { next: password })).status).toBe(400);
    expect((await sarah('POST', '/api/v1/me/password', { next: 'sarah chose this one' })).status).toBe(200);
    expect((await sarah('GET', '/api/v1/studies')).status).toBe(200);
    expect((await sarah('GET', '/api/v1/auth/me')).body.user.mustChangePassword).toBe(false);
  });

  it('lets an admin edit a person', async () => {
    const res = await admin('PATCH', `/api/v1/admin/users/${sarahId}`, { displayName: 'Sarah H', email: 'sarah@example.org' });
    expect(res.status).toBe(200);
    const list = await admin('GET', '/api/v1/admin/users');
    expect(list.body.users.find((u: any) => u.id === sarahId)).toMatchObject({ displayName: 'Sarah H', email: 'sarah@example.org', mustChangePassword: false });
  });

  it('resets a password, signs the person out, and asks for a new one at next sign-in', async () => {
    const reset = await admin('POST', `/api/v1/admin/users/${sarahId}/password`, {});
    expect(reset.status).toBe(200);
    expect((await sarah('GET', '/api/v1/auth/me')).status).toBe(401);
    const login = await sarah('POST', '/api/v1/auth/login', { login: 'sarah', password: reset.body.password });
    expect(login.body.user.mustChangePassword).toBe(true);
    expect((await sarah('POST', '/api/v1/me/password', { next: 'sarah chose again' })).status).toBe(200);
  });

  it('requires the latest successful save for either audience', async () => {
    const made = await sarah('POST', '/api/v1/studies', { study });
    const url = `/api/v1/studies/${made.body.id}`;
    const original = (await sarah('GET', url + '?draft=1')).body;
    expect(original.revision).toBe(made.body.revision);
    const saved = await sarah('PUT', url, { study: { ...study, title: 'Revised' }, expected: original.revision });
    expect((await sarah('PUT', url, { study, expected: original.revision })).status).toBe(409);
    expect((await sarah('PUT', url, { study: { ...study, tags: ['a'.repeat(42)] } })).status).toBe(400);
    expect((await sarah('GET', url + '?draft=1')).body.revision).toBe(saved.body.revision);
    for (const visibility of ['private', 'public']) {
      expect((await sarah('POST', url + '/publish', { visibility })).status).toBe(400);
      expect((await sarah('POST', url + '/publish', { visibility, revision: made.body.revision })).status).toBe(409);
    }
    const done = await sarah('POST', url + '/publish', { visibility: 'private', revision: saved.body.revision });
    expect(done.body.version).toBe(1);
    expect((await sarah('GET', url + '?draft=1')).body.isDraftChanged).toBe(false);
    await sarah('PUT', url, { study, expected: saved.body.revision });
    expect((await sarah('GET', url + '?draft=1')).body.isDraftChanged).toBe(true);
    expect((await sarah('GET', url)).body.study.title).toBe('Revised');
  });

  it('publishes a shared study straight away', async () => {
    const made = await sarah('POST', '/api/v1/studies', { study });
    studyId = made.body.id;
    const pub = await sarah('POST', `/api/v1/studies/${studyId}/publish`, { visibility: 'public', revision: made.body.revision });
    expect(pub.body.visibility).toBe('public');
    const board = await admin('GET', '/api/v1/admin/board');
    expect(board.body.items[0]).toMatchObject({ kind: 'study', id: studyId, live: true, review: 'draft', author: 'Sarah H' });
  });

  it('takes a study down with a reason the author receives', async () => {
    expect((await admin('POST', `/api/v1/admin/board/study/${studyId}/takedown`, { reason: '' })).status).toBe(400);
    const res = await admin('POST', `/api/v1/admin/board/study/${studyId}/takedown`, { reason: 'Session 1 needs a second passage.' });
    expect(res.status).toBe(200);
    const notices = await sarah('GET', '/api/v1/me/notices');
    expect(notices.body.unread).toBe(1);
    expect(notices.body.notices[0].body).toContain('Session 1 needs a second passage.');
    const mine = await sarah('GET', `/api/v1/studies/${studyId}`);
    expect(mine.body.summary).toMatchObject({ visibility: 'private', takedown: { reason: 'Session 1 needs a second passage.', by: 'Pastor' } });
    const board = await admin('GET', '/api/v1/admin/board');
    expect(board.body.items.find((i: any) => i.id === studyId)).toMatchObject({ live: false });
    await sarah('POST', `/api/v1/me/notices/${notices.body.notices[0].id}/read`);
    expect((await sarah('GET', '/api/v1/me/notices')).body.unread).toBe(0);
  });

  it('puts a study back and tells the author', async () => {
    await admin('POST', `/api/v1/admin/board/study/${studyId}/restore`);
    const mine = await sarah('GET', `/api/v1/studies/${studyId}`);
    expect(mine.body.summary).toMatchObject({ visibility: 'public', takedown: null });
    expect((await sarah('GET', '/api/v1/me/notices')).body.notices[0].title).toContain('back up');
  });
});
