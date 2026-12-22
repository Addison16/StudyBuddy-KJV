// Optional email: a reset link by email that does not reveal who has an account, emailed invites and
// reset links from the admin, and reading reminders only for people who asked, at most once a day,
// skipped on days they read, and stopped by the link in the email.
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';

const library = join(import.meta.dirname, '../library/content.json');
const dataDir = mkdtempSync(join(tmpdir(), 'sb-email-test-'));
process.env.DATA_DIR = dataDir;
process.env.LOG_LEVEL = 'silent';
process.env.SMTP_URL = 'memory';
process.env.PUBLIC_URL = 'https://bible.example';

let app: FastifyInstance;
let mail: typeof import('../src/mail');
type Method = 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
function agent() {
  let cookie = '';
  return async (method: Method, url: string, payload?: unknown) => {
    const res = await app.inject({ method, url, payload: payload as object, headers: { 'x-sb': '1', cookie } });
    const set = res.headers['set-cookie'];
    if (set) cookie = (Array.isArray(set) ? set[0] : set).split(';')[0];
    return { status: res.statusCode, body: res.body ? (res.headers['content-type']?.toString().includes('json') ? (res.json() as any) : res.body) : null };
  };
}
const pastor = agent();
const ruth = agent();
const anon = agent();
let ruthId = '';
const linkIn = (text: string) => /https?:\/\/\S+/.exec(text)?.[0] ?? '';

describe.skipIf(!existsSync(library))('optional email', () => {
  beforeAll(async () => {
    const { buildApp } = await import('../src/index');
    mail = await import('../src/mail');
    app = await buildApp({ logger: false });
    await pastor('POST', '/api/v1/setup', { admin: { username: 'pastor', displayName: 'Pastor', email: 'pastor@example.com', password: 'a long test password' }, serverName: 'Grace', joinMode: 'invite' });
    const res = await pastor('POST', '/api/v1/admin/users', { displayName: 'Ruth', username: 'ruth', email: 'ruth@example.com' });
    ruthId = res.body.id;
    await ruth('POST', '/api/v1/auth/login', { login: 'ruth', password: res.body.password });
    await ruth('POST', '/api/v1/me/password', { next: 'ruth chose this password' });
  });
  afterAll(async () => {
    await app?.close();
    (await import('../src/db')).closeDb();
    rmSync(dataDir, { recursive: true, force: true });
  });

  it('says the server sends email', async () => {
    expect((await anon('GET', '/api/v1/setup/status')).body.email).toBe(true);
  });

  it('emails a reset link that works, and answers the same for an unknown account', async () => {
    mail.sentMail.length = 0;
    const known = await anon('POST', '/api/v1/auth/forgot', { login: 'ruth@example.com' });
    const unknown = await anon('POST', '/api/v1/auth/forgot', { login: 'nobody' });
    expect(known.status).toBe(200);
    expect(unknown.body).toEqual(known.body);
    expect(mail.sentMail).toHaveLength(1);
    expect(mail.sentMail[0].to).toBe('ruth@example.com');
    const token = linkIn(mail.sentMail[0].text).split('/reset/')[1];
    expect((await anon('GET', `/api/v1/auth/reset/${token}`)).body.valid).toBe(true);
    expect((await anon('POST', '/api/v1/auth/reset', { token, password: 'a brand new password' })).status).toBe(200);
    expect((await anon('POST', '/api/v1/auth/reset', { token, password: 'a brand new password' })).status).toBe(400);
  });

  it('lets an admin email an invite and a reset link, and send a test', async () => {
    mail.sentMail.length = 0;
    const inv = await pastor('POST', '/api/v1/admin/invites', { note: 'Naomi' });
    expect((await pastor('POST', `/api/v1/admin/invites/${inv.body.code}/send`, { to: 'naomi@example.com', message: 'Come and read with us.' })).status).toBe(200);
    expect(mail.sentMail[0].subject).toBe('Pastor invited you to Grace');
    expect(mail.sentMail[0].text).toContain(`/join/${inv.body.code}`);
    expect((await pastor('POST', `/api/v1/admin/users/${ruthId}/reset-link`, { send: true })).body.sent).toBe(true);
    expect(mail.sentMail[1].to).toBe('ruth@example.com');
    expect((await pastor('POST', '/api/v1/admin/email/test')).body.to).toBe('pastor@example.com');
    // Ruth was signed out everywhere by her reset above; signed in or not, she cannot send one.
    expect([401, 403]).toContain((await ruth('POST', '/api/v1/admin/email/test')).status);
  });

  it('reminds only someone who asked, once a day, not on a day they read, and stops by the link', async () => {
    mail.sentMail.length = 0;
    const evening = Date.UTC(2026, 11, 7, 20, 0);
    expect(await mail.sendReminders('https://bible.example', evening)).toBe(0);
    await ruth('POST', '/api/v1/auth/login', { login: 'ruth', password: 'a brand new password' });
    expect((await ruth('PUT', '/api/v1/me/reminders', { on: true, hour: 19, tz: 'UTC' })).body.on).toBe(true);
    expect(await mail.sendReminders('https://bible.example', Date.UTC(2026, 11, 7, 18, 0))).toBe(0);
    expect(await mail.sendReminders('https://bible.example', evening)).toBe(1);
    expect(await mail.sendReminders('https://bible.example', evening + 30 * 60 * 1000)).toBe(0);
    expect(mail.sentMail[0].to).toBe('ruth@example.com');

    const stop = /https:\/\/bible\.example(\/api\/v1\/email\/stop\?\S+)/.exec(mail.sentMail[0].text)![1];
    const page = await anon('GET', stop);
    expect(page.body).toContain('Reading reminders are off');
    expect((await ruth('GET', '/api/v1/me/reminders')).body.on).toBe(false);
    expect((await anon('GET', `/api/v1/email/stop?u=${ruthId}&t=wrong`)).body).toContain('not valid');

    // The next day she reads at noon, so the evening passes with no reminder.
    await ruth('PUT', '/api/v1/me/reminders', { on: true, hour: 19, tz: 'UTC' });
    const { run } = await import('../src/db');
    const noon = Date.UTC(2026, 11, 8, 12, 0);
    run("INSERT INTO records(user_id, collection, id, data, version, updated_at, seq) VALUES(?, 'activity', 'a1', '{}', 1, ?, 1)", ruthId, noon);
    expect(await mail.sendReminders('https://bible.example', Date.UTC(2026, 11, 8, 20, 0))).toBe(0);

    // Reading is counted by her own day: read just after midnight, she is not reminded that evening.
    await ruth('PUT', '/api/v1/me/reminders', { on: true, hour: 23, tz: 'America/Chicago' });
    run("INSERT INTO records(user_id, collection, id, data, version, updated_at, seq) VALUES(?, 'activity', 'a0', '{}', 1, ?, 1)", ruthId, Date.UTC(2026, 11, 9, 7, 0)); // 1 AM in Chicago
    expect(await mail.sendReminders('https://bible.example', Date.UTC(2026, 11, 10, 5, 30))).toBe(0); // 11:30 PM
    // And reading yesterday does not count for today.
    expect(await mail.sendReminders('https://bible.example', Date.UTC(2026, 11, 11, 5, 30))).toBe(1);
    expect(mail.localNow('America/Chicago', Date.UTC(2026, 11, 10, 5, 30))).toMatchObject({ day: '2026-12-09', hour: 23, dayStart: Date.UTC(2026, 11, 9, 6, 0) });
  });
});
