// Builds the Bible dictionaries and topical indexes into one file each:
//   apps/server/library/dict/<id>.json.gz (DictBook) and apps/server/library/dict.json (the list)
// All four are public domain and come from CrossWire's SWORD modules (see sources.json for each file,
// its checksum and why it may be shared):
//   Easton's Illustrated Bible Dictionary (1897), Smith's Dictionary of the Bible (1884),
//   Nave's Topical Bible (1896) and Torrey's New Topical Text Book (1897).
// Every article keeps its work's words: the build fails when an article's text differs from its source
// with the tags removed. Bible references are linked; "see" references to other articles link to them.
// verify-notes.ts then compares every article with a second copy from the Christian Classics Ethereal Library.
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import type { DictArticle, DictBody, DictBook, DictSource } from '../shared/src/types';
import { NoteBuilder, bodyText, bookOf, parseOsisRef, stripTags, tokens, treasuryList, validVerse, type Tag } from './notes-lib';
import { readSwordDictZip, type SwordArticle } from './sword-ld';

const here = dirname(fileURLToPath(import.meta.url));
const cache = join(here, '.cache');
const out = join(here, '../../apps/server/library');
const sources = JSON.parse(readFileSync(join(here, 'sources.json'), 'utf8')).files as { id: string; file: string; license: string; credit: string; dataPath?: string; originName?: string; originUrl?: string }[];
const src = (id: string) => sources.find((s) => s.id === id)!;

function fail(msg: string): never {
  console.error(`BUILD FAILED: ${msg}`);
  process.exit(1);
}

