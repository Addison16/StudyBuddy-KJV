import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { BOOKS } from '../shared/src/books';
import type { AudioIndex } from '../shared/src/audio';

const here = dirname(fileURLToPath(import.meta.url));
const idx = JSON.parse(readFileSync(join(here, 'audio-librivox.json'), 'utf8')) as AudioIndex;

describe('the human-voice recordings index', () => {
  it('has a recording for every chapter of all 66 books', () => {
    for (const b of BOOKS) expect(idx.chapters[b.id]?.length, b.name).toBe(b.chapters);
  });

  it('points only at LibriVox files on archive.org, with a reader and a known project', () => {
    for (const list of Object.values(idx.chapters)) {
      for (const e of list) {
        expect(e.u).toMatch(/^https:\/\/archive\.org\/download\/[\w.-]+\/[\w.-]+\.mp3$/);
        expect(e.r.length).toBeGreaterThan(1);
        expect(idx.projects[e.p]).toBeTruthy();
      }
    }
  });

  it('puts chapters that share a file in order, each ending where the next begins', () => {
    for (const b of BOOKS) {
      const list = idx.chapters[b.id];
      for (let i = 1; i < list.length; i++) {
        const a = list[i - 1];
        const c = list[i];
        if (a.u !== c.u) continue;
        expect(c.s, `${b.name} ${i + 1}`).toBeGreaterThan(a.s ?? 0);
        expect(a.e, `${b.name} ${i}`).toBe(c.s);
      }
    }
  });
});
