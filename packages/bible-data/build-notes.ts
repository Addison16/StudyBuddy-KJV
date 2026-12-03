// Builds the reference-note sources into one small download per source and book:
//   apps/server/library/notes/<source>/<BOOK>.json.gz and apps/server/library/notes.json
// Sources (all public domain, see sources.json): the Scofield Reference Notes (1917), the Treasury of
// Scripture Knowledge, Matthew Henry's Concise Commentary and John Gill's Exposition.
// The translators' margin notes of 1611 come with the Bible text itself and are not built here.
//
// The build fails when a converted note's text differs from its source with the tags removed, so no
// words can be lost or garbled on the way; verify-notes.ts then checks each note sits on the right verse.
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync, gzipSync } from 'node:zlib';
import { DatabaseSync } from 'node:sqlite';
import { BOOKS } from '../shared/src/books';
import type { NoteEntry, NotesBook, NotesSource } from '../shared/src/types';
import { readSwordZip } from './sword';
import { NoteBuilder, bodyText, parseMySwordHref, parseOsisRef, stripTags, tokens, treasuryList, vid, type Tag } from './notes-lib';

const here = dirname(fileURLToPath(import.meta.url));
const cache = join(here, '.cache');
const out = join(here, '../../apps/server/library');
const sources = JSON.parse(readFileSync(join(here, 'sources.json'), 'utf8')).files as { id: string; file: string; license: string; credit: string; dataPath?: string }[];
const src = (id: string) => sources.find((s) => s.id === id)!;

function fail(msg: string): never {
  console.error(`BUILD FAILED: ${msg}`);
  process.exit(1);
}

// ---------------------------------------------------------------- converters

type Converted = { body: NoteEntry['b']; linked: number; unresolved: string[] };

/** OSIS, as in CrossWire's Scofield and Matthew Henry modules. */
export function fromOsis(raw: string): Converted {
  const nb = new NoteBuilder();
  const hi: string[] = [];
  let ref: { attr: string; text: string } | null = null;
  let firstCell = true;
  for (const t of tokens(raw)) {
    if (typeof t === 'string') {
      if (ref) ref.text += t;
      else nb.text(t);
      continue;
    }
    const tag = t as Tag;
    switch (tag.name) {
      case 'div':
        if (tag.attrs.type === 'x-milestone' || tag.attrs.type === 'book') break;
        nb.br();
        break;
      case 'title':
        nb.br();
        if (tag.selfClose) break;
        nb.bold += tag.close ? -1 : 1;
        if (tag.close) nb.br();
        break;
      case 'hi': {
        if (tag.selfClose) break;
        const type = tag.close ? hi.pop() : tag.attrs.type;
        if (!tag.close) hi.push(type ?? '');
        const d = tag.close ? -1 : 1;
        if (type === 'bold') nb.bold += d;
        else if (type === 'italic') nb.italic += d;
        break;
      }
      case 'reference':
        if (tag.close && ref) {
          nb.ref(ref.text, parseOsisRef(ref.attr), ref.attr);
          ref = null;
        } else if (!tag.close && !tag.selfClose) ref = { attr: tag.attrs.osisref ?? '', text: '' };
        break;
      case 'list': case 'item': case 'lb': case 'p': case 'table':
        nb.br();
        break;
      case 'row':
        nb.br();
        firstCell = true;
        break;
      case 'cell':
        if (!tag.close) {
          if (!firstCell) nb.text(' ');
          firstCell = false;
        }
        break;
      default:
        break; // chapter, milestone, w and the like carry no text of their own
    }
  }
  return { body: nb.done(), linked: nb.refs.linked, unresolved: nb.refs.unresolved };
}

