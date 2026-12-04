// Bible dictionaries and topical indexes (Easton, Smith, Nave, Torrey; see packages/bible-data/build-dicts.ts):
// looking up a headword, reading an article, and finding where a verse is cited. Loaded on first use.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import type { DictArticle, DictBody, DictBook, DictCitation, DictSource } from '@sb/shared';
import { config } from './config';

interface Loaded {
  sources: DictSource[];
  books: Map<string, DictArticle[]>;
  /** Normalised headword -> places it is found. */
  heads: Map<string, { source: string; k: string; h: string }[]>;
  /** Verse id -> where it is cited. */
  cites: Map<number, DictCitation[]>;
}
let loaded: Loaded | null = null;

/** "ABRAHAM’S BOSOM" and "Abraham's bosom" look up the same. */
export const norm = (s: string) => s.toUpperCase().replace(/[’`]/g, "'").replace(/[^A-Z0-9' ]+/g, ' ').replace(/\s+/g, ' ').trim();

const runText = (r: DictBody[number][number]) => (typeof r === 'string' ? r : r[1]);
/** The words of a topic's line before its first reference: "Is a fruit of the Spirit". */
function lineLabel(p: DictBody[number], source: string): string {
  const i = p.findIndex((r) => Array.isArray(r) && r[0] === 3);
  let s = p.slice(0, i < 0 ? p.length : i).map(runText).join('').replace(/^[\s.→-]*(?:\d+\.\s+)?/, '');
  // Torrey prints the book of the first reference as text before it ("Gentle Mt 11:29").
  if (source === 'torrey') s = s.replace(/(\S)\s+(?:[1-3]\s?)?[A-Z][a-z]{0,4}\.?\s*$/, '$1');
  s = s.replace(/[\s,;:.(–-]+$/, '').trim();
  // Nave prints its headings in capitals: "INSTANCES OF LOVE FOR JESUS" reads as "Instances of love for Jesus".
  if (s === s.toUpperCase() && /[A-Z]{3}/.test(s)) s = s[0] + s.slice(1).toLowerCase().replace(/\b(jesus|christ|god|lord|holy spirit|israel)\b/g, (w) => w.replace(/\b[a-z]/g, (c) => c.toUpperCase()));
  return s;
}

/** Verses in a range longer than this are cited only at its start (Nave lists whole books). */
const SPREAD = 40;

function load(): Loaded {
  if (loaded) return loaded;
  const l: Loaded = { sources: [], books: new Map(), heads: new Map(), cites: new Map() };
  const file = join(config.libraryDir, 'dict.json');
  // Optional: a library built before the dictionaries existed still starts.
  if (!existsSync(file)) return (loaded = l);
  l.sources = (JSON.parse(readFileSync(file, 'utf8')).sources as (DictSource & { bytes: number; sha256: string })[]).map(({ bytes: _b, sha256: _s, ...s }) => s);
  for (const s of l.sources) {
    const book = JSON.parse(gunzipSync(readFileSync(join(config.libraryDir, 'dict', `${s.id}.json.gz`))).toString('utf8')) as DictBook;
    l.books.set(s.id, book.articles);
    const seen = new Set<string>();
    for (const a of book.articles) {
      if (!seen.has(a.k)) {
        seen.add(a.k);
        const n = norm(a.h);
        let list = l.heads.get(n);
        if (!list) l.heads.set(n, (list = []));
        list.push({ source: s.id, k: a.k, h: a.h });
      }
      for (const p of a.b) {
        const line = s.kind === 'topical' ? lineLabel(p, s.id) || undefined : undefined;
        for (const r of p) {
          if (!Array.isArray(r) || r[0] !== 3) continue;
          const [, , start, end] = r;
          const last = end - start <= SPREAD && Math.floor(end / 1000) === Math.floor(start / 1000) ? end : start;
          for (let v = start; v <= last; v++) {
            let list = l.cites.get(v);
            if (!list) l.cites.set(v, (list = []));
            const prev = list.find((c) => c.source === s.id && c.k === a.k);
            if (!prev) list.push(line ? { source: s.id, k: a.k, h: a.h, line } : { source: s.id, k: a.k, h: a.h });
            else if (line && prev.line !== line && !(prev.line ?? '').includes(line)) prev.line = prev.line ? `${prev.line}; ${line}` : line;
          }
        }
      }
    }
  }
  return (loaded = l);
}

const STOP = new Set('THE AND THAT THEY THEM THEIR THEE THOU THY THINE HIS HER HIM UNTO SHALL WITH WHICH FROM FOR WAS WERE ARE NOT BUT ALL HATH HAVE HAD SAID SAITH THIS THESE THOSE THERE WHEN THEN WILL YOU YOUR YE OUR OUT INTO UPON ALSO EVEN SHOULD WOULD MAY MIGHT ONE TWO NOW WHO WHOM WHAT LET MADE MAKE CAME COME GO WENT ITS ANY EVERY NO NOR SO HE SHE WE ME MY OF TO IN IS IT AS BE BY ON OR AN A I O'.split(' '));

export const dict = {
  sources: () => load().sources,
  /** Headwords that match: the whole word first, then those that start with it, then any that contain it. */
  search(q: string, limit = 60) {
    const n = norm(q);
    if (n.length < 2) return [];
    const { heads, books } = load();
    const scored: { score: number; source: string; k: string; h: string }[] = [];
    for (const [head, list] of heads) {
      const score = head === n ? 0 : head.startsWith(n) ? 1 : head.split(' ').some((w) => w === n) ? 2 : head.includes(n) ? 3 : -1;
      if (score >= 0) for (const x of list) scored.push({ score, ...x });
    }
    scored.sort((a, b) => a.score - b.score || a.h.length - b.h.length || a.h.localeCompare(b.h));
    return scored.slice(0, limit).map(({ score: _s, ...x }) => {
      const first = books.get(x.source)!.find((a) => a.k === x.k)!;
      const text = first.b.slice(0, 3).map((p) => p.map(runText).join('')).join(' ');
      return { ...x, preview: text.length > 160 ? `${text.slice(0, 157).replace(/\s+\S*$/, '')}…` : text };
    });
  },
  /** Every article with this headword in one work (Easton has two called Kadesh). */
  article(source: string, k: string): { source: DictSource; k: string; h: string; bodies: DictBody[]; others: { source: string; k: string }[] } | null {
    const l = load();
    const s = l.sources.find((x) => x.id === source);
    const list = l.books.get(source)?.filter((a) => a.k === k || norm(a.k) === norm(k));
    if (!s || !list?.length) return null;
    const others = (l.heads.get(norm(list[0].h)) ?? []).filter((x) => x.source !== source).map(({ source: o, k: ok }) => ({ source: o, k: ok }));
    return { source: s, k: list[0].k, h: list[0].h, bodies: list.map((a) => a.b), others };
  },
  /** Where a verse is cited, and the headwords that name words in it ("Aaron", "Jerusalem"). */
  verse(v: number, text: string) {
    const l = load();
    const cites = l.cites.get(v) ?? [];
    const words: { h: string; places: { source: string; k: string }[] }[] = [];
    const seen = new Set<string>();
    for (const raw of text.match(/[A-Za-z’']+/g) ?? []) {
      let w = norm(raw).replace(/'S$/, '');
      if (w.length < 3 || STOP.has(w) || seen.has(w)) continue;
      // Only names and the words a dictionary explains: plain words must match a headword exactly.
      let hit = l.heads.get(w);
      if (!hit && w.endsWith('S')) hit = l.heads.get((w = w.slice(0, -1)));
      if (!hit || seen.has(w)) continue;
      seen.add(w);
      words.push({ h: hit[0].h, places: hit.map((x) => ({ source: x.source, k: x.k })) });
    }
    return { cites, words };
  },
};
