import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { strFromU8, strToU8, zipSync } from 'fflate';
import { expect, it } from 'vitest';
import { COVER_PRESETS, newId, type StudySummary } from '@sb/shared';

const study = {
  format: 1, title: 'Hope', depth: 1, promise: 'A short study',
  sessions: [{ title: 'The gospel', blocks: [{ type: 'read', ref: 'John 3:16' }] }],
};
const art = (preset: string) => join(import.meta.dirname, '../../web/src/styles/covers', preset + '.webp');
const content = join(import.meta.dirname, '../library/content.json');
const dir = mkdtempSync(join(tmpdir(), 'sb-covers-'));
process.env.DATA_DIR = dir;
process.env.LOG_LEVEL = 'silent';

it('supports old studies and only accepts known images and bounded adjustments', async () => {
  const { studySchema } = await import('../src/routes/studies');
  expect(studySchema.parse(study)).toEqual(study);
  for (const preset of COVER_PRESETS) {
    expect(existsSync(art(preset))).toBe(true);
    const cover = { preset, x: 0, y: 100, zoom: 250, tone: 'warm' };
    expect(studySchema.parse({ ...study, cover }).cover).toEqual(cover);
  }
  for (const cover of [{ preset: '../test' }, { fileId: '/images/test' }, { url: 'https://example.org/' },
    { preset: 'bible', fileId: newId() }, { preset: 'dove', zoom: 99 }, { preset: 'dove', zoom: 251 },
    { preset: 'scroll', x: -1 }, { preset: 'olive', y: 101 }, { preset: 'path', tone: 'unknown' }]) {
    expect(studySchema.safeParse({ ...study, cover }).success).toBe(false);
  }
});

it.skipIf(!existsSync(content))('protects unpublished photos, keeps the published version stable and carries covers between studies', async () => {
  const { buildApp } = await import('../src/index');
  const { storeFileFromBuffer } = await import('../src/routes/uploads');
  const { unpackStudyFile } = await import('../src/routes/studies');
  const app = await buildApp({ logger: false });
  function account() {
    let cookie = '';
    return async (method: 'GET' | 'POST' | 'PUT', url: string, payload?: object) => {
      const r = await app.inject({ method, url: '/api/v1/' + url, payload, headers: { cookie, 'x-sb': '1' } });
      const set = r.headers['set-cookie'];
      if (set) cookie = (Array.isArray(set) ? set[0] : set).split(';')[0];
      return r;
    };
  }
  const author = account(), reader = account();
  try {
    const { user } = (await author('POST', 'setup', { admin: { username: 'author', password: 'a long test password', displayName: 'Author' },
      serverName: 'Studies', joinMode: 'invite' })).json();
    const member = (await author('POST', 'admin/users', { username: 'reader', displayName: 'Reader', email: '' })).json();
    await reader('POST', 'auth/login', { login: 'reader', password: member.password });
    await reader('POST', 'me/password', { next: 'a different password for tests' });
    const builtins: StudySummary[] = (await reader('GET', 'studies')).json().studies;
    expect(builtins.find(s => s.id === 'seeking-god-first-in-marriage')?.cover).toEqual({ preset: 'marriage' });
    expect(new Set(builtins.map(s => JSON.stringify(s.cover))).size).toBe(COVER_PRESETS.length);

    const image = readFileSync(art('lamp'));
    await expect(storeFileFromBuffer(user.id, Buffer.from('%PDF-bad'), 'wrong.jpg', 'cover')).rejects.toMatchObject({ status: 415 });
    const note = await storeFileFromBuffer(user.id, image, 'note', 'note');
    const photo = await storeFileFromBuffer(user.id, image, 'cover', 'cover');
    const cover = { fileId: photo.id, x: 30, y: 80, zoom: 152, tone: 'mono' };
    const data = { study: { ...study, cover } };
    expect((await author('POST', 'studies', { study: { ...study, cover: { fileId: note.id } } })).statusCode).toBe(400);
    expect((await reader('POST', 'studies', data)).statusCode).toBe(400);

    const { id, revision } = (await author('POST', 'studies', data)).json();
    const path = 'studies/' + id, url = 'files/' + photo.id + '?study=' + id;
    expect((await author('GET', url)).statusCode).toBe(200);
    expect((await reader('GET', url)).statusCode).toBe(403);
    expect((await author('POST', path + '/publish', { visibility: 'public', revision })).statusCode).toBe(200);
    expect((await reader('GET', url)).headers['content-type']).toBe('image/webp');
    expect((await reader('GET', 'files/' + photo.id + '?study=meet-jesus')).statusCode).toBe(403);

    const next = { preset: 'creation', zoom: 130 };
    expect((await author('PUT', path, { study: { ...study, cover: next } })).statusCode).toBe(200);
    const card = (list: StudySummary[]) => list.find(s => s.id === id)?.cover;
    expect(card((await author('GET', 'studies')).json().studies)).toEqual(next);
    expect(card((await reader('GET', 'studies')).json().studies)).toEqual(cover);
    expect((await reader('PUT', path, data)).statusCode).toBe(403);

    const archive = (await reader('GET', path + '/export')).rawPayload;
    const entries = unpackStudyFile(archive);
    expect(JSON.parse(strFromU8(entries['study.json'])).study.cover).toEqual(cover);
    expect(entries['files/' + photo.id + '.webp']).toBeDefined();
    const upload = await storeFileFromBuffer(member.id, archive, 'study.sbstudy', 'import');
    const imported = (await reader('POST', 'studies/import', { fileId: upload.id })).json();
    const copy = (await reader('POST', path + '/copy')).json();
    await author('POST', path + '/visibility', { visibility: 'private' });
    expect((await reader('GET', url)).statusCode).toBe(403);
    for (const saved of [imported, copy]) {
      const draft = (await reader('GET', 'studies/' + saved.id)).json().study;
      expect(draft.cover).toEqual({ ...cover, fileId: expect.any(String) });
      expect(draft.cover.fileId).not.toBe(photo.id);
      expect((await reader('GET', 'files/' + draft.cover.fileId)).statusCode).toBe(200);
      // Even the server administrator's study review does not export a personal upload.
      const review = unpackStudyFile((await author('GET', 'studies/' + saved.id + '/export')).rawPayload);
      expect(Object.keys(review)).toEqual(['study.json']);
      expect(JSON.parse(strFromU8(review['study.json'])).study.cover).toBeUndefined();
    }
    const missing = zipSync({ 'study.json': strToU8(JSON.stringify(data)) });
    const orphan = await storeFileFromBuffer(member.id, Buffer.from(missing), 'missing.sbstudy', 'import');
    const orphanId = (await reader('POST', 'studies/import', { fileId: orphan.id })).json().id;
    expect((await reader('GET', 'studies/' + orphanId)).json().study.cover).toBeUndefined();
  } finally {
    await app.close();
    (await import('../src/db')).closeDb();
    rmSync(dir, { recursive: true, force: true });
  }
});
