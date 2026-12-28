import { describe, expect, it } from 'vitest';
import { EDITIONS, ONLINE_EDITIONS } from '@sb/shared';
import { historyTitle, translationHistory } from '../src/lib/translationHistory';

describe('Bible translation histories', () => {
  it('covers every reader edition and the four Old Testament comparisons', () => {
    const editions = [...EDITIONS, ...ONLINE_EDITIONS];
    const ids = [...editions.map(e => e.id), 'jps', 'brenton', 'peshitta', 'lucianic'] as const;
    expect(Object.keys(translationHistory).sort()).toEqual([...ids].sort());
    for (const edition of editions) expect(historyTitle(edition.id)).toBe(edition.name);
    for (const id of ids) {
      const { dates, who, from, why, notice, sources } = translationHistory[id];
      for (const field of [historyTitle(id), dates, who, from, why, notice]) expect(field.trim()).not.toBe('');
      expect(sources.length).toBeGreaterThan(0);
      for (const [name, url] of sources) {
        expect(name.trim()).not.toBe('');
        expect(new URL(url).protocol).toBe('https:');
      }
    }
  });

  it('distinguishes printings, revisions and provisional study translations', () => {
    const h = translationHistory;
    expect(h.av1611.dates).toContain('1611');
    expect(h.kjv.dates).toContain('1769');
    expect(h['kjv-cambridge'].dates).toContain('Cambridge');
    expect(h.nasb1995.from).not.toEqual(h.nasb2020.from);
    expect(h.lsb.notice).toContain('Yahweh');
    for (const draft of [h.lucianic, h.peshitta]) expect(draft.who + draft.from).toMatch(/AI-assisted .*drafts/);
  });
});
