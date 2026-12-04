import { describe, expect, it } from 'vitest';
import { partId, partsOverlapping, placePart, rawText, segmentTokens, snapToWords, type PartMark } from './marks';
import type { Token } from './types';

// John 3:16 as the reader draws it: plain runs and tagged words.
const john316: Token[] = ['For ', ['God', 'G2316', 0], ' so ', ['loved', 'G25', 0], ' the ', ['world', 'G2889', 0], ', that he gave his only begotten Son, that whosoever believeth in him should not perish, but have everlasting life.'];
const text = rawText(john316);

describe('part highlights', () => {
  it('joins tokens without trimming', () => {
    expect(text.startsWith('For God so loved the world, that')).toBe(true);
  });

  it('snaps a drag that stops mid-word to whole words and drops edge punctuation', () => {
    const a = text.indexOf('od so');
    const b = text.indexOf('world') + 3;
    const [x, y] = snapToWords(text, a, b);
    expect(text.slice(x, y)).toBe('God so loved the world');
    const c = text.indexOf(', that he');
    expect(text.slice(...snapToWords(text, c, c + 9))).toBe('that he');
  });

  it('places a part by its offsets, then by its words', () => {
    const from = text.indexOf('everlasting life');
    const m = { from, to: from + 16, text: 'everlasting life' };
    expect(placePart(text, m)).toEqual([from, from + 16]);
    // In another Bible the words moved a little.
    expect(placePart('  ' + text, m)).toEqual([from + 2, from + 18]);
    // The words are gone.
    expect(placePart('In the beginning', m)).toBeNull();
  });

  it('finds 1611 spellings of the marked words', () => {
    const m = { from: 0, to: 23, text: 'his only begotten Son,' };
    const t1611 = 'For God so loued ye world, that he gaue his onely begotten Sonne, that whosoeuer';
    const at = placePart(t1611, { ...m, text: 'only begotten Son' });
    expect(at && t1611.slice(at[0], at[1])).toBe('onely begotten Sonne');
    // A single word is matched whole, not inside a longer spelling.
    const son = placePart(t1611, { from: 0, to: 3, text: 'Son' });
    expect(son && t1611.slice(son[0], son[1])).toBe('Sonne');
  });

  it('splits tokens at part edges, newest colour on top, underline kept', () => {
    const a = text.indexOf('loved');
    const parts: PartMark[] = [
      { v: 1, from: a, to: a + 15, text: 'loved the world', color: 'sun', createdAt: 1 },
      { v: 1, from: a + 10, to: a + 15, text: 'world', color: 'sky', underline: true, createdAt: 2 },
    ];
    const { pieces, unplaced } = segmentTokens(john316, parts);
    expect(unplaced).toEqual([]);
    expect(pieces.map((p) => p.map((s) => s.text).join(''))).toEqual(john316.map((t) => (typeof t === 'string' ? t : t[0])));
    expect(pieces[3]).toEqual([{ text: 'loved', color: 'sun' }]);
    expect(pieces[4]).toEqual([{ text: ' the ', color: 'sun' }]);
    expect(pieces[5]).toEqual([{ text: 'world', color: 'sky', underline: true }]);
    expect(pieces[0]).toEqual([{ text: 'For ' }]);
  });

  it('cuts inside a long plain run', () => {
    const a = text.indexOf('only begotten Son');
    const { pieces } = segmentTokens(john316, [{ v: 1, from: a, to: a + 17, text: 'only begotten Son', color: 'leaf' }]);
    expect(pieces[6].map((s) => s.color ?? '')).toEqual(['', 'leaf', '']);
    expect(pieces[6][1].text).toBe('only begotten Son');
  });

  it('reports parts it cannot place, and which parts a range touches', () => {
    const lost: PartMark = { v: 1, from: 0, to: 5, text: 'Jesus', color: 'rose' };
    expect(segmentTokens(john316, [lost]).unplaced).toEqual([lost]);
    const a = text.indexOf('world');
    const m: PartMark = { v: 1, from: a, to: a + 5, text: 'world', color: 'sun' };
    expect(partsOverlapping(text, [m], 0, 4)).toEqual([]);
    expect(partsOverlapping(text, [m], a + 2, a + 30)).toEqual([m]);
    expect(partId(m)).toBe(`1:${a}-${a + 5}`);
  });
});
