import { describe, expect, it } from 'vitest';
import { DEFAULT_EDITION, EDITIONS, ONLINE_EDITIONS, editionById } from '@sb/shared';
import { gatewayUrl, parsePersonalBible, webReference } from '../src/lib/modernBibles';

describe('modern Bible reader', () => {
  it('keeps the KJV default and handles the two NASB versions distinctly', () => {
    expect(DEFAULT_EDITION).toBe('kjv');
    expect(editionById('unknown').id).toBe('kjv');
    expect(ONLINE_EDITIONS.map(e => e.gateway)).toEqual(['NASB1995', 'NASB', 'LSB', 'NKJV', 'NRSVUE', 'NET']);
    for (const e of ONLINE_EDITIONS) {
      expect(editionById(e.id)).toBe(e);
      expect(EDITIONS.find(p => p.id === e.id)).toBeUndefined();
      const url = new URL(gatewayUrl('2 Chronicles 22:2', e.id, 'kjv'));
      expect(url.origin + url.pathname).toBe('https://www.biblegateway.com/passage/');
      expect(url.searchParams.get('search')).toBe('2 Chronicles 22:2');
      expect(url.searchParams.get('version')).toBe('KJV;' + e.gateway);
    }
    expect(new URL(gatewayUrl('Jude', 'nasb2020', 'nasb1995')).searchParams.get('version')).toBe('NASB1995;NASB');
    expect(new URL(gatewayUrl('Jude', 'net', 'net')).searchParams.get('version')).toBe('NET');
  });
  it('preserves exact references and handles one-chapter books and non-contiguous selections', () => {
    expect(webReference(14022002, [], false)).toBe('2 Chronicles 22:2');
    expect(webReference(14022002, [], true)).toBe('2 Chronicles 22');
    expect(webReference(65001005, [], true)).toBe('Jude');
    expect(webReference(43003016, [43003019, 43003017, 43003016], false)).toBe('John 3:16-17, 19');
  });
  it('keeps personal copies separate by chapter with gaps instead of renumbering', () => {
    const copy = parsePersonalBible('2 Chronicles 22:2 Sample two\n2CH\t22\t4\tSample four\n2 Kings 8:26 Parallel');
    expect(copy.count).toBe(3);
    expect(copy.chapters).toHaveLength(2);
    expect(copy.chapters[0].value.v.map(v => v.t.join('')).slice(0, 4)).toEqual(['', 'Sample two', '', 'Sample four']);
    expect(copy.chapters[1].value.v[25].t).toEqual(['Parallel']);
    expect(parsePersonalBible('[{"book":43,"chapter":3,"verse":16,"text":"Example"}]').chapters[0].book.id).toBe('JHN');
  });
  it.each(['', 'garbage', 'John 3:37 text', 'John 3:4 one\nJohn 3:4 two', 'Tobit 1:1 test', 'Acts 0:9 test', 'Gene 1:2 test', '[{"book":true,"chapter":1,"verse":1,"text":"bad"}]'])(
    'rejects empty, duplicate or out-of-range input %s', input => expect(() => parsePersonalBible(input)).toThrow());
});
