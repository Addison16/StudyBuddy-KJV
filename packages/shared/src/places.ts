// Places named in the KJV, where they were, and the outline of the Bible lands they are drawn on.
// Built by packages/bible-data/build-places.ts from OpenBible.info's Bible geocoding data.
import { vBook, vChapter } from './refs';

export interface Place {
  id: string;
  /** The name as the KJV spells it. */
  n: string;
  /** OpenBible's name, when it is spelled differently from the KJV ("Abel-beth-maacah"). */
  alt?: string;
  /** settlement, region, mountain, river, body of water, ... */
  t: string;
  /** Longitude and latitude, in degrees. */
  x: number;
  y: number;
  /** False when scholars are not agreed where it was: the map shows the likeliest spot. */
  sure: boolean;
  /** Verses (vid) where the KJV names the place. */
  v: number[];
}

export interface MapOutline {
  world: [number, number, number, number];
  near: [number, number, number, number];
  /** Rings and lines, each as [lon, lat, lon, lat, ...]. */
  land: number[][];
  lakes: number[][];
  rivers: number[][];
  nearLand: number[][];
  nearLakes: number[][];
  nearRivers: number[][];
}

export interface PlacesIndex {
  generated: string;
  credit: string;
  places: Place[];
  outline: MapOutline;
}

/** Places named in a chapter, in the order they first appear, with the verses that name them. */
export function placesInChapter(idx: PlacesIndex, book: number, ch: number): { place: Place; verses: number[] }[] {
  const out: { place: Place; verses: number[]; first: number }[] = [];
  for (const place of idx.places) {
    const verses = place.v.filter((v) => vBook(v) === book && vChapter(v) === ch);
    if (verses.length) out.push({ place, verses, first: verses[0] });
  }
  return out.sort((a, b) => a.first - b.first || a.place.n.localeCompare(b.place.n)).map(({ place, verses }) => ({ place, verses }));
}

/** Places whose name begins with, then contains, the words typed. */
export function findPlaces(idx: PlacesIndex, q: string, limit = 30): Place[] {
  const f = foldName(q);
  if (!f) return [];
  const starts: Place[] = [];
  const has: Place[] = [];
  for (const p of idx.places) {
    const names = [foldName(p.n), p.alt ? foldName(p.alt) : ''];
    if (names.some((n) => n.startsWith(f))) starts.push(p);
    else if (names.some((n) => n.includes(f))) has.push(p);
  }
  const byUse = (a: Place, b: Place) => b.v.length - a.v.length;
  return [...starts.sort(byUse), ...has.sort(byUse)].slice(0, limit);
}

/** Lowercase letters only, so "Beth-el" finds "Bethel". */
export const foldName = (s: string) => s.toLowerCase().replace(/[^a-z]/g, '');

/** Map coordinates: longitude squeezed by the cosine of the Holy Land's latitude, north up. */
const SQUEEZE = Math.cos((32 * Math.PI) / 180);
export const project = (lon: number, lat: number): [number, number] => [lon * SQUEEZE, -lat];
