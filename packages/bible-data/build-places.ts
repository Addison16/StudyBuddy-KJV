// Builds the places map: every place the KJV names, where it was, and the verses that name it.
//
// Places come from OpenBible.info's Bible geocoding data (ancient.jsonl, CC BY 4.0, pinned in
// sources.json). Only verses where OpenBible says the KJV itself names the place are kept. Each place is
// put at its best identification; when that identification scores below 500, which OpenBible's readme
// gives as the line for high confidence, the place is marked as not sure. The name is the KJV's own
// spelling, found in the verses that name the place ("Abelbethmaachah", not "Abel-beth-maacah").
// The outline is the snapshot made by snapshot-map.ts from Natural Earth (public domain).
// Output: apps/server/library/places.json
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';
import { BOOKS } from '../shared/src/books';
import { vid } from '../shared/src/refs';
import type { MapOutline, Place, PlacesIndex } from '../shared/src/places';
import { foldName as fold } from '../shared/src/places';

const here = dirname(fileURLToPath(import.meta.url));
const cache = join(here, '.cache');
const lib = join(here, '../../apps/server/library');

type Raw = {
  id: string;
  friendly_id: string;
  types?: string[];
  identifications?: { score?: { vote_total?: number }; resolutions?: { lonlat?: string }[] }[];
  verses?: { sort: string; translations?: string[] }[];
};