/** "AFFECTIONS, THE" -> "Affections, the"; "ABRAHAM'S BOSOM" -> "Abraham's Bosom". */
export function readable(key: string): string {
  const small = new Set(['of', 'the', 'and', 'in', 'to', 'a', 'an', 'for', 'on', 'by', 'or', 'as', 'at', 'with']);
  // Torrey files "The Emblems of the Holy Spirit" as "EMBLEMS OF THE HOLY SPIRIT, THE".
  key = key.replace(/^(.*), (THE|A|AN)$/i, '$2 $1');
  return key.toLowerCase().replace(/[a-z]+/g, (w, i: number) => (i > 0 && small.has(w) ? w : w[0].toUpperCase() + w.slice(1)))
    .replace(/(['’])S\b/g, '$1s');
}

export interface Report { linked: number; unresolved: string[]; chained: number; corrected: string[] }

/**
 * A Bible reference inside an article, read from its markup (osisRef or passage). A reference that is only
 * numbers ("11", "21:6") continues the one before it: "Rev. 1:8, 11; 21:6" is Revelation 1:8, 1:11 and 21:6.
 * Easton's module marks every such continuation as Genesis (Gen.1.11) while keeping its chapter and verse
 * right, so there the book is taken from the reference before it, and each one put right is reported.
 * Torrey's references have no markup and are read from the printed list ("Joh 10:7,9; 14:6; Ro 5:2").
 */
class RefReader {
  book = 0;
  chapter = 0;
  constructor(private nb: NoteBuilder, private report: Report, private fixGenesis: boolean) {}
  read(display: string, attr: string | undefined, key: string) {
    if (!attr) {
      const state = treasuryList(this.nb, display, this.book, this.chapter);
      this.book = state.book;
      this.chapter = state.chapter;
      return;
    }
    let span = parseOsisRef(attr.replace(/^Bible:/, ''));
    const named = /^\s*(?:[1-3]\s?)?[A-Za-z]/.test(display);
    if (span && !named) this.report.chained++;
    if (span && !named && this.fixGenesis && this.book > 1 && Math.floor(span[0] / 1_000_000) === 1) {
      const shift = (id: number) => this.book * 1_000_000 + (id % 1_000_000);
      const moved: [number, number] = [shift(span[0]), shift(span[1])];
      const ok = (id: number) => validVerse(this.book, Math.floor(id / 1000) % 1000, id % 1000);
      span = ok(moved[0]) && ok(moved[1]) ? moved : null;
      this.report.corrected.push(`${key}: "${display}"`);
    }
    if (!span) {
      // Markup listing several verses ("nu 33:47,48"): its book, and the printed list read in that book.
      const b = bookOf(attr.replace(/^Bible:/, '').match(/^(?:[1-3]\s?)?[A-Za-z]+/)?.[0] ?? '');
      if (b && /^[\d\s:,;–-]+$/.test(display.replace(/^\s*(?:[1-3]\s?)?[A-Za-z]+\.?\s*/, ''))) {
        const book = named ? 0 : this.fixGenesis && b.n === 1 && this.book > 1 ? this.book : b.n;
        if (!named && book !== b.n) this.report.corrected.push(`${key}: "${display}"`);
        const state = treasuryList(this.nb, display, book, !named && book === this.book ? this.chapter : 0);
        this.book = state.book;
        this.chapter = state.chapter;
        return;
      }
    }
    this.nb.ref(display, span, attr);
    if (span) {
      this.book = Math.floor(span[1] / 1_000_000);
      this.chapter = Math.floor(span[1] / 1000) % 1000;
    }
  }
}

function finish(nb: NoteBuilder, report: Report): DictBody {
  report.linked += nb.refs.linked;
  report.unresolved.push(...nb.refs.unresolved);
  return nb.done() as DictBody;
}

/** Easton and Nave: TEI. */
export function fromTei(raw: string, work: string, key: string, report: Report): DictBody {
  const nb = new NoteBuilder();
  const rr = new RefReader(nb, report, work === 'Easton');
  let ref: { osis?: string; target?: string; text: string } | null = null;
  let skip = 0;
  for (const t of tokens(raw)) {
    if (typeof t === 'string') {
      if (skip) continue;
      if (ref) ref.text += t;
      else nb.text(t.replace(/→\s*/g, ''));
      continue;
    }
    const tag = t as Tag;
    switch (tag.name) {
      case 'title':
        skip += tag.close ? -1 : 1;
        break;
      case 'p': case 'lb': case 'list': case 'item':
        nb.br();
        break;
      case 'foreign': case 'hi':
        if (!tag.selfClose) nb.italic += tag.close ? -1 : 1;
        break;
      case 'ref':
        if (!tag.close) ref = { osis: tag.attrs.osisref, target: tag.attrs.target, text: '' };
        else if (ref) {
          if (ref.target) nb.term(ref.text, ref.target.replace(new RegExp(`^${work}:`, 'i'), ''));
          else rr.read(ref.text, ref.osis, key);
          ref = null;
        }
        break;
      default:
        break; // entryFree, def
    }
  }
  return finish(nb, report);
}

/** Smith and Torrey: ThML. */
export function fromThml(raw: string, key: string, report: Report): DictBody {
  const nb = new NoteBuilder();
  const rr = new RefReader(nb, report, false);
  let ref: { passage?: string; text: string } | null = null;
  let term: string | null = null;
  let brs = 0;
  const flush = (beforeRef: boolean) => {
    // Torrey prints each line of a topic, a line break, then its references: kept on one line.
    if (brs >= 2 || (brs === 1 && !beforeRef)) nb.br();
    else if (brs === 1) nb.text(' ');
    brs = 0;
  };
  for (const t of tokens(raw)) {
    if (typeof t === 'string') {
      if (ref) ref.text += t;
      else if (term !== null) term += t;
      else {
        if (!t.trim()) continue;
        flush(false);
        nb.text(t);
      }
      continue;
    }
    const tag = t as Tag;
    switch (tag.name) {
      case 'br':
        brs++;
        break;
      case 'ol': case 'ul': case 'li': case 'p':
        brs = 2;
        break;
      case 'i': case 'em':
        if (!tag.selfClose) nb.italic += tag.close ? -1 : 1;
        break;
      case 'b': case 'strong':
        if (!tag.selfClose) nb.bold += tag.close ? -1 : 1;
        break;
      case 'scripref':
        if (!tag.close) { flush(true); ref = { passage: tag.attrs.passage, text: '' }; }
        else if (ref) { rr.read(ref.text, ref.passage, key); ref = null; }
        break;
      case 'term':
        if (!tag.close) { flush(false); term = ''; }
        else if (term !== null) { nb.term(term, term.toUpperCase()); term = null; }
        break;
      default:
        break;
    }
  }
  return finish(nb, report);
}

interface DictDef {
  id: string;
  name: string;
  short: string;
  description: string;
  author: string;
  work: string;
  kind: DictSource['kind'];
  encoding?: 'windows-1252';
  format: 'tei' | 'thml';
  /** The module's file name inside its folder. */
  base: string;
}
export const DICTS: DictDef[] = [
  { id: 'easton', name: "Easton's Bible Dictionary", short: 'Easton', description: 'Short articles on the people, places and words of the Bible.', author: 'M. G. Easton', work: 'Illustrated Bible Dictionary, third edition, 1897', kind: 'dictionary', format: 'tei', base: 'easton' },
  { id: 'smith', name: "Smith's Bible Dictionary", short: 'Smith', description: 'Longer articles on the people, places, customs and history of the Bible.', author: 'William Smith', work: 'A Dictionary of the Bible, 1884 edition', kind: 'dictionary', format: 'thml', encoding: 'windows-1252', base: 'smith' },
  { id: 'nave', name: "Nave's Topical Bible", short: 'Nave', description: 'Over 5,000 subjects, each with every verse that speaks to it.', author: 'Orville J. Nave', work: "Nave's Topical Bible, 1896", kind: 'topical', format: 'tei', base: 'dict' },
  { id: 'torrey', name: "Torrey's New Topical Textbook", short: 'Torrey', description: 'About 600 Bible subjects, each set out line by line with its verses.', author: 'R. A. Torrey', work: 'The New Topical Text Book, 1897', kind: 'topical', format: 'thml', base: 'torrey' },
];

export function readDict(def: DictDef): SwordArticle[] {
  const s = src(`dict-${def.id}`);
  return readSwordDictZip(readFileSync(join(cache, s.file)), `${s.dataPath}${def.base}`, def.encoding);
}

/** What the converted text must equal: the source with tags (and Easton's own title) removed, ignoring spaces and dashes. */
export const comparable = (s: string) => s.replace(/[\s\-–—→:]/g, '');

export function convertArticle(def: DictDef, a: SwordArticle, report: Report): DictArticle {
  const b = def.format === 'tei' ? fromTei(a.text, def.short, a.key, report) : fromThml(a.text, a.key, report);
  const title = def.id === 'easton' ? a.text.match(/<title>([^<]*)<\/title>/)?.[1]?.trim() : undefined;
  return { k: a.key, h: title || readable(a.key), b };
}

const normKey = (s: string) => s.toUpperCase().replace(/[’`]/g, "'").replace(/[^A-Z0-9' ]+/g, ' ').replace(/\s+/g, ' ').trim();
/**
 * Points every "see" link at an article the work has: the name it gives, the words printed, or the part
 * before a comma ("RIGHTEOUS, UNION OF" is under RIGHTEOUS). A link to no article is left as plain text.
 */
export function resolveSees(articles: DictArticle[]): string[] {
  const keys = new Map(articles.map((a) => [normKey(a.k), a.k]));
  const left: string[] = [];
  for (const a of articles) for (const p of a.b) {
    p.forEach((r, i) => {
      if (!Array.isArray(r) || r[0] !== 4) return;
      const [, shown, key] = r;
      const tries = [key, shown, key.split(',')[0], shown.split(',')[0], key.split(/[ ,]/)[0]].map(normKey);
      const hit = tries.map((t) => keys.get(t)).find(Boolean);
      if (hit) r[2] = hit;
      else { p[i] = shown; left.push(`${a.k} → ${key}`); }
    });
  }
  return left;
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  rmSync(join(out, 'dict'), { recursive: true, force: true });
  mkdirSync(join(out, 'dict'), { recursive: true });
  const manifest: (DictSource & { bytes: number; sha256: string })[] = [];
  for (const def of DICTS) {
    const s = src(`dict-${def.id}`);
    const report: Report = { linked: 0, unresolved: [], chained: 0, corrected: [] };
    const articles: DictArticle[] = [];
    let garbled = 0;
    for (const a of readDict(def)) {
      const art = convertArticle(def, a, report);
      const mine = comparable(bodyText(art.b as never)), theirs = comparable(stripTags(a.text.replace(/<title>[^<]*<\/title>/, '')));
      if (mine !== theirs) {
        garbled++;
        let i = 0;
        while (i < mine.length && mine[i] === theirs[i]) i++;
        if (garbled <= 8) console.error(`  ${def.id} ${a.key}: converted text differs from the source at letter ${i}\n    source:  …${theirs.slice(Math.max(0, i - 40), i + 80)}\n    article: …${mine.slice(Math.max(0, i - 40), i + 80)}`);
      }
      if (!art.b.length) continue;
      articles.push(art);
    }
    if (garbled) fail(`${def.id}: ${garbled} articles did not convert letter for letter`);
    const seeLeft = resolveSees(articles);
    const damaged = articles.filter((x) => bodyText(x.b as never).includes('�'));
    if (damaged.length) fail(`${def.id}: unreadable characters in ${damaged.slice(0, 5).map((x) => x.k).join(', ')}`);
    const doc: DictBook = { format: 1, source: def.id, articles };
    const gz = gzipSync(Buffer.from(JSON.stringify(doc)), { level: 9 });
    writeFileSync(join(out, 'dict', `${def.id}.json.gz`), gz);
    if (!s.originName || !s.originUrl) fail(`${def.id}: no origin given`);
    manifest.push({
      id: def.id, name: def.name, short: def.short, description: def.description, author: def.author, work: def.work, kind: def.kind,
      credit: s.credit, license: s.license, origin: { name: s.originName!, url: s.originUrl! }, articles: articles.length,
      bytes: gz.length, sha256: createHash('sha256').update(gz).digest('hex'),
    });
    console.log(`${def.name}: ${articles.length} articles, ${report.linked} references linked, ${report.unresolved.length} left as text, ${(gz.length / 1024 / 1024).toFixed(2)} MB`);
    if (report.chained) console.log(`  ${report.chained} references continue the one before${report.corrected.length ? `; ${report.corrected.length} of them marked as Genesis in the module and put back in their book, e.g. ${report.corrected.slice(0, 3).join('; ')}` : ''}`);
    if (report.unresolved.length) console.log(`  examples left as text: ${[...new Set(report.unresolved)].slice(0, 8).join(' | ')}`);
    if (seeLeft.length) console.log(`  ${seeLeft.length} "see" references name no article of the work and are left as text, e.g. ${seeLeft.slice(0, 4).join('; ')}`);
  }
  writeFileSync(join(out, 'dict.json'), JSON.stringify({ generated: new Date().toISOString(), sources: manifest }, null, 2));
  console.log('Done.');
}
