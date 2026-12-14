// Turns the KJV USFM source, the Strong's dictionaries and the cross references into the app's library packs.
// Output: apps/server/library/{kjv,strongs,related}.json.gz, packs.json, and packages/shared/src/versecounts.ts.
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { unzipSync, strFromU8 } from 'fflate';
import { BOOKS, BOOK_BY_ID, findBook } from '../shared/src/books';
import { FLAG_ADD, FLAG_WJ, type BiblePack, type Chapter, type StrongsEntry, type Token, type Verse } from '../shared/src/types';
import { locate, plainOf, replaceText, setFlag, splitAt } from './tokens';

const here = dirname(fileURLToPath(import.meta.url));
const cache = join(here, '.cache');
const out = join(here, '../../apps/server/library');
mkdirSync(out, { recursive: true });
const sources = JSON.parse(readFileSync(join(here, 'sources.json'), 'utf8')).files as {
  id: string; file: string; license: string; credit: string;
}[];
const src = (id: string) => sources.find((s) => s.id === id)!;

function fail(msg: string): never {
  console.error(`BUILD FAILED: ${msg}`);
  process.exit(1);
}

// ---------------------------------------------------------------- KJV
const normStrong = (s: string) => {
  const m = s.trim().split(/\s+/)[0].match(/^([GH])0*(\d+)([a-z]?)$/i);
  return m ? `${m[1].toUpperCase()}${m[2]}` : '';
};

const zip = unzipSync(readFileSync(join(cache, src('kjv').file)));
const text: Record<string, Chapter[]> = {};
const counts = { chapters: 0, verses: 0, words: 0, notes: 0, titles: 0, add: 0, wj: 0, nd: 0, pilcrows: 0, ndCaps: 0 };

// A divine name (\nd) is printed in capitals in every edition: LORD, GOD, JAH. The source has 11 in
// mixed case ("Lord" in 1 Samuel 16:7, "Jah" in Psalm 68:4), so the text would read differently from
// what the reader shows. Capitalise the letters before any apostrophe ("LORD’s" stays as it is).
const capsName = (s: string) => {
  const up = s.replace(/^[A-Za-z]+/, (w) => w.toUpperCase());
  if (up !== s) counts.ndCaps++;
  return up;
};

const MASTER =
  /\\\+?w ([^|\\]*)\|strong="([^"]*)"\\\+?w\*|\\f \+ \\fr [^\\]*\\ft (.*?)\\f\*|\\c (\d+)|\\v (\d+) ?|\\(\+?)([a-z]+\d?)(?:(\*)| ?)|([^\\]+)/g;