/** ThML, as in CrossWire's Treasury of Scripture Knowledge. */
export function fromThml(raw: string, book: number, chapter: number): Converted {
  const nb = new NoteBuilder();
  let ref: { passage?: string; text: string } | null = null;
  for (const t of tokens(raw)) {
    if (typeof t === 'string') {
      if (ref) ref.text += t;
      else nb.text(t);
      continue;
    }
    const tag = t as Tag;
    if (tag.name === 'br' || tag.name === 'p') nb.br();
    else if (tag.name === 'scripref') {
      if (tag.close && ref) {
        if (ref.passage) nb.ref(ref.text, parseOsisRef(ref.passage), ref.passage);
        else treasuryList(nb, ref.text, book, chapter);
        ref = null;
      } else if (!tag.close) ref = { passage: tag.attrs.passage, text: '' };
    }
  }
  return { body: nb.done(), linked: nb.refs.linked, unresolved: nb.refs.unresolved };
}

/** HTML, as in MySword's edition of Gill. */
export function fromHtml(raw: string): Converted {
  const nb = new NoteBuilder();
  let ref: { href: string; text: string } | null = null;
  for (const t of tokens(raw)) {
    if (typeof t === 'string') {
      if (ref) ref.text += t;
      else nb.text(t);
      continue;
    }
    const tag = t as Tag;
    switch (tag.name) {
      case 'p': case 'br': case 'div':
        nb.br();
        break;
      case 'b': case 'strong':
        nb.bold += tag.close ? -1 : 1;
        break;
      case 'i': case 'em':
        nb.italic += tag.close ? -1 : 1;
        break;
      case 'a':
        if (tag.close && ref) {
          nb.ref(ref.text, parseMySwordHref(ref.href), ref.href);
          ref = null;
        } else if (!tag.close) ref = { href: tag.attrs.href ?? '', text: '' };
        break;
      default:
        break; // span and font only set colours and languages
    }
  }
  return { body: nb.done(), linked: nb.refs.linked, unresolved: nb.refs.unresolved };
}

// ---------------------------------------------------------------- the sources

interface Raw { s: number; e: number; raw: string; kind: 'osis' | 'thml' | 'html' }

/** SWORD commentary entries, with linked verses (one note stored for a range) joined into one note. */
export function swordEntries(id: string, kind: Raw['kind']): Raw[] {
  const s = src(id);
  const map = readSwordZip(readFileSync(join(cache, s.file)), s.dataPath!);
  const keys = [...map.keys()].sort((a, b) => a - b);
  const out: Raw[] = [];
  for (const k of keys) {
    const raw = map.get(k)!;
    if (!stripTags(raw)) continue;
    const last = out[out.length - 1];
    const sameChapter = last && Math.floor(last.e / 1000) === Math.floor(k / 1000) && k % 1000 > 0 && last.e % 1000 > 0;
    if (sameChapter && last.raw === raw && last.e === k - 1) last.e = k;
    else out.push({ s: k, e: k, raw, kind });
  }
  return out;
}

/**
 * A few of the Treasury's longer notes hold the remains of broken Strong's links in every copy found
 * ("[eidolon <See definition 1497|,]"). The remnant is removed and the words around it stay. Counted.
 */
export const treasuryRepairs = { links: 0 };
export function repairTreasury(raw: string): string {
  return raw.replace(/ ?(?:<|&lt;)See\s+definition \d+\|([^<>&\]]*)(?:>|&gt;)?/g, (_, keep: string) => (treasuryRepairs.links++, keep));
}

export const henryClamped: string[] = [];
/**
 * CrossWire's Henry turned the tribe name "Dan." into the abbreviation "Dn" in three places that are not
 * references (Genesis 49 and Joshua 19 outlines, 1 Chronicles 7:1). CCEL's text has "Dan." in each. Counted.
 */
