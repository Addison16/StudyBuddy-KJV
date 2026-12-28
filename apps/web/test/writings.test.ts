import { describe, expect, it } from 'vitest';
import { APOCRYPHA, isValidVerse, parseRef, WRITINGS } from '@sb/shared';
import { catholicBook, chapterLabel, findWritings, guides, labelFor, readingPath, studyRows, writingChapter, writingReference } from '../src/lib/writings';

describe('the study-only collections', () => {
  it('gives every book a KJV comparison with valid verses and a discussion prompt', () => {
    expect(Object.keys(guides).sort()).toEqual(WRITINGS.map(b => b.id).sort());
    for (const b of WRITINGS) {
      const g = guides[b.id];
      expect(g.refs.length).toBeGreaterThanOrEqual(2);
      expect(g.discuss).toContain('?');
      for (const ref of g.refs) {
        const p = parseRef(ref);
        expect(p && isValidVerse(p.start) && isValidVerse(p.end), ref).toBe(true);
      }
      expect(g.passage[0]).toBeGreaterThanOrEqual(b.first);
      expect(g.passage[0]).toBeLessThan(b.first + b.chapters);
      expect(findWritings(labelFor(b))).toContain(b);
    }
  });

  it('distinguishes Catholic books and additions from the 1611 contents and the later editions', () => {
    expect(WRITINGS.filter(catholicBook).map(b => b.id)).toEqual(['TOB','JDT','ESG','WIS','SIR','BAR','S3Y','SUS','BEL','1MA','2MA']);
    expect(WRITINGS.filter(b => !APOCRYPHA.includes(b)).map(b => b.slug)).toEqual(['1-enoch', '2-enoch', '3-enoch', 'jubilees', 'jasher']);
    expect(parseRef('Tobit 12:9')).toBeNull();
    expect(parseRef('Enoch 1:9')).toBeNull();
    expect(parseRef('Jasher 1:1')).toBeNull();
    expect(parseRef('Jas 1:1')).toEqual(parseRef('James 1:1'));
  });

  it('finds familiar titles, alternate names and common questions', () => {
    for (const [q, id] of [['Sirach', 'SIR'], ['Book of Enoch', 'ENO'], ['Prayer of Azariah', 'S3Y'], ['2 Maccabees 12', '2MA'], ['purgatory', '2MA'], ['Jude', 'ENO'], ['Manasseh', 'MAN']]) {
      expect(findWritings(q).map(b => b.id), q).toContain(id);
    }
  });

  it('opens exact references without routing through the Bible parser', () => {
    expect(writingReference('Sirach 3:30')?.book.id).toBe('SIR');
    expect(writingReference('Book of Enoch 6')?.ch).toBe(6);
    expect(writingReference('Rest of Esther 10:3')).toBeUndefined();
    expect(writingReference('2 Maccabees 12:43–45')?.end).toBe(45);
    expect(findWritings('Tobit 12:9').map(b => b.id)).toEqual(['TOB']);
    expect(writingReference('James 1:3')).toBeUndefined();
    expect(writingReference('Jasher 92')).toBeUndefined();
  });

  it('finds all three Enoch texts but keeps the Bible parser separate', () => {
    expect(findWritings('Enoch').map(b => b.id)).toEqual(['ENO', '2EN', '3EN']);
    for (const [title, id] of [['1 Enoch', 'ENO'], ['Ethiopic Enoch', 'ENO'], ['2 Enoch', '2EN'], ['Slavonic Enoch', '2EN'],
      ['Secrets of Enoch', '2EN'], ['3 Enoch', '3EN'], ['Metatron', '3EN'], ['Hebrew Enoch', '3EN']]) {
      expect(findWritings(title).map(b => b.id), title).toEqual([id]);
      expect(parseRef(title + ' 4:2')).toBeNull();
    }
    expect(writingReference('Enoch 1:9')?.book.id).toBe('ENO');
    expect(writingReference('II Enoch 68:10')?.book.id).toBe('2EN');
    expect(writingReference('2 Enoch 69')).toBeUndefined();
    expect(writingReference('2 Enoch 22B')).toBeUndefined();
  });

  it('round trips all printed sections of 3 Enoch including the letters in shared links', () => {
    const book = WRITINGS.find(b => b.id === '3EN')!;
    expect(book.sections).toHaveLength(54);
    expect(book.sections?.slice(14, 17)).toEqual(['15', '15B', '16']);
    expect(book.sections?.slice(21, 26)).toEqual(['21', '22A', '22B', '22C', '23']);
    for (let i = 1; i <= book.chapters; i++) {
      const label = chapterLabel(book, i);
      expect(writingChapter(book, label)).toBe(i);
      expect(writingReference('3 Enoch ' + label.toLowerCase() + ':1')?.ch).toBe(i);
      expect(readingPath(book, i)).toBe('/studies/apocrypha/3-enoch/' + label);
    }
    expect(readingPath(book, 54, 1, 3, true)).toBe('/studies/apocrypha/3-enoch/48D?v=1&end=3&view=group');
    expect(writingReference('3Enoch 48')?.ch).toBe(51);
    for (const value of ['48E', '22D', '49', '54', '0', '1a']) expect(writingChapter(book, value)).toBeUndefined();
  });

  it('keeps printed chapter numbers, target verses and group links', () => {
    const esther = WRITINGS.find(b => b.id === 'ESG')!;
    expect(readingPath(esther)).toBe('/studies/apocrypha/rest-of-esther/10');
    const ch = [[], [], [], [], ['a', 'b', 'c', 'd', 'e']];
    expect(studyRows(esther, ch)).toEqual(['a', 'b', 'c', 'd']);
    expect(readingPath(esther, 14, 1, 4, true)).toBe('/studies/apocrypha/rest-of-esther/14?v=1&end=4&view=group');
  });
});