for (const [name, bytes] of Object.entries(zip)) {
  if (!name.endsWith('.usfm')) continue;
  const raw = strFromU8(bytes);
  const idm = raw.match(/^\\id (\w{3})/m);
  if (!idm) fail(`no \\id in ${name}`);
  const bookId = idm[1];
  // The file number is not trusted; the book code comes from inside the file.
  if (!BOOK_BY_ID[bookId]) fail(`unknown book ${bookId} in ${name}`);
  const body = raw
    .split(/\r?\n/)
    .filter((l) => !/^\\(id|h|toc\d|mt\d|ide|rem)\b/.test(l))
    .join('\n');

  const chapters: Chapter[] = [];
  let ch: Chapter | null = null;
  let verse: Verse | null = null;
  let target: Token[] | null = null; // where text goes
  let mode: 'none' | 'verse' | 'title' | 'heading' = 'none';
  let heading = '';
  let pendingPara = false;
  let flags = 0;

  const push = (tok: Token) => {
    if (!target) return;
    if (flags & 4) tok = typeof tok === 'string' ? capsName(tok) : [capsName(tok[0]), tok[1], tok[2]];
    const last = target[target.length - 1];
    if (typeof tok === 'string') {
      if (flags === 0) {
        if (typeof last === 'string') target[target.length - 1] = last + tok;
        else target.push(tok);
      } else {
        if (Array.isArray(last) && last[1] === '' && last[2] === flags) last[0] += tok;
        else target.push([tok, '', flags]);
      }
    } else {
      target.push(tok);
    }
  };

  const closeHeading = () => {
    if (mode === 'heading') {
      heading = heading.replace(/\s+/g, ' ').trim();
    }
  };

  for (const m of body.matchAll(MASTER)) {
    const [, wText, wStrong, fText, cNum, vNum, , marker, star, plain] = m;
    if (wText !== undefined) {
      if (mode === 'heading') { heading += wText; continue; }
      counts.words++;
      push([wText, normStrong(wStrong), flags]);
    } else if (fText !== undefined) {
      if (verse) {
        counts.notes++;
        // Drop the character markers inside the note. A closing marker keeps the space after it ("LORD save").
        (verse.f ??= []).push([verse.t.length, fText.replace(/\\\+?[a-z]+\*|\\\+?[a-z]+ ?/g, '').replace(/\s+/g, ' ').trim()]);
      }
    } else if (cNum !== undefined) {
      closeHeading();
      if (mode === 'heading' && heading && ch) ch.post = [heading];
      heading = '';
      ch = { v: [] };
      chapters.push(ch);
      counts.chapters++;
      if (Number(cNum) !== chapters.length) fail(`${bookId} chapter ${cNum} out of order`);
      verse = null; target = null; mode = 'none'; flags = 0;
    } else if (vNum !== undefined) {
      if (!ch) fail(`${bookId} verse before chapter`);
      closeHeading();
      verse = { t: [] };
      if (mode === 'heading' && heading) verse.h = heading;
      heading = '';
      if (pendingPara) verse.p = 1;
      pendingPara = false;
      ch.v.push(verse);
      counts.verses++;
      if (Number(vNum) !== ch.v.length) fail(`${bookId} ${chapters.length}:${vNum} out of order`);
      target = verse.t; mode = 'verse'; flags = 0;
    } else if (marker !== undefined) {
      switch (marker) {
        case 'p': case 'q1': case 'b':
          if (marker !== 'b') pendingPara = true;
          break;
        case 'd':
          if (!ch) break;
          ch.d = []; target = ch.d; mode = 'title'; counts.titles++;
          break;
        case 's1':
          mode = 'heading'; heading = ''; target = null;
          break;
        case 'add': if (!star) counts.add++; flags = star ? flags & ~1 : flags | 1; break;
        case 'wj': if (!star) counts.wj++; flags = star ? flags & ~2 : flags | 2; break;
        case 'nd': if (!star) counts.nd++; flags = star ? flags & ~4 : flags | 4; break;
        case 'tl': break;
        default:
          fail(`unexpected marker \\${marker} in ${bookId}`);
      }
    } else if (plain !== undefined) {
      let t = plain.replace(/\s+/g, ' ');
      if (mode === 'heading') { heading += t; continue; }
      if (t.includes('¶')) {
        counts.pilcrows++;
        if (verse && mode === 'verse') verse.p = 1;
        t = t.replace(/¶\s?/g, '');
      }
      if (t) push(t);
    }
  }
  closeHeading();
  if (mode === 'heading' && heading && ch) ch.post = [heading];

  // Tidy whitespace at the edges of each verse and title.
  const tidy = (toks: Token[]) => {
    if (!toks.length) return;
    // Collapse doubled spaces that straddle two tokens.
    let prevSpace = true;
    for (let i = 0; i < toks.length; i++) {
      const tk = toks[i];
      let s = typeof tk === 'string' ? tk : tk[0];
      if (prevSpace) s = s.replace(/^\s+/, '');
      s = s.replace(/\s{2,}/g, ' ');
      if (typeof tk === 'string') toks[i] = s;
      else tk[0] = s;
      if (s) prevSpace = /\s$/.test(s);
    }
    for (let i = toks.length - 1; i >= 0; i--) {
      const tk = toks[i];
      if ((typeof tk === 'string' ? tk : tk[0]) === '') toks.splice(i, 1);
    }
    if (!toks.length) return;
    const first = toks[0];
    if (typeof first === 'string') toks[0] = first.replace(/^\s+/, '');
    else first[0] = first[0].replace(/^\s+/, '');
    const li = toks.length - 1;
    const last = toks[li];
    if (typeof last === 'string') toks[li] = last.replace(/\s+$/, '');
    else last[0] = last[0].replace(/\s+$/, '');
    for (let i = toks.length - 1; i >= 0; i--) if (toks[i] === '') toks.splice(i, 1);
  };
  for (const c of chapters) {
    c.v.forEach((v) => tidy(v.t));
    if (c.d) tidy(c.d);
  }
  text[bookId] = chapters;
}

