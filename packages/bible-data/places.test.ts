import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { kjvSpelling } from './build-places';
import { clipRing, simplifyRing } from './snapshot-map';
import { findPlaces, placesInChapter, type PlacesIndex } from '../shared/src/places';
import { vid } from '../shared/src/refs';

const here = dirname(fileURLToPath(import.meta.url));

describe('finding the KJV spelling of a place', () => {
  it('finds the KJV form of a name OpenBible spells another way', () => {
    expect(kjvSpelling('Abel-beth-maacah', 'And they came and besieged him in Abel of Bethmaachah, and they cast up a bank')).toBe('Abel of Bethmaachah');
    expect(kjvSpelling('Abel-beth-maacah', 'and smote Ijon, and Dan, and Abel-beth-maachah, and all Cinneroth')).toBe('Abel-beth-maachah');
    expect(kjvSpelling('Kiriath-jearim', 'And the men of Kirjath-jearim came, and fetched up the ark')).toBe('Kirjath-jearim');
  });

  it('keeps "mount" and "valley" with the name, and leaves off the word before', () => {
    expect(kjvSpelling('Mount Sinai', 'And mount Sinai was altogether on a smoke')).toBe('Mount Sinai');
    expect(kjvSpelling('Valley of Aijalon', 'and thou, Moon, in the valley of Ajalon.')).toBe('Valley of Ajalon');
  });

  it('does not take the name of a people for the place', () => {
    expect(kjvSpelling('Tishbe', 'And Elijah the Tishbite, who was of the inhabitants of Gilead')).toBeNull();
  });
});

describe('cutting the map outline', () => {
  it('cuts a ring to a box', () => {
    const square = clipRing([[0, 0], [10, 0], [10, 10], [0, 10]], [5, -1, 20, 5]);
    expect(square.map((p) => p.join(',')).sort()).toEqual(['10,0', '10,5', '5,0', '5,5']);
  });
  it('simplifies a closed ring without losing it', () => {
    const ring: [number, number][] = Array.from({ length: 40 }, (_, i) => [Math.cos((i / 40) * Math.PI * 2), Math.sin((i / 40) * Math.PI * 2)]);
    const s = simplifyRing(ring, 0.05);
    expect(s.length).toBeGreaterThan(6);
    expect(s.length).toBeLessThan(40);
  });
});

const fixture: PlacesIndex = {
  generated: '',
  credit: '',
  outline: { world: [0, 0, 1, 1], near: [0, 0, 1, 1], land: [], lakes: [], rivers: [], nearLand: [], nearLakes: [], nearRivers: [] },
  places: [
    { id: 'a', n: 'Bethel', t: 'settlement', x: 35.2, y: 31.9, sure: true, v: [vid(1, 12, 8), vid(1, 28, 19)] },
    { id: 'b', n: 'Ai', t: 'settlement', x: 35.2, y: 31.9, sure: true, v: [vid(1, 12, 8)] },
    { id: 'c', n: 'Haran', t: 'settlement', x: 39, y: 36.8, sure: true, v: [vid(1, 12, 4), vid(1, 28, 10)] },
    { id: 'd', n: 'Kirjath-jearim', alt: 'Kiriath-jearim', t: 'settlement', x: 35.1, y: 31.8, sure: true, v: [vid(9, 7, 1)] },
  ],
};

describe('places in a chapter and by name', () => {
  it('lists a chapter’s places in the order they are first named', () => {
    const got = placesInChapter(fixture, 1, 12);
    expect(got.map((g) => g.place.n)).toEqual(['Haran', 'Ai', 'Bethel']);
    expect(got[2].verses).toEqual([vid(1, 12, 8)]);
  });
  it('finds a place by either spelling, ignoring hyphens', () => {
    expect(findPlaces(fixture, 'kiriath').map((p) => p.id)).toEqual(['d']);
    expect(findPlaces(fixture, 'Beth el').map((p) => p.id)).toEqual(['a']);
    expect(findPlaces(fixture, 'ar').map((p) => p.id)).toEqual(['c', 'd']);
  });
});

const built = join(here, '../../apps/server/library/places.json');
describe.skipIf(!existsSync(built))('the built places map', () => {
  const idx = JSON.parse(existsSync(built) ? readFileSync(built, 'utf8') : '{}') as PlacesIndex;
  const byName = (n: string) => idx.places.filter((p) => p.n === n);
  it('puts well-known places where they are', () => {
    const jerusalem = byName('Jerusalem')[0];
    expect(jerusalem.x).toBeCloseTo(35.23, 1);
    expect(jerusalem.y).toBeCloseTo(31.78, 1);
    expect(jerusalem.sure).toBe(true);
    expect(jerusalem.v.length).toBeGreaterThan(700);
    expect(byName('Bethlehem')[0].v.length).toBeGreaterThan(40);
  });
  it('keeps only real verses, and only places with a spot on the map', () => {
    for (const p of idx.places) {
      expect(p.v.length).toBeGreaterThan(0);
      expect(p.x).toBeGreaterThan(-20);
      expect(p.x).toBeLessThan(70);
    }
  });
  it('spells names the KJV way', () => {
    expect(byName('Kirjath-jearim').length).toBe(1);
    expect(byName('Kiriath-jearim').length).toBe(0);
  });
});