export const henryRepairs: string[] = [];
export function repairHenry(raw: string, s: number): string {
  return raw.replace(/\bDn\b(?!\s*\d)(?=\s|<)/g, () => (henryRepairs.push(String(s)), 'Dan.'));
}
/** Matthew Henry: the part before each "Verses x-y" heading (book introduction, chapter outline) is its own note. */
function henryEntries(): Raw[] {
  const out: Raw[] = [];
  for (const r0 of swordEntries('notes-mhcc', 'osis')) {
    const r = { ...r0, raw: repairHenry(r0.raw, r0.s) };
    const m = r.raw.match(/<div[^>]*subType="x-preverse"[^>]*sID="([^"]+)"[^>]*\/>(.*?)<div[^>]*subType="x-preverse"[^>]*eID="\1"[^>]*\/>/s);
    let rest = r.raw;
    if (m && stripTags(m[2])) {
      rest = r.raw.replace(m[0], '');
      const b = Math.floor(r.s / 1_000_000), c = Math.floor(r.s / 1000) % 1000;
      const split = m[2].search(/<title type="x-s2">/);
      if (/<title type="x-ms">/.test(m[2]) && split > 0) {
        out.push({ s: vid(b, 0, 0), e: vid(b, 0, 0), raw: m[2].slice(0, split), kind: 'osis' });
        out.push({ s: vid(b, c, 0), e: vid(b, c, 0), raw: m[2].slice(split), kind: 'osis' });
      } else out.push({ s: vid(b, c, 0), e: vid(b, c, 0), raw: m[2], kind: 'osis' });
    }
    if (!stripTags(rest)) continue;
    // CrossWire links some verses Henry passes over to the note before them (1 Samuel 25:40-44 to
    // "Verses 32-39"). The note's own heading says which verses it covers, so that range is used.
    const h = stripTags(rest).match(/^Verses? (\d+)(?:-(\d+))?/);
    const end = h ? r.s - (r.s % 1000) + Number(h[2] ?? h[1]) : r.e;
    if (h && Number(h[1]) === r.s % 1000 && end >= r.s && end < r.e) {
      henryClamped.push(`${r.s}-${r.e % 1000} to ${h[0]}`);
      out.push({ ...r, e: end, raw: rest });
    } else out.push({ ...r, raw: rest });
  }
  return out;
}

/** A MySword commentary (a gzipped SQLite file), one row per verse or range. */
export function myswordEntries(gzFile: string): Raw[] {
  // node:sqlite cannot read a gzip stream, so the database is unpacked beside it first.
  const file = join(cache, gzFile.replace(/\.gz$/, ''));
  writeFileSync(file, gunzipSync(readFileSync(join(cache, gzFile))));
  const g = new DatabaseSync(file, { readOnly: true });
  const rows = g.prepare('select book, chapter, fromverse, toverse, data from commentary order by book, chapter, fromverse, id').all() as { book: number; chapter: number; fromverse: number; toverse: number; data: string }[];
  g.close();
  return rows
    .filter((r) => stripTags(r.data))
    .map((r) => ({ s: vid(r.book, r.chapter, r.fromverse), e: vid(r.book, r.chapter, Math.max(r.fromverse, r.toverse)), raw: r.data, kind: 'html' as const }));
}

// ---------------------------------------------------------------- build

const SOURCES: { id: string; name: string; short: string; description: string; entries: () => Raw[] }[] = [
  { id: 'scofield', name: 'Scofield Reference Notes (1917)', short: 'Scofield', description: "C. I. Scofield's notes on key words and doctrines, from the 1917 edition.", entries: () => swordEntries('notes-scofield', 'osis') },
  { id: 'tsk', name: 'Treasury of Scripture Knowledge', short: 'Treasury', description: 'Cross references for every verse, word by word, with notes.', entries: () => myswordEntries(src('notes-tsk').file).map((r) => ({ ...r, raw: repairTreasury(r.raw) })) },
  { id: 'gill', name: "John Gill's Exposition", short: 'Gill', description: 'A verse-by-verse exposition of the whole Bible (1746-1766), with Jewish sources.', entries: () => myswordEntries(src('notes-gill').file) },
  { id: 'mhcc', name: "Matthew Henry's Concise Commentary", short: 'Henry', description: "The concise edition of Matthew Henry's commentary, passage by passage.", entries: henryEntries },
];

