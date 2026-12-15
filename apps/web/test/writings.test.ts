import { describe, expect, it } from 'vitest';
import { APOCRYPHA, isValidVerse, parseRef, WRITINGS } from '@sb/shared';
import { catholicBook, findWritings, guides, labelFor, readingPath, studyRows, writingReference } from '../src/lib/writings';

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
    expect(WRITINGS.filter(b => !APOCRYPHA.includes(b)).map(b => b.slug)).toEqual(['1-enoch', 'jubilees', 'jasher']);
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

  it('keeps printed chapter numbers, target verses and group links', () => {
    const esther = WRITINGS.find(b => b.id === 'ESG')!;
    expect(readingPath(esther)).toBe('/studies/apocrypha/rest-of-esther/10');
    const ch = [[], [], [], [], ['a', 'b', 'c', 'd', 'e']];
    expect(studyRows(esther, ch)).toEqual(['a', 'b', 'c', 'd']);
    expect(readingPath(esther, 14, 1, 4, true)).toBe('/studies/apocrypha/rest-of-esther/14?v=1&end=4&view=group');
  });
});
