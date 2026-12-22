// Prayer requests shared with the group page: only people who joined see them, "I prayed" counts each
// person once a day, a writer can change or withdraw their own, and an admin can take one down.
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';

const library = join(import.meta.dirname, '../library/content.json');
const dataDir = mkdtempSync(join(tmpdir(), 'sb-prayers-test-'));
process.env.DATA_DIR = dataDir;
process.env.LOG_LEVEL = 'silent';

let app: FastifyInstance;
type Method = 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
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
const sarah = agent();
const tom = agent();
const DAY = '20261124';
async function addPerson(name: string, username: string, who: ReturnType<typeof agent>) {
  const res = await pastor('POST', '/api/v1/admin/users', { displayName: name, username, email: '' });
  await who('POST', '/api/v1/auth/login', { login: username, password: res.body.password });
  await who('POST', '/api/v1/me/password', { next: `${username} chose this password` });
}

describe.skipIf(!existsSync(library))('prayer requests on the group page', () => {
  beforeAll(async () => {
    const { buildApp } = await import('../src/index');
    app = await buildApp({ logger: false });
    await pastor('POST', '/api/v1/setup', { admin: { username: 'pastor', displayName: 'Pastor', password: 'a long test password' }, serverName: 'Test', joinMode: 'invite' });
    await addPerson('Sarah', 'sarah', sarah);
    await addPerson('Tom', 'tom', tom);
  });
  afterAll(async () => {
    await app?.close();
    (await import('../src/db')).closeDb();
    rmSync(dataDir, { recursive: true, force: true });
  });

  it('answers "not found" while the group page is off', async () => {
    expect((await sarah('GET', '/api/v1/group/prayers')).status).toBe(404);
    expect((await sarah('PUT', '/api/v1/group/prayers/prayer-1', { text: 'For my mother' })).status).toBe(404);
  });

  it('lets only people who joined share and see requests', async () => {
    await pastor('PATCH', '/api/v1/admin/settings', { together: { enabled: true } });
    expect((await sarah('PUT', '/api/v1/group/prayers/prayer-1', { text: 'For my mother' })).status).toBe(403);
    await sarah('POST', '/api/v1/group/join');
    expect((await sarah('PUT', '/api/v1/group/prayers/prayer-1', { text: 'For my mother, who is in hospital', ref: 'James 5:15' })).status).toBe(200);
    const notJoined = await tom('GET', '/api/v1/group/prayers');
    expect(notJoined.status).toBe(403);
    expect(JSON.stringify(notJoined.body)).not.toMatch(/mother/);
    await tom('POST', '/api/v1/group/join');
    const list = (await tom('GET', `/api/v1/group/prayers?day=${DAY}`)).body.prayers;
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ id: 'prayer-1', name: 'Sarah', mine: false, text: 'For my mother, who is in hospital', ref: 'James 5:15', prayed: 0, prayedToday: false });
  });

  it('counts "I prayed" once a day for each person, without names', async () => {
    await tom('POST', `/api/v1/group/prayers/prayer-1/prayed?day=${DAY}`);
    await tom('POST', `/api/v1/group/prayers/prayer-1/prayed?day=${DAY}`);
    const p = (await sarah('GET', `/api/v1/group/prayers?day=${DAY}`)).body.prayers[0];
    expect(p).toMatchObject({ mine: true, prayed: 1, prayedToday: false });
    expect(JSON.stringify(p)).not.toMatch(/Tom/);
    expect((await tom('GET', `/api/v1/group/prayers?day=${DAY}`)).body.prayers[0].prayedToday).toBe(true);
  });

  it('lets only the writer change a request, and shows answered ones last', async () => {
    expect((await tom('PUT', '/api/v1/group/prayers/prayer-1', { text: 'changed by Tom' })).status).toBe(404);
    await tom('PUT', '/api/v1/group/prayers/prayer-2', { text: 'A new job' });
    await sarah('PUT', '/api/v1/group/prayers/prayer-1', { text: 'For my mother, who is in hospital', answeredAt: Date.now(), answer: 'She came home on Sunday.' });
    const list = (await tom('GET', '/api/v1/group/prayers')).body.prayers;
    expect(list.map((p: any) => p.id)).toEqual(['prayer-2', 'prayer-1']);
    expect(list[1].answer).toBe('She came home on Sunday.');
  });

  it('hides a request when its writer leaves, and shows it again when they come back', async () => {
    await tom('POST', '/api/v1/group/leave');
    expect((await sarah('GET', '/api/v1/group/prayers')).body.prayers.map((p: any) => p.id)).toEqual(['prayer-1']);
    await tom('POST', '/api/v1/group/join');
    expect((await sarah('GET', '/api/v1/group/prayers')).body.prayers).toHaveLength(2);
  });

  it('lets the writer withdraw a request and an admin take one down, and no one else', async () => {
    expect((await sarah('DELETE', '/api/v1/group/prayers/prayer-2')).status).toBe(404);
    expect((await pastor('DELETE', '/api/v1/group/prayers/prayer-2')).status).toBe(200);
    expect((await sarah('DELETE', '/api/v1/group/prayers/prayer-1')).status).toBe(200);
    expect((await tom('GET', '/api/v1/group/prayers')).body.prayers).toEqual([]);
  });
});