export function convert(r: Raw): Converted {
  const b = Math.floor(r.s / 1_000_000), c = Math.floor(r.s / 1000) % 1000;
  return r.kind === 'osis' ? fromOsis(r.raw) : r.kind === 'thml' ? fromThml(r.raw, b, c) : fromHtml(r.raw);
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  rmSync(join(out, 'notes'), { recursive: true, force: true });
  const manifest: NotesSource[] = [];
  for (const def of SOURCES) {
    const s = src(`notes-${def.id}`);
    const raws = def.entries();
    const byBook = new Map<string, NoteEntry[]>();
    let linked = 0, garbled = 0;
    const unresolved: string[] = [];
    for (const r of raws) {
      const conv = convert(r);
      // Nothing lost, nothing added: the note's letters must equal the source's with the tags removed.
      const a = bodyText(conv.body).replace(/\s+/g, ''), b = stripTags(r.raw).replace(/\s+/g, '');
      if (a !== b) {
        garbled++;
        let i = 0;
        while (i < a.length && a[i] === b[i]) i++;
        if (garbled <= 8) console.error(`  ${def.id} ${r.s}: converted text differs from the source at letter ${i}\n    source: …${b.slice(Math.max(0, i - 40), i + 80)}\n    note:   …${a.slice(Math.max(0, i - 40), i + 80)}`);
      }
      linked += conv.linked;
      unresolved.push(...conv.unresolved);
      const bookId = BOOKS[Math.floor(r.s / 1_000_000) - 1]?.id;
      if (!bookId) fail(`${def.id}: entry ${r.s} is outside the 66 books`);
      if (!conv.body.length) continue;
      let list = byBook.get(bookId);
      if (!list) byBook.set(bookId, (list = []));
      list.push({ s: r.s, e: r.e, b: conv.body });
    }
    if (garbled) fail(`${def.id}: ${garbled} notes did not convert letter for letter`);
    if (def.id === 'mhcc' && henryClamped.length) console.log(`  ranges narrowed to the note's own heading: ${henryClamped.join('; ')}`);
    if (def.id === 'mhcc') {
      console.log(`  repaired: "Dn" back to "Dan." at ${henryRepairs.join(', ')}`);
      if (henryRepairs.length !== 3) fail(`mhcc: expected 3 "Dn" repairs, made ${henryRepairs.length}`);
    }
    if (def.id === 'tsk') console.log(`  repaired: ${treasuryRepairs.links} remnants of broken Strong's links removed`);
    const damaged = [...byBook.values()].flat().filter((e) => bodyText(e.b).includes('\ufffd'));
    if (damaged.length) console.log(`  notes still holding an unreadable character: ${damaged.map((e) => e.s).join(', ')}`);
    mkdirSync(join(out, 'notes', def.id), { recursive: true });
    const books: NotesSource['books'] = {};
    let total = 0, count = 0;
    for (const book of BOOKS) {
      const entries = (byBook.get(book.id) ?? []).sort((x, y) => x.s - y.s || x.e - y.e);
      const doc: NotesBook = { format: 1, source: def.id, book: book.id, entries };
      const gz = gzipSync(Buffer.from(JSON.stringify(doc)), { level: 9 });
      writeFileSync(join(out, 'notes', def.id, `${book.id}.json.gz`), gz);
      books[book.id] = { bytes: gz.length, sha256: createHash('sha256').update(gz).digest('hex'), entries: entries.length };
      total += gz.length;
      count += entries.length;
    }
    manifest.push({ id: def.id, name: def.name, short: def.short, description: def.description, credit: s.credit, license: s.license, books, bytes: total });
    console.log(`${def.name}: ${count} notes, ${linked} references linked, ${unresolved.length} left as text, ${(total / 1024 / 1024).toFixed(2)} MB`);
    if (unresolved.length) console.log(`  examples left as text: ${[...new Set(unresolved)].slice(0, 8).join(' | ')}`);
    const missing = BOOKS.filter((b) => !byBook.get(b.id)?.length).map((b) => b.id);
    if (missing.length) fail(`${def.id}: no notes at all for ${missing.join(', ')}`);
  }
  writeFileSync(join(out, 'notes.json'), JSON.stringify({ generated: new Date().toISOString(), sources: manifest }, null, 2));
  console.log('Done.');
}
