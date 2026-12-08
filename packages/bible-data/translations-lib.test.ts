import { describe, expect, it } from 'vitest';
import { BOOKS } from '../shared/src/books';
import { VERSE_COUNTS } from '../shared/src/versecounts';
import { FLAG_ADD, FLAG_WJ, type BiblePack, type Chapter } from '../shared/src/types';
import { plainOf } from './editions-lib';
import { cutTokens, emptyStats, keyWords, mapBook, parseUsfm } from './translations-lib';

/** A KJV pack with only the book given, every verse reading "kjv c:v" unless set. */
function kjvWith(book: string, set: Record<string, string> = {}, titles: Record<number, string> = {}): BiblePack {
  const bi = BOOKS.findIndex((b) => b.id === book);
  const chapters: Chapter[] = VERSE_COUNTS[bi].map((n, ci) => ({
    ...(titles[ci + 1] ? { d: [titles[ci + 1]] } : {}),
    v: Array.from({ length: n }, (_, vi) => ({ t: [set[`${ci + 1}:${vi + 1}`] ?? `kjv ${ci + 1}:${vi + 1}`] })),
  }));
  return { format: 1, source: 'test', text: { [book]: chapters } };
}

describe('USFM', () => {
  it('reads words, italics, red letters and footnotes, and drops Strong’s tags and cross references', () => {
    const b = parseUsfm(String.raw`\id MAT test
\h Matthew
\c 1
\s1 A heading
\p
\v 1 \w The|strong="G1"\w* book \add of\add* the generation.\f + \fr 1:1 \ft A note.\f* \x - \xo 1:1 \xt Luke 3:23\x*
\v 2 He said, \wj “Follow \+w me|strong="G2"\+w*.”\wj*
`)!;
    expect(b.id).toBe('MAT');
    const [v1, v2] = b.verses;
    expect(plainOf(v1.t)).toBe('The book of the generation.');
    expect(v1.t.some((t) => typeof t !== 'string' && t[0] === 'of' && t[2] & FLAG_ADD)).toBe(true);
    expect(v1.f).toEqual([[expect.any(Number), 'A note.']]);
    expect(plainOf(v1.t.slice(0, v1.f![0][0] + 1))).toBe('The book of the generation.');
    expect(v1.h).toBe('A heading');
    expect(v1.p).toBe(1);
    expect(plainOf(v2.t)).toBe('He said, “Follow me.”');
    expect(v2.t.some((t) => typeof t !== 'string' && t[2] & FLAG_WJ)).toBe(true);
  });
  it('keeps a space after a closing marker ("is my")', () => {
    const b = parseUsfm(String.raw`\id PSA
\c 23
\v 1 The LORD \add is\add* my shepherd.
`)!;
    expect(plainOf(b.verses[0].t)).toBe('The LORD is my shepherd.');
  });
  it('takes a psalm title apart from verse 1, and skips front matter', () => {
    expect(parseUsfm('\\id FRT\n\\mt1 Preface')).toBeNull();
    const b = parseUsfm(String.raw`\id PSA
\c 3
\d A Psalm of David.
\q1
\v 1 LORD, how are they increased that trouble me!
`)!;
    expect(plainOf(b.titles.get(3)!.t)).toBe('A Psalm of David.');
    expect(plainOf(b.verses[0].t)).toBe('LORD, how are they increased that trouble me!');
  });
  it('reads joined verses ("\\v 15-16")', () => {
    const b = parseUsfm('\\id 3JN\n\\c 1\n\\v 14-15 Peace be to you.\n')!;
    expect(b.verses[0]).toMatchObject({ v: 14, end: 15 });
  });
});

