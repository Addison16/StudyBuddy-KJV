import { describe, expect, it } from 'vitest';
import { isValidVerse, parseRef } from '@sb/shared';
import {
  byChurchId, byDate, childrenOf, churchEntries, churchRoot, dateOf, findChurches, milestonesOf,
  pathTo, sources,
} from '../src/atlas/churchHistory';

describe('the church timeline', () => {
  it('keeps the tree and the date index connected, including other influences and unions', () => {
    expect(byChurchId.size).toBe(churchEntries.length);
    expect(byDate[0]).toBe(churchRoot);
    for (const [i, entry] of byDate.entries()) {
      expect(entry.year).toBeGreaterThanOrEqual(byDate[i - 1]?.year ?? 1);
      const path = pathTo(entry);
      expect(path[0]).toBe(churchRoot);
      if (entry !== churchRoot) {
        expect([entry.from, entry.eventOf].filter(Boolean)).toHaveLength(1);
        const parent = path.at(-2)!;
        expect(entry.year).toBeGreaterThanOrEqual(parent.year);
        expect(entry.from ? childrenOf(parent) : milestonesOf(parent)).toContain(entry);
      }
      for (const id of entry.related ?? []) {
        expect(id).not.toBe(entry.id);
        expect(byChurchId.has(id), id).toBe(true);
      }
    }
  });

  it('distinguishes the imperial decree from a church founding or schism', () => {
    expect(findChurches('AD 380').map(e => e.id)).toContain('thessalonica');
    expect(findChurches('380 C.E.')).toEqual(findChurches('A.D. 380'));
    expect(byChurchId.get('thessalonica')?.kind).toBe('Imperial policy');
    expect(milestonesOf(churchRoot).map(e => e.id)).toContain('thessalonica');
    expect(childrenOf(churchRoot).map(e => e.id)).toEqual(['east', 'oriental', 'orthodox', 'catholic']);
    expect(pathTo(byChurchId.get('lutheran')!).map(e => e.id)).toEqual(['apostles', 'catholic', 'reformation', 'lutheran']);
    expect(byChurchId.get('schism')?.year).toBe(1054);
  });

  it('searches displayed dates, spelling variants, aliases and references', () => {
    for (const query of ["Jehovah's Witnesses", 'Jehovahs witnesses', 'JW', '1931', 'John 20:28']) {
      expect(findChurches(query).map(e => e.id)).toContain('witnesses');
    }
    expect(findChurches('Zurich').map(e => e.id)).toContain('reformed');
    expect(findChurches('1870s').map(e => e.id)).toContain('students');
    expect(dateOf(churchRoot)).toBe('First century AD');
    expect(findChurches('unmatched search')).toHaveLength(0);
  });

  it('validates all passage endpoints and provides sources for later history', () => {
    for (const entry of byDate) {
      expect(entry.refs.length).toBeGreaterThan(0);
      for (const ref of entry.refs) {
        const passage = parseRef(ref)!;
        expect(passage, ref).toBeTruthy();
        expect(isValidVerse(passage.start) && isValidVerse(passage.end), ref).toBe(true);
      }
      if (entry.kind !== 'New Testament') expect(entry.sources.length, entry.id).toBeGreaterThan(0);
      for (const key of entry.sources) {
        const [label, url] = sources[key];
        expect(label.trim()).toBeTruthy();
        expect(new URL(url).protocol).toBe('https:');
      }
    }
  });
});
