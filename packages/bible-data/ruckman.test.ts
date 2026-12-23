import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseRef } from '../shared/src/refs';
import { compileRuckman, type RuckmanData } from './ruckman';

const data: RuckmanData = JSON.parse(readFileSync(new URL('./ruckman.json', import.meta.url), 'utf8'));
const { entries, readingIndex } = compileRuckman(data);
const at = (v: number) => entries.filter(r => r.s <= v && v <= r.e);

describe('Peter S. Ruckman reading guides', () => {
  it('keeps the source and our question distinct, with precise page and time links', () => {
    const john = at(43003016);
    expect(john.map(r => r.a.guide?.kind)).toEqual(['article', 'video']);
    expect(john[0].a.u).toMatch(/07-July-2022\.pdf\?v=\d+#page=2$/);
    expect(john[1].a.u).toBe('https://www.youtube.com/watch?v=VlP5Edvxv74&t=1003s');
    expect(john[1].made[1]).toContainEqual([3, 'Numbers 21:8-9', 4021008, 4021009]);
    expect(at(43003018).some(r => r.a.u === john[1].a.u)).toBe(false);
    expect(entries.every(r => r.kind === 'made' && !r.raw && r.a.guide?.at)).toBe(true);
  });

  it('keeps both Ahaziah accounts together while distinguishing the proposed interval', () => {
    const [kings] = at(12008026);
    expect(kings.a.u).toBe('https://www.youtube.com/watch?v=fmaUs_wCXMY&t=316s');
    expect(at(14022002).some(r => r.a.u === kings.a.u)).toBe(true);
    expect(kings.made[0][0]).toContain('Ruckman proposes');
  });

  it('indexes every work once, keeping all cross references in the KJV', () => {
    expect(readingIndex.length).toBe(data.articles.length + data.videos.length);
    expect(new Set(readingIndex.map(r => r.title)).size).toBe(readingIndex.length);
    expect(readingIndex.flatMap(r => r.ranges).length).toBe(entries.length);
    for (const r of entries) {
      expect(parseRef(r.a.p!)).toEqual({ start: r.s, end: r.e });
      for (const run of r.made.flat()) if (Array.isArray(run) && run[0] === 3)
        expect(parseRef(run[1])).toEqual({ start: run[2], end: run[3] });
    }
  });

  it('rejects impossible ranges, duplicate listings and malformed destinations', () => {
    const video = data.videos[0], article = data.articles[0];
    for (const patch of [{ time: '1:60' }, { video: 'not a URL' }, { refs: ['John 3:16-99'] },
      { refs: ['John 3:16-18', 'John 3:17'] }, { refs: ['John 3:36-4:2'] }])
      expect(() => compileRuckman({ videos: [{ ...video, ...patch }], articles: [] })).toThrow(/ruckman/);
    expect(() => compileRuckman({ videos: [], articles: [{ ...article, url: 'https://example.org/a.pdf' }] })).toThrow(/ruckman/);
    expect(() => compileRuckman({ videos: [video, video], articles: [] })).toThrow(/ruckman/);
  });
});
