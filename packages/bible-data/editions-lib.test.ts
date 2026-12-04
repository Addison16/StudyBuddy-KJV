import { describe, expect, it } from 'vitest';
import { cambridgeParts, sameWord, toTokens, wordDiff } from './editions-lib';
import { APOCRYPHA, isApocrypha } from '../shared/src/editions';
import { BOOKS } from '../shared/src/books';

const text = (t: ReturnType<typeof toTokens>) => t.map((x) => (typeof x === 'string' ? x : x[0])).join('');
const italic = (t: ReturnType<typeof toTokens>) => t.filter((x) => typeof x !== 'string' && x[2] & 1).map((x) => (x as [string, unknown, number])[0]).join('|');

describe('Cambridge brackets', () => {
  it('turns [supplied] words into italics and keeps the text exact', () => {
    const t = toTokens('Blessed [are] the undefiled in the way', true);
    expect(text(t)).toBe('Blessed are the undefiled in the way');
    expect(italic(t)).toBe('are');
  });
  it('keeps a bracket inside supplied words as text (1 John 2:23)', () => {
    const t = toTokens('[[but] he that acknowledgeth the Son hath the Father also.]', true);
    expect(text(t)).toContain('[but]');
  });
  it('splits a Psalm title off verse 1', () => {
    const p = cambridgeParts('PSA', 23, 1, '<<A Psalm of David.>> The LORD [is] my shepherd; I shall not want.');
    expect(p.title).toBe('A Psalm of David.');
    expect(p.text.startsWith('The LORD')).toBe(true);
  });
});

describe('1611 spelling match', () => {
  it('treats old spellings as the same word', () => {
    expect(sameWord('Heauen', 'heaven')).toBe(true);
    expect(sameWord('vnto', 'unto')).toBe(true);
    expect(sameWord('sonne', 'son')).toBe(true);
    expect(sameWord('soune', 'son')).toBe(false);
  });
  it('reports a real word change but not a spelling change', () => {
    expect(wordDiff('In the beginning God created the Heauen, and the Earth.', 'In the beginning God created the heaven and the earth.')).toEqual([]);
    expect(wordDiff('he will strain at a gnat', 'he will strain out a gnat').length).toBe(1);
  });
});

describe('Apocrypha books', () => {
  it('never share a book number with the Bible, and every one carries a warning', () => {
    const max = Math.max(...BOOKS.map((b) => b.n));
    for (const b of APOCRYPHA) {
      expect(b.n).toBeGreaterThan(max);
      expect(isApocrypha(b)).toBe(true);
      expect(b.caution.length).toBeGreaterThan(40);
    }
    expect(isApocrypha(BOOKS[0])).toBe(false);
  });
});