// ---- Corrections and margin marks
// Every fix is listed, with its reason and the copies that agree, in kjv-corrections.json.
// A fix whose place is not found exactly once fails the build, so a changed source cannot be patched blindly.
interface Correction { ref: string; at?: string; text?: string; italic?: boolean; red?: boolean; note?: string; noteText?: string; why: string }
const corrections = (JSON.parse(readFileSync(join(here, 'kjv-corrections.json'), 'utf8')) as { corrections: Correction[] }).corrections;
for (const fix of corrections) {
  const m = fix.ref.match(/^(\w{3}) (\d+):(\d+)$/);
  const verse = m && text[m[1]]?.[Number(m[2]) - 1]?.v[Number(m[3]) - 1];
  if (!verse) fail(`correction ${fix.ref}: no such verse`);
  if (fix.note !== undefined) {
    const i = (verse.f ?? []).findIndex(([, n]) => n === fix.note);
    if (i < 0) fail(`correction ${fix.ref}: no margin note "${fix.note}"`);
    verse.f![i][1] = fix.noteText!;
    continue;
  }
  let span: { start: number; end: number };
  try {
    span = locate(plainOf(verse.t), fix.at!);
  } catch (e) {
    fail(`correction ${fix.ref}: ${(e as Error).message}`);
  }
  if (fix.text !== undefined) replaceText(verse.t, span.start, span.end, fix.text);
  if (fix.italic !== undefined) setFlag(verse.t, span.start, span.end, FLAG_ADD, fix.italic);
  if (fix.red !== undefined) setFlag(verse.t, span.start, span.end, FLAG_WJ, fix.red);
}

// The source puts every margin note at the end of its verse. Each note starts with the words it is
// about ("moving: or, creeping"; "the light from…: Heb. between the light…"), so the mark is placed
// right after the first place those words occur in the verse. Notes whose words cannot be found stay
// at the end of the verse, and are counted.
const anchor = { placed: 0, title: 0, end: 0 };
const unplaced: string[] = [];
const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** Where the words a note is about end in the text, trying the exact words first and looser forms after. */
function findKey(plain: string, note: string): number {
  const key = note.split(':')[0].replace(/…$/, '').replace(/LORD(?=[a-z])/, 'LORD ').trim();
  if (!key) return -1;
  const tries = [
    `(?<![\\w’'])${escapeRe(key)}(?![\\w’'])`, // the exact words
    `(?<![\\w’'])${escapeRe(key)}`, // the words at the start of a longer word ("plain" in "plains")
    `(?<![\\w’'])${escapeRe(key.split(/…|,/)[0].trim())}(?![\\w’'])`, // "Shupham…Hupham", "Hadar, Pau": the first name
  ];
  for (const t of tries) {
    const hit = new RegExp(t, 'i').exec(plain);
    if (hit && hit[0]) return hit.index + hit[0].length;
  }
  return -1;
}
for (const [bookId, chapters] of Object.entries(text)) {
  chapters.forEach((c, ci) => {
    c.v.forEach((v, vi) => {
      if (!v.f) return;
      const plain = plainOf(v.t);
      const keep: [number, string][] = [];
      const offsets: number[] = [];
      for (const [, note] of v.f) {
        let at = findKey(plain, note);
        // A note on a psalm's title sits on verse 1 in the source; it belongs to the title.
        if (at < 0 && vi === 0 && c.d) {
          const tAt = findKey(plainOf(c.d), note);
          if (tAt >= 0) {
            splitAt(c.d, tAt);
            let pos = 0;
            const idx = c.d.findIndex((t) => (pos += (typeof t === 'string' ? t : t[0]).length) === tAt);
            (c.df ??= []).push([idx, note]);
            anchor.title++;
            continue;
          }
        }
        if (at < 0) {
          anchor.end++;
          unplaced.push(`${bookId} ${ci + 1}:${vi + 1} ${note}`);
          at = plain.length;
        } else anchor.placed++;
        offsets.push(at);
        keep.push([0, note]);
      }
      for (const o of offsets) splitAt(v.t, o);
      // After all the splits, a mark sits after the token that ends at its offset.
      const ends: number[] = [];
      let pos = 0;
      for (const t of v.t) ends.push((pos += (typeof t === 'string' ? t : t[0]).length));
      v.f = keep.map(([, note], i) => [Math.max(0, ends.indexOf(offsets[i])), note]);
      if (!v.f.length) delete v.f;
    });
  });
}

