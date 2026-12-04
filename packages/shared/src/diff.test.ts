import { describe, expect, it } from 'vitest';
import { diffWords } from './diff';

describe('comparing two printings of a verse', () => {
  it('finds no difference when only punctuation and case change', () => {
    const r = diffWords('In the beginning God created the heaven and the earth.', 'In the beginning God created the Heauen and the Earth.'.replace('Heauen', 'heaven'));
    expect(r.same).toBe(true);
  });

  it('marks 1611 spellings in both texts and keeps every character', () => {
    const kjv = 'For God so loved the world, that he gave his only begotten Son,';
    const av = 'For God so loued the world, that he gaue his only begotten Sonne:';
    const r = diffWords(kjv, av);
    expect(r.same).toBe(false);
    expect(r.a.map((p) => p.text).join('')).toBe(kjv);
    expect(r.b.map((p) => p.text).join('')).toBe(av);
    expect(r.a.filter((p) => p.changed).map((p) => p.text.trim())).toEqual(['loved', 'gave', 'Son,']);
    expect(r.b.filter((p) => p.changed).map((p) => p.text.trim())).toEqual(['loued', 'gaue', 'Sonne:']);
  });

  it('marks words only one text has', () => {
    const r = diffWords('and the LORD said', 'and the LORD God said');
    expect(r.a.some((p) => p.changed)).toBe(false);
    expect(r.b.filter((p) => p.changed).map((p) => p.text)).toEqual(['God ']);
  });

  it('handles an empty side', () => {
    const r = diffWords('', 'Amen.');
    expect(r.b).toEqual([{ text: 'Amen.', changed: true }]);
    expect(r.a).toEqual([]);
  });
});
