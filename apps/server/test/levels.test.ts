// Levels and the group page against a real server: two devices merge their reading logs,
// and the group page never shows one person's numbers to someone who has not joined, or to anyone while it is off.
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { activityId, chapterVerses, fold, type LogRecord } from '@sb/shared';

const library = join(import.meta.dirname, '../library/content.json');
const dataDir = mkdtempSync(join(tmpdir(), 'sb-levels-test-'));
process.env.DATA_DIR = dataDir;
process.env.LOG_LEVEL = 'silent';

let app: FastifyInstance;
type Method = 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';

/** A browser with its own cookie. */
function agent() {
  let cookie = '';
  return async (method: Method, url: string, payload?: unknown) => {
    const res = await app.inject({ method, url, payload: payload as object, headers: { 'x-sb': '1', cookie } });
    const set = res.headers['set-cookie'];
    if (set) cookie = (Array.isArray(set) ? set[0] : set).split(';')[0];
    return { status: res.statusCode, body: res.body ? (res.json() as any) : null };
  };
}
const pastor = agent();
const phone = agent(); // Sarah's phone
const laptop = agent(); // Sarah's laptop
const tom = agent();

// A day in the past: the server swaps a future edit time for the arrival time, and fold ignores a day that runs ahead of it.
const DAY = 20261124; // a Tuesday
const noon = Date.UTC(2026, 10, 24, 18);
let n = 0;
const chapter = (book: string, ch: number, day = DAY) => ({
  collection: 'activity', id: activityId.chapter(day, book, ch), deleted: false, baseVersion: 0, updatedAt: noon, changeId: `ch${++n}`,
  data: { day, book, ch, src: 'listen', at: noon, hr: 12 },
});
const push = (who: ReturnType<typeof agent>, ...changes: object[]) => who('POST', '/api/v1/sync/push', { changes });
async function logOf(who: ReturnType<typeof agent>): Promise<LogRecord[]> {
  const pull = await who('GET', '/api/v1/sync/pull?since=0');
  return pull.body.changes.filter((c: any) => c.collection === 'activity' && !c.deleted).map((c: any) => ({ id: c.id, data: c.data, updatedAt: c.updatedAt }));
}
async function addPerson(name: string, username: string, who: ReturnType<typeof agent>) {
  const res = await pastor('POST', '/api/v1/admin/users', { displayName: name, username, email: '' });
  await who('POST', '/api/v1/auth/login', { login: username, password: res.body.password });
  await who('POST', '/api/v1/me/password', { next: `${username} chose this password` });
  return res.body.id as string;
}