// ---- Count checks against the measured source
const expect = (label: string, got: number, want: number) => {
  if (got !== want) fail(`${label}: expected ${want}, got ${got}`);
  console.log(`  ${label}: ${got} ok`);
};
console.log('KJV text');
expect('books', Object.keys(text).length, 66);
expect('chapters', counts.chapters, 1189);
expect('verses', counts.verses, 31102);
expect('tagged words', counts.words, 349308);
expect('margin notes', counts.notes, 6959);
expect('psalm titles', counts.titles, 116);
expect('supplied-word runs', counts.add, 21510);
expect('words of Christ runs', counts.wj, 2038);
expect('divine names put in capitals', counts.ndCaps, 11);
expect('corrections applied', corrections.length, 102);
console.log(`  margin marks placed at their words: ${anchor.placed} in verses, ${anchor.title} in psalm titles; left at the end of the verse: ${anchor.end}`);
for (const u of unplaced) console.log(`    left at the end: ${u}`);
expect('margin marks placed', anchor.placed + anchor.title + anchor.end, 6959);
if (anchor.end > 12) fail('more margin notes than expected could not be placed at their words');
for (const b of BOOKS) {
  if (text[b.id]?.length !== b.chapters) fail(`${b.name} should have ${b.chapters} chapters`);
}
// Spot checks
const plainVerse = (book: string, c: number, v: number) =>
  text[book][c - 1].v[v - 1].t.map((t) => (typeof t === 'string' ? t : t[0])).join('');
const spot: [string, number, number, string][] = [
  ['JHN', 3, 16, 'For God so loved the world, that he gave his only begotten Son, that whosoever believeth in him should not perish, but have everlasting life.'],
  ['GEN', 1, 1, 'In the beginning God created the heaven and the earth.'],
  ['JHN', 11, 35, 'Jesus wept.'],
  ['PSA', 23, 1, 'The LORD is my shepherd; I shall not want.'],
];
for (const [b, c, v, want] of spot) {
  const got = plainVerse(b, c, v);
  if (got !== want) fail(`spot check ${b} ${c}:${v}: "${got}"`);
}
console.log('  spot checks ok');

const pack: BiblePack = { format: 1, source: src('kjv').credit, text };
const kjvJson = JSON.stringify(pack);

// Verse counts for the shared reference library.
const vc = BOOKS.map((b) => text[b.id].map((c) => c.v.length));
writeFileSync(
  join(here, '../shared/src/versecounts.ts'),
  `// Generated by packages/bible-data/build-bible.ts from the KJV source. Do not edit.\n` +
    `export const VERSE_COUNTS: number[][] = ${JSON.stringify(vc)};\n`,
);

// ---------------------------------------------------------------- Strong's
console.log("Strong's dictionaries");
const strongs: Record<string, StrongsEntry> = {};
for (const id of ['strongs-hebrew', 'strongs-greek']) {
  const js = readFileSync(join(cache, src(id).file), 'utf8');
  const start = js.indexOf('{', js.indexOf('= {') );
  const end = js.lastIndexOf('};');
  const obj = JSON.parse(js.slice(start, end + 1)) as Record<string, Record<string, string>>;
  for (const [k, e] of Object.entries(obj)) {
    const key = normStrong(k);
    if (!key) continue;
    const entry: StrongsEntry = { l: e.lemma ?? '' };
    if (e.xlit || e.translit) entry.x = e.xlit ?? e.translit;
    if (e.pron) entry.p = e.pron;
    if (e.derivation) entry.r = e.derivation;
    if (e.strongs_def) entry.d = e.strongs_def;
    if (e.kjv_def) entry.k = e.kjv_def;
    strongs[key] = entry;
  }
}
const nH = Object.keys(strongs).filter((k) => k[0] === 'H').length;
const nG = Object.keys(strongs).filter((k) => k[0] === 'G').length;
console.log(`  ${nH} Hebrew and ${nG} Greek entries`);
if (nH < 8600 || nG < 5500) fail("Strong's dictionaries look incomplete");