/** Edit distance. */
export function distance(a: string, b: string): number {
  const d = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = d[0];
    d[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const t = d[j];
      d[j] = Math.min(d[j] + 1, d[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = t;
    }
  }
  return d[b.length];
}

const NOUNS = new Set(['mount', 'mountain', 'valley', 'sea', 'gate', 'brook', 'river', 'pool', 'wilderness', 'plain', 'land', 'city', 'hill', 'tower', 'well', 'field', 'rock', 'cave', 'wood', 'isle', 'haven', 'havens', 'gulf', 'desert']);
const LINKS = new Set(['of', 'the']);
const OPENERS = new Set(['And', 'The', 'Then', 'But', 'For', 'So', 'Now', 'In', 'Unto', 'Thus', 'Behold', 'O', 'Also', 'From', 'To', 'Is', 'Are', 'Go', 'Get', 'Let', 'When', 'Which', 'Who', 'Even', 'Yea', 'This']);

/**
 * The KJV's spelling of a place name in one verse: the run of words closest to the name in letters. A run
 * starts with a capitalised word (or "mount", "valley" and the like before one), may hold "of" and
 * "the", and ends with a capitalised word. Null when nothing is close.
 */
export function kjvSpelling(name: string, verse: string): string | null {
  const want = fold(name);
  const words = verse.split(/\s+/).map((w) => w.replace(/^[^A-Za-z]+|[^A-Za-z-]+$/g, '').replace(/'s$/, ''));
  const cap = (w: string) => /^[A-Z]/.test(w) && !OPENERS.has(w);
  let best: { s: string; d: number } | null = null;
  for (let i = 0; i < words.length; i++) {
    if (!cap(words[i]) && !NOUNS.has(words[i].toLowerCase())) continue;
    for (let j = i; j < Math.min(words.length, i + 4); j++) {
      const w = words[j];
      if (j > i && !(cap(w) || LINKS.has(w) || /^[A-Z]/.test(w))) break;
      if (!cap(w) || (j > i && OPENERS.has(w))) continue;
      const s = words.slice(i, j + 1).join(' ');
      // "Tishbite" and "Philistines" name the people, not the place.
      if (/(ites?|ines|eans|ians)$/i.test(s) && !/(ites?|ines|eans|ians)$/i.test(name)) continue;
      const d = distance(fold(s), want) / Math.max(want.length, fold(s).length);
      if (!best || d < best.d) best = { s: s[0].toUpperCase() + s.slice(1), d };
    }
  }
  return best && best.d <= 0.3 ? best.s : null;
}

function verseText(kjv: { text: Record<string, { v: { t: (string | [string, ...unknown[]])[] }[] }[]> }, id: string, ch: number, v: number) {
  const tokens = kjv.text[id]?.[ch - 1]?.v[v - 1]?.t;
  return tokens ? tokens.map((x) => (typeof x === 'string' ? x : x[0])).join('') : '';
}

function main() {
  const raw = readFileSync(join(cache, 'openbible-ancient.jsonl'), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l) as Raw);
  const outline = JSON.parse(readFileSync(join(cache, 'map-outline.json'), 'utf8')) as MapOutline & { source: string };
  const kjv = JSON.parse(gunzipSync(readFileSync(join(lib, 'kjv.json.gz'))).toString('utf8'));
  const places: Place[] = [];
  let unsure = 0;
  let respelled = 0;
  for (const r of raw) {
    const ids = r.identifications ?? [];
    const at = ids.findIndex((i) => i.resolutions?.some((x) => x.lonlat));
    if (at < 0) continue;
    const [x, y] = ids[at].resolutions!.find((x) => x.lonlat)!.lonlat!.split(',').map(Number);
    const verses: number[] = [];
    const spellings = new Map<string, number>();
    const name = r.friendly_id.replace(/ \d+$/, '');
    for (const v of r.verses ?? []) {
      if (!v.translations?.includes('kjv')) continue;
      const b = Number(v.sort.slice(0, 2));
      const ch = Number(v.sort.slice(2, 5));
      const n = Number(v.sort.slice(5, 8));
      const book = BOOKS[b - 1];
      if (!book || ch < 1 || ch > book.chapters) throw new Error(`${r.friendly_id}: bad verse ${v.sort}`);
      verses.push(vid(b, ch, n));
      const s = kjvSpelling(name, verseText(kjv, book.id, ch, n));
      if (s) spellings.set(s, (spellings.get(s) ?? 0) + 1);
    }
    if (!verses.length || !Number.isFinite(x) || !Number.isFinite(y)) continue;
    const kjvName = [...spellings].sort((a, b) => b[1] - a[1])[0]?.[0] ?? name;
    // Only the first word is capitalised in "Valley of Salt" and similar, so keep OpenBible's case for those.
    // When the KJV writes it more than one way ("Beth-lehem", "Bethlehem"), the form OpenBible uses wins if the KJV has it.
    const n = fold(kjvName) === fold(name) && (kjvName.toLowerCase() === name.toLowerCase() || spellings.has(name)) ? name : kjvName;
    const sure = (ids[0]?.score?.vote_total ?? 0) >= 500 && at === 0;
    if (!sure) unsure++;
    if (fold(n) !== fold(name)) respelled++;
    places.push({
      id: r.id,
      n,
      ...(fold(n) !== fold(name) ? { alt: name } : {}),
      t: r.types?.[0] ?? 'place',
      x: Number(x.toFixed(4)),
      y: Number(y.toFixed(4)),
      sure,
      v: [...new Set(verses)].sort((a, b) => a - b),
    });
  }
  places.sort((a, b) => a.n.localeCompare(b.n));
  const index: PlacesIndex = {
    generated: new Date().toISOString().slice(0, 10),
    credit:
      'Places and their identifications from OpenBible.info Bible Geocoding Data (CC BY 4.0), some coordinates from OpenStreetMap contributors (ODbL). Coastlines, lakes and rivers from Natural Earth (public domain).',
    places,
    outline: {
      world: outline.world,
      near: outline.near,
      land: outline.land,
      lakes: outline.lakes,
      rivers: outline.rivers,
      nearLand: outline.nearLand,
      nearLakes: outline.nearLakes,
      nearRivers: outline.nearRivers,
    },
  };
  const text = JSON.stringify(index);
  writeFileSync(join(lib, 'places.json'), text);
  const refs = places.reduce((t, p) => t + p.v.length, 0);
  console.log(`Places: ${places.length} places named in ${refs} KJV verses (${unsure} not sure where, ${respelled} spelled the KJV way), ${(text.length / 1024).toFixed(0)} KB.`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
