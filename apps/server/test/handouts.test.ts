import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import type { StudyDoc } from '@sb/shared';

const content = join(import.meta.dirname, '../library/content.json');

it.skipIf(!existsSync(content))('keeps the guided studies and their handouts on download, copy and export', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'sb-handouts-'));
  process.env.DATA_DIR = dir;
  process.env.LOG_LEVEL = 'silent';
  const { buildApp } = await import('../src/index');
  const { unpackStudyFile, studySchema, checkStudyRefs } = await import('../src/routes/studies');
  const app = await buildApp({ logger: false });
  try {
    const setup = await app.inject({ method: 'POST', url: '/api/v1/setup', headers: { 'x-sb': '1' },
      payload: { admin: { username: 'reader', displayName: 'Reader', password: 'a long test password' }, serverName: 'Test', joinMode: 'invite' } });
    const cookies = setup.headers['set-cookie']!;
    const headers = { cookie: (Array.isArray(cookies) ? cookies[0] : cookies).split(';')[0], 'x-sb': '1' };
    const get = (url: string) => app.inject({ method: 'GET', url, headers });
    const pack = (await get('/api/v1/library/content')).json();
    const files = (pack.studies as StudyDoc[]).flatMap(s => s.sessions.flatMap(session => session.blocks.flatMap(b =>
      b.type === 'teach' ? b.media?.map(m => m.fileId) ?? [] : [])));
    expect(new Set(Object.keys(pack.handouts))).toEqual(new Set(files));
    const companions = (pack.studies as StudyDoc[]).filter(s => s.sourceBook === 'ruckman-errors');
    expect(companions.map(s => s.id)).toEqual(['ruckman-genesis', 'ruckman-kings', 'ruckman-gospels']);
    for (const study of companions) {
      expect(study.sessions).toHaveLength(8);
      expect(checkStudyRefs(study)).toEqual([]);
      for (const { blocks } of study.sessions) {
        expect(blocks.some(b => b.type === 'teach' &&
          /Dr\. Peter S\. Ruckman, The “Errors” in the King James Bible, pp?\. \d+/.test(b.text))).toBe(true);
        expect(blocks.filter(b => b.type === 'check' && b.explain)).toHaveLength(1);
      }
      const base = '/api/v1/studies/' + study.id;
      const copy = await app.inject({ url: base + '/copy', method: 'POST', headers });
      for (const url of [base + '/export', '/api/v1/studies/' + copy.json().id + '/export?draft=1']) {
        const files = unpackStudyFile((await get(url)).rawPayload);
        expect(Object.keys(files)).toEqual(['study.json']);
        const exported = JSON.parse(new TextDecoder().decode(files['study.json'])).study;
        expect(studySchema.parse(exported).sourceBook).toBe('ruckman-errors');
        expect(studySchema.safeParse({ ...exported, sourceBook: 'https://example.org/' }).success).toBe(false);
      }
    }
    const paperUrl = '/api/v1/study-papers/';
    expect((await app.inject({ method: 'POST', url: paperUrl + 'day', headers: { 'x-sb': '1' } })).statusCode).toBe(401);
    expect((await app.inject({ method: 'POST', url: paperUrl + 'other', headers })).statusCode).toBe(404);
    for (const { id, sessions, blockCount, handouts } of [
      { id: 'yahweh-and-baal', sessions: 5, blockCount: 61, handouts: 5 },
      { id: 'jehovah-and-yhwh', sessions: 6, blockCount: 80, handouts: 7 },
      { id: 'is-jesus-god', sessions: 7, blockCount: 108, handouts: 1 },
      { id: 'seeking-god-first-in-marriage', sessions: 3, blockCount: 47, handouts: 1 },
    ]) {
      const base = '/api/v1/studies/' + id;
      const study: StudyDoc = studySchema.parse((await get(base)).json().study);
      expect(checkStudyRefs(study)).toEqual([]);
      expect(study.sessions).toHaveLength(sessions);
      const blocks = study.sessions.flatMap(s => s.blocks);
      expect(blocks).toHaveLength(blockCount);
      for (const session of study.sessions) {
        const checks = session.blocks.filter(b => b.type === 'check');
        expect(checks).toHaveLength(1);
        expect(checks[0].explain).toBeTruthy();
      }
      const links = study.sessions.flatMap((s, i) => s.blocks.flatMap(b =>
        b.type === 'teach' && b.compare ? [[i + 1, b.compare.study, b.compare.session]] : []));
      if (id === 'jehovah-and-yhwh') expect(links).toEqual([
        [5, 'yahweh-and-baal', 5], [6, 'yahweh-and-baal', 4], [6, 'yahweh-and-baal', 2],
      ]);
      if (id === 'yahweh-and-baal') expect(links).toEqual([
        [1, 'jehovah-and-yhwh', 2], [2, 'jehovah-and-yhwh', 6], [4, 'jehovah-and-yhwh', 6], [5, 'jehovah-and-yhwh', 5],
      ]);
      const media = blocks.flatMap(b => b.type === 'teach' ? b.media ?? [] : []);
      expect(new Set(media.map(m => m.fileId)).size).toBe(handouts);

      const copy = await app.inject({ url: base + '/copy', method: 'POST', headers });
      const original = unpackStudyFile((await get(base + '/export')).rawPayload);
      const draft = unpackStudyFile((await get('/api/v1/studies/' + copy.json().id + '/export?draft=1')).rawPayload);
      for (const m of media) {
        const url = '/api/v1/files/' + m.fileId;
        const file = await get(url);
        expect(file.headers['content-type']).toBe('application/pdf');
        expect(file.rawPayload.toString('ascii', 0, 5)).toBe('%PDF-');
        expect(file.rawPayload.equals(Buffer.from(pack.handouts[m.fileId], 'base64'))).toBe(true);
        for (const files of [original, draft]) expect(file.rawPayload.equals(files['files/' + m.fileId + '.pdf'])).toBe(true);
      }
      expect((await app.inject({ url: '/api/v1/files/' + media[0].fileId })).statusCode).toBe(401);
    }
    expect((await get('/api/v1/files/builtin-unknown')).statusCode).toBe(404);
  } finally {
    await app.close();
    (await import('../src/db')).closeDb();
    rmSync(dir, { recursive: true, force: true });
  }
});
