import { describe, expect, it } from 'vitest';
import { notePassages, noteReference, noteOverlaps, formatPassage, formatSelection, selectedPassages, parseRef, parseRefList, readerPath, vid } from './index';

const fmt = (s: string) => parseRefList(s).map((p) => formatPassage(p));

describe('readerPath', () => {
  it('distinguishes a link to verse one from the start of a chapter', () => {
    expect(readerPath(vid(43, 3, 1))).toBe('/read/john/3/1');
    expect(readerPath(vid(43, 3, 0))).toBe('/read/john/3');
    expect(readerPath(parseRef('John 3:1')!)).toBe('/read/john/3/1');
    expect(readerPath(parseRef('John 3')!)).toBe('/read/john/3');
    expect(readerPath(parseRef('John')!)).toBe('/read/john/1');
  });

  it('opens ranges at the first verse and highlights only within one chapter', () => {
    expect(readerPath(parseRef('John 3:1-4')!)).toBe('/read/john/3/1?end=4');
    expect(readerPath(parseRef('John 3:16-18')!)).toBe('/read/john/3/16?end=18');
    expect(readerPath(parseRef('John 3:33-4:2')!)).toBe('/read/john/3/33');
    expect(readerPath(parseRef('Psalm 119:105')!)).toBe('/read/psalms/119/105');
  });
});

describe('parseRef', () => {
  it('reads common ways of writing a verse', () => {
    for (const s of ['John 3:16', 'john 3:16', 'Jn 3:16', 'jn 3 16', 'John 3.16']) {
      expect(parseRef(s), s).toEqual({ start: vid(43, 3, 16), end: vid(43, 3, 16) });
    }
  });

  it('reads ranges within and across chapters', () => {
    expect(formatPassage(parseRef('John 3:16-18')!)).toBe('John 3:16-18');
    expect(formatPassage(parseRef('1 John 1:5-2:2')!)).toBe('1 John 1:5-2:2');
    expect(formatPassage(parseRef('Genesis 1 to 2')!)).toBe('Genesis 1-2');
  });

  it('treats a bare chapter as the whole chapter, and a book on its own as the whole book', () => {
    const p = parseRef('Psalm 23')!;
    expect(p.start).toBe(vid(19, 23, 1));
    expect(p.end).toBe(vid(19, 23, 6));
    const jude = parseRef('Jude')!;
    expect(jude.end).toBe(vid(65, 1, 25));
  });

  it('reads a bare number in a one-chapter book as a verse', () => {
    expect(fmt('Jude 3')).toEqual(['Jude 1:3']);
    expect(fmt('Philemon 15-16')).toEqual(['Philemon 1:15-16']);
    expect(fmt('3 John 2')).toEqual(['3 John 1:2']);
  });

  it('rejects references that do not exist in the KJV', () => {
    for (const s of ['John 22:1', 'John 3:37', 'Hezekiah 1:1', 'Psalm 151', 'John 3:18-16', '']) {
      expect(parseRef(s), s).toBeNull();
    }
  });
});

describe('parseRefList', () => {
  it('lets later items leave out the book', () => {
    expect(fmt('Zechariah 9:9; 12:10')).toEqual(['Zechariah 9:9', 'Zechariah 12:10']);
    expect(fmt('Romans 3:23, 6:23, 5:8')).toEqual(['Romans 3:23', 'Romans 6:23', 'Romans 5:8']);
  });

  it('reads a bare number after a verse as another verse in the same chapter', () => {
    expect(fmt('Daniel 7:18, 27')).toEqual(['Daniel 7:18', 'Daniel 7:27']);
    expect(fmt('John 1:1-3, 14')).toEqual(['John 1:1-3', 'John 1:14']);
    expect(fmt('John 3:16 and 18')).toEqual(['John 3:16', 'John 3:18']);
  });

  it('reads a bare number after a chapter as another chapter', () => {
    expect(fmt('Genesis 1, 2')).toEqual(['Genesis 1', 'Genesis 2']);
  });

  it('mixes books', () => {
    expect(fmt('Exodus 20:1-17, Deuteronomy 5')).toEqual(['Exodus 20:1-17', 'Deuteronomy 5']);
  });

  it('returns nothing if any part is wrong, so a bad reference is never half-read', () => {
    expect(parseRefList('John 3:16; Hezekiah 2:1')).toEqual([]);
  });
});

describe('verse selections', () => {
  it('preserves gaps, ignores duplicate taps and orders runs by verse', () => {
    const values = [19, 16, 18, 16, 22].map(v => vid(43, 3, v));
    expect(formatSelection(values)).toBe('John 3:16, 18-19, 22');
    expect(selectedPassages(values)).toEqual(parseRefList('John 3:16, 18-19, 22'));
  });

  it('keeps a continuous passage intact and never fills an empty selection', () => {
    expect(formatSelection([vid(43, 3, 16), vid(43, 3, 17)])).toBe('John 3:16-17');
    expect(selectedPassages([])).toEqual([]);
  });
});

it('keeps gaps distinct from legacy continuous notes', () => {
  const v = vid(43, 3, 16);
  const gap = { v, end: v + 2, verses: [v, v + 2] };
  expect(noteReference(gap)).toBe('John 3:16, 18');
  expect(notePassages(gap)).toEqual(parseRefList('John 3:16, 18'));
  expect(noteOverlaps(gap, v + 1)).toBe(false);
  expect(noteOverlaps(gap, v + 1, v + 2)).toBe(true);
  expect(noteOverlaps({ v, end: v + 2 }, v + 1)).toBe(true);
  expect(noteReference({ v, end: v + 2 })).toBe('John 3:16-18');
});