describe.skipIf(!existsSync(library))('levels and the group page', () => {
  beforeAll(async () => {
    const { buildApp } = await import('../src/index');
    app = await buildApp({ logger: false });
    await pastor('POST', '/api/v1/setup', { admin: { username: 'pastor', displayName: 'Pastor', password: 'a long test password' }, serverName: 'Test', joinMode: 'invite' });
    await addPerson('Sarah', 'sarah', phone);
    await laptop('POST', '/api/v1/auth/login', { login: 'sarah', password: 'sarah chose this password' });
    await addPerson('Tom', 'tom', tom);
  });
  afterAll(async () => {
    await app?.close();
    (await import('../src/db')).closeDb();
    rmSync(dataDir, { recursive: true, force: true });
  });

  it('tells every device that levels are on and the group page is off', async () => {
    const me = await phone('GET', '/api/v1/auth/me');
    expect(me.body.server).toMatchObject({ levels: true, together: false });
  });

  it('merges two devices that read offline, with no chapter counted twice', async () => {
    // Both read John 3 offline on the same day. The phone also read John 4, the laptop John 5.
    await push(phone, chapter('JHN', 3), chapter('JHN', 4));
    await push(laptop, chapter('JHN', 3), chapter('JHN', 5));
    const a = fold(await logOf(phone), { today: DAY, goal: 0 });
    const b = fold(await logOf(laptop), { today: DAY, goal: 0 });
    expect(a.chapters).toBe(3);
    expect(a.points).toBe(chapterVerses('JHN', 3) + chapterVerses('JHN', 4) + chapterVerses('JHN', 5));
    expect(b.points).toBe(a.points);
    expect(b.level).toBe(a.level);
  });

  it('answers "not found" to every group route while the group page is off', async () => {
    for (const [m, url] of [['GET', `/api/v1/group?day=${DAY}`], ['POST', '/api/v1/group/join'], ['POST', '/api/v1/group/leave']] as const) {
      const res = await phone(m, url);
      expect(res.status).toBe(404);
      expect(JSON.stringify(res.body)).not.toMatch(/Sarah|Tom|chapters|level/);
    }
  });

  it('lets only an admin set the goal', async () => {
    expect((await phone('PUT', '/api/v1/admin/group/goal', { name: 'x', target: 5, startDay: '20261101' })).status).toBe(403);
    const set = await pastor('PUT', '/api/v1/admin/group/goal', { name: 'Ten chapters together', target: 10, startDay: '20261101', endDay: '20261130' });
    expect(set.status).toBe(200);
    expect((await pastor('PATCH', '/api/v1/admin/settings', { together: { enabled: true } })).status).toBe(200);
    expect((await tom('GET', '/api/v1/auth/me')).body.server.together).toBe(true);
  });

  it('shows someone who has not joined the goal and a head count, and no names', async () => {
    await phone('POST', '/api/v1/group/join');
    const page = await tom('GET', `/api/v1/group?day=${DAY}`);
    expect(page.status).toBe(200);
    expect(page.body).toMatchObject({ joined: false, people: 1, goal: { name: 'Ten chapters together', target: 10, total: 3, state: 'open' } });
    expect(page.body.members).toBeUndefined();
    expect(JSON.stringify(page.body)).not.toMatch(/Sarah/);
  });

  it('shows people who joined the list by name, with four facts a row', async () => {
    await tom('POST', '/api/v1/group/join');
    await push(tom, chapter('PSA', 23));
    const page = await tom('GET', `/api/v1/group?day=${DAY}`);
    expect(page.body.joined).toBe(true);
    expect(page.body.goal.total).toBe(4);
    expect(page.body.members).toEqual([
      { name: 'Sarah', level: expect.any(Number), stage: expect.any(String), weekChapters: 3 },
      { name: 'Tom', level: 1, stage: 'Seed', weekChapters: 1 },
    ]);
    const text = JSON.stringify(page.body);
    expect(text).not.toMatch(/points|counted|userId|user_id/);
  });

  it('never lowers the total when someone clears their history or leaves', async () => {
    // Sarah clears her history: her chapters are deleted.
    const log = await logOf(phone);
    await push(phone, ...log.map((r) => ({ collection: 'activity', id: r.id, data: null, deleted: true, baseVersion: 1, updatedAt: Date.now(), changeId: `del${++n}` })));
    expect((await tom('GET', `/api/v1/group?day=${DAY}`)).body.goal.total).toBe(4);
    await tom('POST', '/api/v1/group/leave');
    const page = await phone('GET', `/api/v1/group?day=${DAY}`);
    expect(page.body.goal.total).toBe(4);
    expect(page.body.people).toBe(1);
    expect(page.body.members.map((m: any) => m.name)).toEqual(['Sarah']);
  });

  it('marks the goal reached and credits those joined with a chapter counted', async () => {
    await push(laptop, ...['JHN:6', 'JHN:7', 'JHN:8', 'JHN:9', 'JHN:10', 'JHN:11'].map((k) => chapter(k.split(':')[0], Number(k.split(':')[1]))));
    const page = await phone('GET', `/api/v1/group?day=${DAY}`);
    expect(page.body.goal).toMatchObject({ total: 10, state: 'reached', reachedDay: String(DAY) });
    expect(page.body.credits).toEqual([{ id: `o:${page.body.goal.id}`, name: 'Ten chapters together', target: 10, reachedDay: String(DAY) }]);
    // Tom left before it was reached, so he has no credit.
    await tom('POST', '/api/v1/group/join');
    expect((await tom('GET', `/api/v1/group?day=${DAY}`)).body.credits).toEqual([]);
  });

  it('adds nothing to the total when someone leaves and joins again', async () => {
    // Tom left with one chapter counted and came back above. His chapter is in the total once.
    expect((await tom('GET', `/api/v1/group?day=${DAY}`)).body.goal.total).toBe(10);
    for (let i = 0; i < 3; i++) {
      await tom('POST', '/api/v1/group/leave');
      await tom('POST', '/api/v1/group/join');
    }
    const page = await tom('GET', `/api/v1/group?day=${DAY}`);
    expect(page.body.goal.total).toBe(10);
    expect(page.body.members.map((m: any) => m.name)).toEqual(['Sarah', 'Tom']);
    // Chapters read while away count once on return.
    await tom('POST', '/api/v1/group/leave');
    await push(tom, chapter('PSA', 1));
    await tom('POST', '/api/v1/group/join');
    expect((await tom('GET', `/api/v1/group?day=${DAY}`)).body.goal.total).toBe(11);
    // A chapter synced just before leaving still counts, though no one asked for the page in between.
    await push(tom, chapter('PSA', 2));
    await tom('POST', '/api/v1/group/leave');
    expect((await phone('GET', `/api/v1/group?day=${DAY}`)).body.goal.total).toBe(12);
    await tom('POST', '/api/v1/group/join');
  });

  it('shows the admin a total and a head count, never a name', async () => {
    const res = await pastor('GET', `/api/v1/admin/group?day=${DAY}`);
    expect(res.body).toMatchObject({ enabled: true, people: 2, goal: { state: 'reached', total: 12 } });
    expect(JSON.stringify(res.body)).not.toMatch(/Sarah|Tom/);
  });

  it('takes a person off the list when they turn the game off, and keeps what they added', async () => {
    const before = (await phone('GET', `/api/v1/group?day=${DAY}`)).body.goal.total;
    // Tom turns levels and achievements Off on a device that syncs the setting but never calls leave.
    await push(tom, { collection: 'prefs', id: 'game', deleted: false, baseVersion: 0, updatedAt: Date.now(), changeId: `off${++n}`, data: { mode: 'off', asked: true, goal: 1, joined: true } });
    const page = await phone('GET', `/api/v1/group?day=${DAY}`);
    expect(page.body.members.map((m: any) => m.name)).toEqual(['Sarah']);
    expect(page.body.people).toBe(1);
    expect(page.body.goal.total).toBe(before);
    expect((await tom('GET', `/api/v1/group?day=${DAY}`)).body).toMatchObject({ joined: false });
  });

  it('closes the group page again when levels are turned off for the server', async () => {
    await pastor('PATCH', '/api/v1/admin/settings', { levels: { enabled: false } });
    expect((await phone('GET', `/api/v1/group?day=${DAY}`)).status).toBe(404);
    expect((await phone('GET', '/api/v1/auth/me')).body.server).toMatchObject({ levels: false, together: false });
  });
});