describe('putting verses on KJV numbers', () => {
  const src = (book: string, verses: [number, number, string][], end?: Record<string, number>) => ({
    id: book, titles: new Map(),
    verses: verses.map(([c, v, s]) => ({ c, v, end: end?.[`${c}:${v}`] ?? v, t: [s] })),
  });
  it('says so where a translation leaves a verse out', () => {
    const verses: [number, number, string][] = [];
    for (let i = 0; i < 25; i++) if (i !== 4) verses.push([1, i + 1, `v${i + 1}`]);
    const stats = emptyStats();
    const out = mapBook(src('JUD', verses), kjvWith('JUD'), { short: 'TEST' }, stats);
    expect(out[0].v[4]).toEqual({ t: [], x: 'The TEST leaves this verse out.' });
    expect(stats.leftOut).toEqual(['JUD 1:5']);
  });
  it('marks the second number of a joined verse', () => {
    const verses: [number, number, string][] = [];
    for (let v = 1; v <= 13; v++) verses.push([1, v, `v${v}`]);
    const stats = emptyStats();
    const out = mapBook(src('3JN', verses, { '1:13': 14 }), kjvWith('3JN'), { short: 'T' }, stats);
    expect(out[0].v[12].t).toEqual(['v13']);
    expect(out[0].v[13].x).toBe('The T joins this verse with verse 13.');
    expect(stats.joined).toEqual(['3JN 1:14']);
  });
  it('moves verses a translation prints elsewhere', () => {
    const bi = BOOKS.findIndex((b) => b.id === 'ROM');
    const verses: [number, number, string][] = [];
    VERSE_COUNTS[bi].forEach((n, ci) => {
      for (let v = 1; v <= n; v++) {
        if (ci + 1 === 16 && v >= 25) continue;
        verses.push([ci + 1, v, `r${ci + 1}:${v}`]);
        if (ci + 1 === 14 && v === 23) verses.push([14, 24, 'praise a'], [14, 25, 'praise b'], [14, 26, 'praise c']);
      }
    });
    const out = mapBook(src('ROM', verses), kjvWith('ROM'), { short: 'WEB', moves: { 'ROM 14:24': 'ROM 16:25', 'ROM 14:25': 'ROM 16:26', 'ROM 14:26': 'ROM 16:27' } }, emptyStats());
    expect(out[15].v[24]).toMatchObject({ t: ['praise a'], o: '14:24' });
    expect(out[13].v.length).toBe(23);
  });
  it('places verses by their words when the translation numbers them its own way', () => {
    // Jude in a made-up translation that runs verses 2 and 3 together and splits nothing else.
    const kjv = kjvWith('JUD', { '1:1': 'Jude the servant of Jesus Christ and brother of James', '1:2': 'Mercy unto you and peace and love be multiplied', '1:3': 'Beloved when I gave all diligence to write unto you of the common salvation' });
    const verses: [number, number, string][] = [[1, 1, 'Jude servant of Jesus Christ brother of James'], [1, 2, 'Mercy peace love multiplied. Beloved diligence write common salvation']];
    for (let v = 4; v <= 25; v++) verses.push([1, v - 1, `kjv 1:${v}`]);
    const stats = emptyStats();
    const out = mapBook(src('JUD', verses), kjv, { short: 'T', alignBooks: 'all' }, stats);
    expect(plainOf(out[0].v[1].t)).toContain('Mercy');
    expect(out[0].v[2].x).toBe('In the T these words are part of verse 2.');
    expect(out[0].v[3]).toMatchObject({ o: '1:3' });
  });
  it('splits a psalm title off verse 1 where the KJV prints one', () => {
    const kjv = kjvWith('PSA', { '3:1': 'LORD, how are they increased that trouble me!' }, { 3: 'A Psalm of David, when he fled from Absalom his son.' });
    const verses: [number, number, string][] = [];
    VERSE_COUNTS[18].forEach((n, ci) => { for (let v = 1; v <= n; v++) verses.push([ci + 1, v, `kjv ${ci + 1}:${v}`]); });
    verses[verses.findIndex(([c, v]) => c === 3 && v === 1)][2] = 'A Psalme of Dauid, when he fled from Absalom his sonne. Lord, howe are mine aduersaries increased?';
    const out = mapBook(src('PSA', verses), kjv, { short: 'G', titlesInVerse1: true }, emptyStats());
    expect(plainOf(out[2].d!)).toBe('A Psalme of Dauid, when he fled from Absalom his sonne.');
    expect(plainOf(out[2].v[0].t)).toBe('Lord, howe are mine aduersaries increased?');
  });
});

describe('helpers', () => {
  it('cuts tokens at a place in their text, keeping italics', () => {
    const [a, b] = cutTokens(['A Psalm. The LORD ', ['is', '', 1], ' my shepherd'], 9);
    expect(a).toEqual(['A Psalm.']);
    expect(b).toEqual(['The LORD ', ['is', '', 1], ' my shepherd']);
  });
  it('matches old and new spellings in key words', () => {
    expect(keyWords('God created the Heauen and the earth')).toEqual(keyWords('God created the heaven and the earth'));
  });
});
