import { describe, expect, it } from 'vitest';
import { parseRef } from '@sb/shared';
import { documents, historyEvents } from '../src/lib/history';
import { matchesRecord } from '../src/lib/witnesses';
import { locate, searchChart, yearTarget } from '../src/atlas/adams';
import { guide } from '../src/atlas/adams-guide';
import { tilePaths } from '../src/atlas/AdamsOffline';
import words from '../src/atlas/adams-words.json?raw';
import sheet from '../src/atlas/adams-sheet.json';

describe('Adams’ chart', () => {
  it('distinguishes the Qin connection, printed caption and publication date', () => {
    const wall = historyEvents.find(e => e.adams === 'wall')!;
    expect(wall).toMatchObject({ year:-220, method:'Estimated', href:'https://whc.unesco.org/en/list/438/' });
    expect(wall.detail).toContain('263–236 BC');
    expect(documents.find(d => d.adams)).toMatchObject({year:1881,method:'Printed date'});
    expect(documents.find(d => matchesRecord(d, 'Adams chart'))?.year).toBe(1881);
    for (const term of ['Chinese Wall', 'Great Wall of China', 'Chi-Hoang-Ti', 'Qin Shi Huang']) {
      expect(searchChart(term)[0]?.id, term).toBe('wall');
    }
    expect(locate('wall')).toMatchObject({x:29544,y:4764});
  });
  it('covers the whole printed ruler, excluding year zero and the later reference columns', () => {
    expect(yearTarget(0)).toBeUndefined();
    expect(yearTarget(-4005)).toBeUndefined();
    expect(yearTarget(1882)).toBeUndefined();
    let last = 0;
    for (let year = -4004; year <= 1881; year++) {
      if (year === 0) continue;
      const point = yearTarget(year)!;
      if (!point || point.x <= last || point.x >= 47000) throw Error('Invalid position at ' + year);
      last = point.x;
    }
    expect(searchChart('220 B.C.')[0]?.id).toBe('year--220');
    expect(searchChart('1881 AD')[0]?.id).toBe('year-1881');
    expect(searchChart('AD 33')[0]?.id).toBe('year-33');
    expect(searchChart('1').slice(0,2).map(e => e.title)).toEqual(['1 BC','AD 1']);
    expect(locate('year--1')!.x).toBeLessThan(locate('year-1')!.x);
    expect(locate('word-999999')).toBeUndefined();
  });
  it('opens guided stops, KJV passages and search results within the original sheet', () => {
    expect(new Set(guide.map(p => p.id)).size).toBe(guide.length);
    expect(guide.length).toBeGreaterThan(110);
    for (const item of guide) {
      expect(locate(item.id)).toBe(item);
      expect(item.x > 0 && item.x < sheet.width && item.y > 0 && item.y < sheet.height, item.title).toBe(true);
      if (item.reference) expect(parseRef(item.reference), item.reference).not.toBeNull();
    }
    const rows: [string,number,number,number,number][] = JSON.parse(words);
    expect(rows.length).toBeGreaterThan(15000);
    expect(rows.every(([word,x,y,w,h]) => /^[a-z]+$/.test(word) && x>=0 && y>=0 && x+w<=sheet.width && y+h<=sheet.height)).toBe(true);
    const london = searchChart('London').find(v => v.id.startsWith('word-'))!;
    expect(locate(london.id)).toEqual(london);
    expect(london.highlight).toBeDefined();
    expect(searchChart('Babel')[0]?.reference).toBe('Genesis 11:1-9');
  });
  it('uses unique zoom tiles including all four edges and the wall at full resolution', () => {
    const paths = tilePaths();
    expect(new Set(paths).size).toBe(657);
    for (const tile of ['0/0_0','16/0_0','16/65_0','16/0_6','16/65_6','16/38_6']) {
      expect(paths).toContain('/assets/' + sheet.directory + '/' + tile + '.jpeg');
    }
  });
});
