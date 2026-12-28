import { existsSync, readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { BOOK_BY_ID, BOOKS, parseRef, vBook, vChapter, vVerse, type NotesBook } from '@sb/shared';
import { cites, sections } from '../../../packages/bible-data/build-timeline';
import { events } from '../../../packages/bible-data/timeline-events.json';
import { chapterDate } from '../src/lib/chapterDates';

const date = (id: string, ch: number) => chapterDate(BOOK_BY_ID[id], ch);
const notes = new URL('../../server/library/notes/', import.meta.url);
function entries(source: string, book: string) {
  const file = new URL(`${source}/${book}.json.gz`, notes);
  return (JSON.parse(gunzipSync(readFileSync(file)).toString()) as NotesBook).entries;
}

describe('chapter dates in the Bible reader', () => {
  it('covers all 66 books, with ordered estimates or explicit gaps for uncertain chapters', () => {
    const undated: Record<string, number> = {};
    for (const book of BOOKS) {
      expect(chapterDate(book, 0)).toBeNull();
      expect(chapterDate(book, book.chapters + 1)).toBeNull();
      for (let ch = 1; ch <= book.chapters; ch++) {
        const d = chapterDate(book, ch);
        if (!d) {
          undated[book.id] = (undated[book.id] ?? 0) + 1;
          continue;
        }
        expect(d.label).toContain('About');
        expect(d.source).toBeTruthy();
        expect(d.from).toBeLessThanOrEqual(d.to);
        expect([d.from, d.to].every(y => Number.isInteger(y) && y !== 0)).toBe(true);
      }
    }
    expect(undated).toEqual({ '1CH': 9, PSA: 29, PRO: 4 });
  });

  it('agrees with every existing timeline milestone, including the Daniel exceptions', () => {
    for (const { ref, year } of events) {
      const v = parseRef(ref)!.start;
      const d = chapterDate(BOOKS[vBook(v) - 1], vChapter(v))!;
      expect(d.source, ref).toContain('Ussher');
      expect(d.from, ref).toBeLessThanOrEqual(year);
      expect(d.to, ref).toBeGreaterThanOrEqual(year);
    }
  });

  it('distinguishes years, ranges, settings, letters and visions', () => {
    expect(date('GEN', 1)?.label).toBe('About 4004 BC');
    expect(date('EXO', 14)?.label).toBe('About 1491 BC');
    expect(date('EXO', 40)?.label).toBe('About 1490 BC');
    expect(date('GEN', 8)?.label).toBe('About 2349–2348 BC');
    expect(date('LUK', 2)?.label).toBe('About 5 BC – AD 8');
    expect(date('JHN', 3)?.label).toBe('About AD 30');
    expect(date('ACT', 9)?.label).toBe('About AD 35–38');
    expect(date('ROM', 8)?.label).toBe('Letter · About AD 58');
    expect(date('REV', 20)?.scope).toBe('Vision');
    expect(date('ISA', 53)?.scope).toBe('Setting');
    expect(date('PRO', 25)?.scope).toBe('Hezekiah’s reign');
    expect(date('PSA', 23)?.scope).toBe('David’s lifetime');
    expect(date('PSA', 13)?.scope).toBe('David’s lifetime');
    expect(date('PSA', 91)).toBeNull();
  });

  it('checks representative narrative ranges against year headings in the Annals', () => {
    const file = new URL('../../../packages/bible-data/snapshots/ussher-annals.txt.gz', import.meta.url);
    const text = gunzipSync(readFileSync(file)).toString();
    const headings = sections(text);
    const passages = cites(text);
    // Check both ends of multi-year episodes. Merely citing another chapter in
    // the same paragraph does not date that chapter (e.g. John 3 cites Moses).
    for (const [id, ch] of [
      ['GEN', 8], ['GEN', 50], ['2KI', 25], ['NEH', 2], ['MAT', 5], ['MRK', 16],
      ['LUK', 2], ['JHN', 3], ['JHN', 10], ['ACT', 9], ['ACT', 28],
    ] as const) {
      const d = date(id, ch)!;
      const years = passages.filter(p => p.book === id && p.ch === ch)
        .map(p => headings.findLast(h => h.at <= p.at)?.year);
      expect(years, id + ' ' + ch).toContain(d.from);
      expect(years, id + ' ' + ch).toContain(d.to);
    }
  });

  it.skipIf(!existsSync(notes))('matches the dated headings in the bundled commentaries', () => {
    // Test the compact offline table against the actual library built in CI, without
    // requiring the commentaries to be downloaded in the Bible reader.
    for (const book of BOOKS) {
      const expected = new Map<number, number[]>();
      for (let ch = 1; ch <= book.chapters; ch++) {
        const d = chapterDate(book, ch);
        if (d?.source.includes('Henry') || d?.source.includes('Treasury')) expected.set(ch, []);
      }
      if (!expected.size) continue;
      const psalm = book.id === 'PSA';
      for (const { s, b } of entries(psalm ? 'tsk' : 'mhc', book.id)) {
        const years = expected.get(vChapter(s));
        if (!years) continue;
        for (const run of b.flat()) {
          if (psalm) {
            if (vVerse(s) !== 1 || typeof run !== 'string') continue;
            const m = /A\.M\.\s*(?:cir\.?\s*)?\d+\.\s*B\.C\.\s*(?:cir\.?\s*)?(\d+)\./i.exec(run);
            if (m) years.push(-Number(m[1]));
          } else if (run[0] === 2) {
            const m = /\(([ab])\. [cd]\. (\d+)\.\)/i.exec(run[1]);
            if (m) years.push(Number(m[2]) * (m[1].toLowerCase() === 'b' ? -1 : 1));
          }
        }
      }
      for (const [ch, years] of expected) {
        const d = chapterDate(book, ch)!;
        expect([d.from, d.to], `${book.id} ${ch}`).toEqual([Math.min(...years), Math.max(...years)]);
      }
    }
  });
});
