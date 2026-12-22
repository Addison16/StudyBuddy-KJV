import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import type { StudyDoc } from '@sb/shared';

const content = join(import.meta.dirname, '../library/content.json');

it.skipIf(!existsSync(content))('ships six Jehovah sessions and keeps all handouts on download, copy and export', async () => {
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
    const base = '/api/v1/studies/jehovah-and-yhwh';
    const get = (url: string) => app.inject({ method: 'GET', url, headers });
    const study: StudyDoc = studySchema.parse((await get(base)).json().study);
    expect(checkStudyRefs(study)).toEqual([]);
    expect(study.sessions).toHaveLength(6);
    const blocks = study.sessions.flatMap(s => s.blocks);
    expect(blocks).toHaveLength(80);
    expect(blocks.filter(b => b.type === 'check')).toHaveLength(6);
    const media = blocks.flatMap(b => b.type === 'teach' ? b.media ?? [] : []);
    expect(new Set(media.map(m => m.fileId)).size).toBe(7);

    const copy = await app.inject({ url: base + '/copy', method: 'POST', headers });
    const original = unpackStudyFile((await get(base + '/export')).rawPayload);
    const draft = unpackStudyFile((await get('/api/v1/studies/' + copy.json().id + '/export?draft=1')).rawPayload);
    for (const m of media) {
      const url = '/api/v1/files/' + m.fileId;
      const file = await get(url);
      expect(file.headers['content-type']).toBe('application/pdf');
      expect(file.rawPayload.toString('ascii', 0, 5)).toBe('%PDF-');
      for (const files of [original, draft]) expect(file.rawPayload.equals(files['files/' + m.fileId + '.pdf'])).toBe(true);
    }
    expect((await get('/api/v1/files/builtin-unknown')).statusCode).toBe(404);
    expect((await app.inject({ url: '/api/v1/files/' + media[0].fileId })).statusCode).toBe(401);
  } finally {
    await app.close();
    (await import('../src/db')).closeDb();
    rmSync(dir, { recursive: true, force: true });
  }
});
