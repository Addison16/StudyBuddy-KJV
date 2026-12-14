import { describe, expect, it } from 'vitest';
import { isValidVerse, parseRef } from '@sb/shared';
import { axis, civil, collection, extended, extent, kingdoms, periods } from '../src/atlas/chronology';
import { byName, flood, lifeEnd, lives, luke, matthew, overlap, peopleNamed, personById } from '../src/atlas/family';
import { questions } from '../src/atlas/Evidence';
import { documents } from '../src/lib/history';

describe('the history chart', () => {
  it('uses a continuous scale with no year zero between BC and AD', () => {
    for (let year = -4004; year <= 2026; year++) if (year) expect(civil(axis(year))).toBe(year);
    expect(axis(1) - axis(-1)).toBe(1);
    expect(extent(2026)).toBe(6029);
    expect(periods.every(([year, end], i) => end > year && (!i || year >= periods[i - 1][0]))).toBe(true);
    expect(kingdoms.every(r => r.href.startsWith('https://www.metmuseum.org/'))).toBe(true);
  });

  it('keeps the alternate chronology distinct, validates references and handles ISO BC dates', () => {
    expect(extended).toHaveLength(501);
    expect(new Set(extended.map(e => e.id)).size).toBe(extended.length);
    for (const e of extended) {
      expect(e.year).not.toBe(0);
      expect(parseRef(e.ref)?.start, e.title + ' · ' + e.ref).toBe(e.start);
    }
    expect(extended[0].year).toBe(-4004);
    expect(extended.find(e => e.title === 'Crucifixion and Burial')?.year).toBe(30);
  });

  it('has individual museum links and keeps assigned dates distinct from inscribed or printed ones', () => {
    expect(documents).toHaveLength(30);
    expect(collection).toHaveLength(433);
    expect(new Set(collection.map(e => e.href)).size).toBe(collection.length);
    for (const e of collection) {
      expect(e.year).not.toBe(0);
      expect(e.href).toBe('https://www.metmuseum.org/art/collection/search/' + e.object);
      if (e.ref) expect(parseRef(e.ref)).not.toBeNull();
      if (e.method === 'Dated record') expect(e.date).toMatch(/^dated /);
      expect(['Estimated', 'Dated record', 'Printed date']).toContain(e.method);
    }
    expect(collection.find(r => r.object === 449212)?.year).toBe(1092);
    expect(collection.find(r => r.object === 466569)?.method).toBe('Printed date');
    expect(collection.find(r => r.object === 321524)?.year).toBe(-604);
    expect(collection.some(r => r.object === 327069 || r.object === 327384)).toBe(false);
  });
  it('can find related sources for every study question', () => {
    for (const q of questions) {
      expect(q.refs.every(r => parseRef(r))).toBe(true);
      expect(q.witnesses.every(([, href]) => new URL(href).protocol === 'https:')).toBe(true);
      expect([...documents, ...collection].some(d => (d.title + d.detail).includes(q.term)), q.term).toBe(true);
    }
  });
});

describe('Bible families', () => {
  it('links only to real people and KJV verses', () => {
    expect(byName).toHaveLength(3066);
    expect(personById.size).toBe(byName.length);
    for (const p of byName) {
      expect(p.refs.length && p.refs.every(v => isValidVerse(v)), p.title).toBeTruthy();
      expect([...p.fathers, ...p.mothers, ...p.children, ...p.partners].every(id => id !== p.id && personById.has(id)), p.title).toBe(true);
    }
    expect(peopleNamed('Abram')[0].id).toBe(58);
    expect(personById.get(682)?.children).toContain(1710);
    expect(personById.get(1938)?.fathers).toEqual([]);
  });
  it('keeps Matthew’s and Luke’s separate lines in their own spellings', () => {
    expect(matthew.map(x => x.name).slice(0, 3)).toEqual(['Abraham','Isaac','Jacob']);
    expect(luke[0].name).toBe('Adam');
    for (const list of [luke, matthew]) {
      expect(list.at(-1)?.name).toBe('Jesus');
      expect(list.every(p => parseRef(p.ref))).toBe(true);
      expect(list[list.findIndex(p => p.name === 'David') + 1].name).toBe(list === matthew ? 'Solomon' : 'Nathan');
    }
    expect(luke.filter(p => p.name === 'Cainan')).toHaveLength(2);
  });
  it('calculates whole-year overlap independently of a BC chronology', () => {
    expect(lives.every(p => parseRef(p.ref))).toBe(true);
    expect(flood).toBe(1656);
    expect(lifeEnd).toBe(2369);
    expect(overlap(lives[0], lives[9])).toBe(0);
    expect(overlap(lives[0], lives[7])).toBe(243);
    expect(overlap(lives[7], lives[9])).toBe(600);
    expect(overlap(lives[8], lives[0])).toBe(56);
  });
});