// ---------------------------------------------------------------- Related verses
console.log('Related verses');
const xz = unzipSync(readFileSync(join(cache, src('cross-references').file)));
const xtxt = strFromU8(xz['cross_references.txt']);
if (!xtxt.startsWith('From Verse\tTo Verse\tVotes')) fail('unexpected OpenBible format');
const osis = (s: string): number => {
  const [b, c, v] = s.split('.');
  const book = findBook(b);
  if (!book) return 0;
  const chapter = text[book.id]?.[Number(c) - 1];
  if (!chapter?.v[Number(v) - 1]) return 0;
  return book.n * 1_000_000 + Number(c) * 1000 + Number(v);
};
const rel = new Map<number, [number, number, number][]>();
let rows = 0, unmatched = 0;
for (const line of xtxt.split('\n')) {
  if (!line || line.startsWith('From')) continue;
  const [from, to, votesS] = line.split('\t');
  const votes = Number(votesS);
  if (!(votes > 0)) continue;
  const f = osis(from);
  const [a, b] = to.split('-');
  const s = osis(a), e = b ? osis(b) : s;
  // OpenBible uses 3 John 1:15 in five links. The KJV ends at verse 14.
  if (!f || !s || !e || e < s) { unmatched++; continue; }
  rows++;
  let list = rel.get(f);
  if (!list) rel.set(f, (list = []));
  list.push([s, e, votes]);
}
if (rows !== 341480 || unmatched !== 5) fail(`review OpenBible links: ${rows} valid, ${unmatched} unmatched`);
const related: Record<string, number[][]> = {};
let kept = 0;
for (const [f, list] of rel) {
  list.sort((x, y) => y[2] - x[2]);
  related[f] = list.slice(0, 12).map(([s, e]) => (s === e ? [s] : [s, e]));
  kept += related[f].length;
}
console.log(`  ${rows} links with positive votes, ${kept} kept (top 12 per verse)`);

// ---------------------------------------------------------------- Write packs
function writePack(id: string, json: string) {
  const gz = gzipSync(Buffer.from(json), { level: 9 });
  writeFileSync(join(out, `${id}.json.gz`), gz);
  return { bytes: gz.length, raw: json.length, sha256: createHash('sha256').update(gz).digest('hex') };
}
const k = writePack('kjv', kjvJson);
const s = writePack('strongs', JSON.stringify(strongs));
const r = writePack('related', JSON.stringify(related));
const manifest = {
  generated: new Date().toISOString(),
  packs: [
    { id: 'kjv', name: 'King James Bible', required: true, description: 'The whole KJV with italics, red letters, margin notes and Strong\'s tags.', ...k, license: src('kjv').license, credit: src('kjv').credit },
    { id: 'strongs', name: "Word meanings (Strong's)", required: false, description: "Hebrew and Greek word entries for every tagged word.", ...s, license: src('strongs-hebrew').license, credit: src('strongs-hebrew').credit.replace('Hebrew ', 'Hebrew and Greek ') },
    { id: 'related', name: 'Related verses', required: false, description: 'The strongest related verses for every verse, ranked by votes.', ...r, license: src('cross-references').license, credit: src('cross-references').credit },
  ],
};
writeFileSync(join(out, 'packs.json'), JSON.stringify(manifest, null, 2));
for (const p of manifest.packs) console.log(`  ${p.id}.json.gz ${(p.bytes / 1024 / 1024).toFixed(2)} MB`);
console.log('Done.');
