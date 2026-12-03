// Checks every verse of the built KJV pack, word for word, against three independent copies:
//   - the Pure Cambridge Edition (bibleprotector.com), the reference text;
//   - Project Gutenberg eBook #10;
//   - CrossWire's KJV module 3.1.
// It also checks the italic (supplied) words against the PCE and CrossWire, the words of Christ against
// CrossWire, and the translators' margin notes against CrossWire.
// Every difference from the PCE must be explained in kjv-variants.json, or the check fails.
// Writes docs/reports/kjv-check.md with every difference listed.
//   pnpm data:fetch --verify && pnpm data:bible && pnpm data:verify
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';
import { unzipSync } from 'fflate';
import { BOOKS } from '../shared/src/books';
import { VERSE_COUNTS } from '../shared/src/versecounts';
import type { BiblePack, Token } from '../shared/src/types';
import { readSwordZip } from './sword';

const here = dirname(fileURLToPath(import.meta.url));
const cache = join(here, '.cache');
const root = join(here, '../..');
const sources = JSON.parse(readFileSync(join(here, 'sources.json'), 'utf8')) as { verify: { id: string; file: string; dataPath?: string; credit: string }[] };
const vsrc = (id: string) => sources.verify.find((s) => s.id === id)!;

type Key = string; // "GEN 1:1"
const keys: Key[] = [];
BOOKS.forEach((b, bi) => VERSE_COUNTS[bi].forEach((n, ci) => { for (let v = 1; v <= n; v++) keys.push(`${b.id} ${ci + 1}:${v}`); }));
const keyOf = (bi: number, c: number, v: number) => `${BOOKS[bi].id} ${c}:${v}`;

// ---------------------------------------------------------------- the four copies

const pack = JSON.parse(gunzipSync(readFileSync(join(root, 'apps/server/library/kjv.json.gz'))).toString('utf8')) as BiblePack;
const app = new Map<Key, Token[]>();
BOOKS.forEach((b, bi) => pack.text[b.id].forEach((c, ci) => c.v.forEach((v, vi) => app.set(keyOf(bi, ci + 1, vi + 1), v.t))));
const appText = (k: Key) => app.get(k)!.map((t) => (typeof t === 'string' ? t : t[0])).join('');

const pce = new Map<Key, string>();
{
  const zip = unzipSync(readFileSync(join(cache, vsrc('pce').file)));
  const lines = new TextDecoder('windows-1252').decode(Object.values(zip)[0]).split(/\r?\n/).filter((l) => l.trim());
  if (lines.length !== 31102) throw new Error(`PCE has ${lines.length} lines`);
  lines.forEach((l, i) => {
    const m = l.match(/^\S+ (\d+):(\d+) (.*)$/);
    const [bid, cv] = keys[i].split(' ');
    if (!m || `${m[1]}:${m[2]}` !== cv) throw new Error(`PCE line ${i + 1} is not ${bid} ${cv}`);
    // <<Psalm titles>> and <<subscriptions>> are kept apart in the app, so they are compared separately.
    pce.set(keys[i], m[3].replace(/^<<.*?>> ?/, '').replace(/ ?<<.*?>>$/, ''));
  });
}

const pg = new Map<Key, string>();
{
  let t = readFileSync(join(cache, vsrc('gutenberg').file), 'utf8').replace(/^﻿/, '').replace(/\r\n/g, '\n');
  t = t.slice(t.indexOf('*** START'), t.indexOf('*** END'));
  const title = 'The First Book of Moses: Called Genesis';
  t = t.slice(t.indexOf(title, t.indexOf(title) + 10));
  let bi = -1;
  for (const m of t.matchAll(/(?:^|(?<=\s))(\d+):(\d+)\s(.*?)(?=\s\d+:\d+\s|\n\n\n|$)/gs)) {
    const c = Number(m[1]), v = Number(m[2]);
    if (c === 1 && v === 1) bi++;
    pg.set(keyOf(bi, c, v), m[3]);
  }
  if (pg.size !== 31102 || bi !== 65) throw new Error(`Gutenberg parsed as ${pg.size} verses in ${bi + 1} books`);
}

const cwRaw = new Map<Key, string>();
{
  const s = vsrc('crosswire-kjv');
  const entries = readSwordZip(readFileSync(join(cache, s.file)), s.dataPath!);
  for (const k of keys) {
    const [bid, cv] = k.split(' ');
    const [c, v] = cv.split(':').map(Number);
    const n = BOOKS.findIndex((b) => b.id === bid) + 1;
    cwRaw.set(k, entries.get(n * 1_000_000 + c * 1_000 + v)!);
  }
}
const cwClean = (s: string) =>
  s
    .replace(/<note.*?<\/note>/gs, '')
    .replace(/<title.*?<\/title>/gs, '')
    .replace(/<div[^>]*type="colophon"[^>]*>.*?<\/div>/gs, '')
    .replace(/<divineName>(.*?)<\/divineName>/gs, (_, x: string) => x.replace(/<[^>]+>/g, '').toUpperCase());
const cw = new Map<Key, string>([...cwRaw].map(([k, s]) => [k, cwClean(s).replace(/<[^>]+>/g, '')]));

// ---------------------------------------------------------------- normalising

const ACROSTIC = /^(ALEPH|BETH|GIMEL|DALETH|HE|VAU|ZAIN|CHETH|TETH|JOD|CAPH|LAMED|MEM|NUN|SAMECH|AIN|PE|TZADDI|KOPH|RESH|SCHIN|TAU)\. /;
/** Removes what is typography, not text: italic brackets, apostrophe and dash forms, æ, and the hyphen in names. */
function fold(s: string, k: Key) {
  s = s.replace(/[’‘]/g, "'").replace(/[[\]¶]/g, '').replace(/\s+/g, ' ').trim();
  if (k.startsWith('PSA 119:')) s = s.replace(ACROSTIC, '');
  return s.replace(/æ/g, 'ae').replace(/Æ|AE/g, 'Ae').replace(/[–—]/g, '-').replace(/(?<=\w)-(?=\w)/g, '');
}
const typographic = { pce: 0, pg: 0, cw: 0 };
const plainNorm = (s: string) => s.replace(/[’‘]/g, "'").replace(/[[\]¶]/g, '').replace(/\s+/g, ' ').trim();

/** Word-level differences between two verses, as [this, that] phrase pairs. */
function diff(a: string, b: string): [string, string][] {
  const x = a.split(' '), y = b.split(' ');
  const n = x.length, m = y.length;
  const L = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = x[i] === y[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const out: [string, string][] = [];
  let i = 0, j = 0, da: string[] = [], db: string[] = [];
  const flush = () => { if (da.length || db.length) out.push([da.join(' '), db.join(' ')]); da = []; db = []; };
  while (i < n || j < m) {
    if (i < n && j < m && x[i] === y[j]) { flush(); i++; j++; }
    else if (j >= m || (i < n && L[i + 1][j] >= L[i][j + 1])) da.push(x[i++]);
    else db.push(y[j++]);
  }
  flush();
  return out;
}

// ---------------------------------------------------------------- the explanations

interface Variants {
  spellings: [string, string][];
  readings: { ref: Key; app: string; pce: string; kind: string; note: string }[];
  italics: { ref: Key; note: string }[];
  red: { ref: Key; note: string }[];
  notes: { ref: Key; note: string }[];
  titles: { ref: string; note: string }[];
}
const variants = JSON.parse(readFileSync(join(here, 'kjv-variants.json'), 'utf8')) as Variants;
const spelling = new Map(variants.spellings.map(([a, b]) => [a, b]));
/** Where the app still differs from the PCE, the 1769 Oxford edition must read as the app does (checked on a scan). */
const oxford1769 = JSON.parse(readFileSync(join(here, 'kjv-1769.json'), 'utf8')) as { scan: string; places: { ref: Key; app: string; pce: string; page?: number }[] };
const used1769 = new Set<number>();
/** True when two phrases differ only by the listed spellings; capitals and punctuation must still match. */
const isSpelling = (a: string, b: string) => {
  const x = a.split(' '), y = b.split(' ');
  return a !== '' && x.length === y.length && x.every((w, i) => {
    if (w === y[i]) return true;
    const m = w.match(/^([A-Za-z]+)(.*)$/), n = y[i].match(/^([A-Za-z]+)(.*)$/);
    if (!m || !n || m[2] !== n[2] || (m[1][0] === m[1][0].toUpperCase()) !== (n[1][0] === n[1][0].toUpperCase())) return false;
    return spelling.get(m[1].toLowerCase()) === n[1].toLowerCase();
  });
};

// ---------------------------------------------------------------- 1. the words

type Site = { ref: Key; app: string; pce: string; pg: 'app' | 'pce' | 'neither'; cw: 'app' | 'pce' | 'neither'; kind: string; note: string; ox: string };
const sites: Site[] = [];
const unexplained: string[] = [];
const usedReadings = new Set<number>();
const onlyPg: [Key, string, string][] = [];
const onlyCw: [Key, string, string][] = [];
let identical = 0, sameAfterFold = 0;
for (const k of keys) {
  const a0 = plainNorm(appText(k)), p0 = plainNorm(pce.get(k)!);
  const a = fold(appText(k), k), p = fold(pce.get(k)!, k), g = fold(pg.get(k)!, k), c = fold(cw.get(k)!, k);
  if (a0 === p0) identical++;
  else if (a === p) sameAfterFold++;
  if (plainNorm(pg.get(k)!) !== g) typographic.pg++;
  if (a !== p) {
    for (const [x, y] of diff(a, p)) {
      const ri = variants.readings.findIndex((r) => r.ref === k && r.app === x && r.pce === y);
      const site: Site = { ref: k, app: x, pce: y, pg: g === a ? 'app' : g === p ? 'pce' : 'neither', cw: c === a ? 'app' : c === p ? 'pce' : 'neither', kind: '', note: '', ox: '' };
      const oi = oxford1769.places.findIndex((o, i) => !used1769.has(i) && o.ref === k && o.app === x && o.pce === y);
      if (oi >= 0) { used1769.add(oi); site.ox = oxford1769.places[oi].page ? `app (scan p. ${oxford1769.places[oi].page})` : 'app'; }
      else unexplained.push(`${k}: app "${x}" / PCE "${y}" is not listed in kjv-1769.json: check what the 1769 Oxford edition reads and correct the app or list it`);
      if (ri >= 0) { usedReadings.add(ri); site.kind = variants.readings[ri].kind; site.note = variants.readings[ri].note; }
      else if (isSpelling(x, y)) site.kind = 'spelling';
      else unexplained.push(`${k}: app "${x}" / PCE "${y}" (Gutenberg agrees with ${site.pg}, CrossWire with ${site.cw})`);
      sites.push(site);
    }
  }
  // Where a comparison copy differs from both the app and the PCE, the comparison copy is the one that is off.
  if (g !== a && g !== p) for (const [x, y] of diff(a, g)) onlyPg.push([k, x, y]);
  if (c !== a && c !== p) for (const [x, y] of diff(a, c)) onlyCw.push([k, x, y]);
}
const stale1769 = oxford1769.places.filter((_, i) => !used1769.has(i)).map((o) => `kjv-1769.json: ${o.ref} "${o.app}" / "${o.pce}" no longer differs`);
const staleReadings = variants.readings.filter((_, i) => !usedReadings.has(i)).map((r) => `${r.ref} "${r.app}" / "${r.pce}"`);

// Psalm titles and the subscriptions of the epistles.
const titleDiffs: string[] = [];
{
  const zip = unzipSync(readFileSync(join(cache, vsrc('pce').file)));
  const lines = new TextDecoder('windows-1252').decode(Object.values(zip)[0]).split(/\r?\n/).filter((l) => l.trim());
  lines.forEach((l, i) => {
    const [bid, cv] = keys[i].split(' ');
    const [c] = cv.split(':').map(Number);
    const ch = pack.text[bid][c - 1];
    const t = l.match(/^\S+ \d+:1 <<(.*?)>>/);
    if (t) {
      const mine = fold((ch.d ?? []).map((x) => (typeof x === 'string' ? x : x[0])).join(''), keys[i]);
      if (mine !== fold(t[1], keys[i])) titleDiffs.push(`${bid} ${c} title: app "${mine}" / PCE "${fold(t[1], keys[i])}"`);
    }
    const s = l.match(/<<([^<>]*)>>$/);
    if (s && !/^THE END/.test(s[1]) && !t?.[0].endsWith(s[0])) {
      const mine = fold((ch.post ?? []).map((x) => (typeof x === 'string' ? x : x[0])).join(''), keys[i]);
      if (mine !== fold(s[1], keys[i])) titleDiffs.push(`${bid} ${c} subscription: app "${mine}" / PCE "${fold(s[1], keys[i])}"`);
    }
  });
}

// ---------------------------------------------------------------- 2. italics and red letters

const WORD = /[A-Za-zæÆ']+/g;
const words = (s: string) => (s.replace(/[’‘]/g, "'").replace(/(?<=\w)[-–](?=\w)/g, '').match(WORD) ?? []).map((w) => w.toLowerCase());
function flagged(toks: Token[], bit: number) {
  // Join the text with markers so a word split over two tokens is still one word.
  let s = '', on = false;
  for (const t of toks) {
    const f = typeof t === 'string' ? false : (t[2] & bit) !== 0;
    if (f !== on) { s += f ? '\u0001' : '\u0002'; on = f; }
    s += typeof t === 'string' ? t : t[0];
  }
  return [...(s + '\u0002').matchAll(/\u0001([^\u0002]*)\u0002/g)].flatMap((m) => words(m[1]));
}
// CrossWire spells some names without the ae (Cesar, Judea); that is the comparison copy's spelling, not a red-letter difference.
const nameForm = (w: string) => w.replace(/æ|ae/g, 'e');
const same = (x: string[], y: string[]) => x.length === y.length && x.every((w, i) => w === y[i] || spelling.get(w) === y[i] || nameForm(w) === nameForm(y[i]));
const italicVariant = new Set(variants.italics.map((i) => i.ref));
const redVariant = new Set(variants.red.map((i) => i.ref));
const italicDiffs: { ref: Key; app: string[]; pce: string[]; cw: string[]; explained: boolean }[] = [];
const redDiffs: { ref: Key; app: string[]; cw: string[]; explained: boolean }[] = [];
let italicWords = 0, redWords = 0;
for (const k of keys) {
  const ai = flagged(app.get(k)!, 1);
  italicWords += ai.length;
  const pi = [...pce.get(k)!.matchAll(/\[([^\]]*)\]/g)].flatMap((m) => words(m[1]));
  const ci = [...cwClean(cwRaw.get(k)!).matchAll(/<transChange type="added">(.*?)<\/transChange>/gs)].flatMap((m) => words(m[1].replace(/<[^>]+>/g, '')));
  if (!same(ai, pi)) italicDiffs.push({ ref: k, app: ai, pce: pi, cw: ci, explained: italicVariant.has(k) });
  const ar = flagged(app.get(k)!, 2);
  redWords += ar.length;
  // CrossWire marks the words of Christ with <q who="Jesus"> ... </q> inside each verse.
  let depth = 0, cr: string[] = [];
  const stack: boolean[] = [];
  for (const m of cwClean(cwRaw.get(k)!).matchAll(/(<q\b[^>]*?\/?>|<\/q>)|<[^>]+>|([^<]+)/g)) {
    if (m[1]) {
      if (m[1].startsWith('</')) { if (stack.pop()) depth--; }
      else if (!m[1].endsWith('/>')) { const j = m[1].includes('who="Jesus"'); stack.push(j); if (j) depth++; }
    } else if (m[2] && depth > 0) cr = cr.concat(words(m[2]));
  }
  if (!same(ar, cr)) redDiffs.push({ ref: k, app: ar, cw: cr, explained: redVariant.has(k) });
}

// ---------------------------------------------------------------- 3. the translators' margin notes

let appNotes = 0, notesSame = 0;
const noteDiffs: string[] = [];
const noteText = (s: string) =>
  s.replace(/<divineName>(.*?)<\/divineName>/gs, (_, x: string) => x.toUpperCase()).replace(/<[^>]+>/g, '').replace(/[–—]/g, '-').replace(/\s+/g, ' ').trim();
for (const k of keys) {
  const [bid, cv] = k.split(' ');
  const [c, v] = cv.split(':').map(Number);
  const ch = pack.text[bid][c - 1];
  const mine = [...(ch.v[v - 1].f ?? []), ...(v === 1 ? ch.df ?? [] : [])].map(([, n]) => noteText(n)).sort();
  const theirs = [...cwRaw.get(k)!.matchAll(/<note type="study">(.*?)<\/note>/gs)].map((m) => noteText(m[1])).sort();
  appNotes += mine.length;
  if (mine.join('\n') === theirs.join('\n')) notesSame += mine.length;
  else if (variants.notes.some((n) => n.ref === k)) notesSame += mine.length;
  else noteDiffs.push(`${k}: app [${mine.join(' | ')}] / CrossWire [${theirs.join(' | ')}]`);
}

// ---------------------------------------------------------------- report

const byKind = new Map<string, Site[]>();
for (const s of sites) byKind.set(s.kind || 'UNEXPLAINED', [...(byKind.get(s.kind || 'UNEXPLAINED') ?? []), s]);
const lines: string[] = [];
const L = (s = '') => lines.push(s);
L('# KJV text check (generated)');
L();
L('Generated by `pnpm data:verify` (packages/bible-data/verify-kjv.ts). Do not edit by hand. The summary for readers is in docs/kjv-accuracy.md.');
L();
L('## Copies compared');
L();
L('| Copy | Source |');
L('| --- | --- |');
L(`| App | ${pack.source}, after the fixes in kjv-corrections.json |`);
for (const id of ['pce', 'gutenberg', 'crosswire-kjv']) L(`| ${id} | ${vsrc(id).credit} |`);
L(`| 1769 Oxford | Benjamin Blayney's 1769 Oxford folio, read on the scan at ${oxford1769.scan} for every place where the app differs from the PCE (kjv-1769.json) |`);
L();
L('## Words');
L();
L(`- Verses compared: ${keys.length}`);
L(`- Identical to the PCE letter for letter: ${identical}`);
L(`- Identical once typography is set aside (hyphens in names such as Beth-el, the æ in Cæsar, apostrophe forms): ${sameAfterFold}`);
L(`- Verses with a word, spelling, capital or punctuation difference from the PCE: ${new Set(sites.map((s) => s.ref)).size}, at ${sites.length} places`);
L(`- Places not explained: ${unexplained.length}`);
L();
const kinds: [string, string][] = [
  ['oxford-cambridge', 'Oxford and Cambridge editions print this differently'],
  ['punctuation', 'Punctuation or capitals where the editions differ'],
  ['spelling', 'Spelling where the editions differ (enquire/inquire, counsellor/counseller, razor/rasor, ankle/ancle, expenses/expences)'],
  ['UNEXPLAINED', 'NOT EXPLAINED'],
];
for (const [kind, label] of kinds) {
  const list = byKind.get(kind);
  if (!list?.length) continue;
  L(`### ${label} (${list.length})`);
  L();
  L('| Verse | App | PCE | 1769 Oxford agrees with | Gutenberg agrees with | CrossWire agrees with | Note |');
  L('| --- | --- | --- | --- | --- | --- | --- |');
  for (const s of list) L(`| ${s.ref} | ${s.app || '(nothing)'} | ${s.pce || '(nothing)'} | ${s.ox || 'NOT CHECKED'} | ${s.pg} | ${s.cw} | ${s.note} |`);
  L();
}
L(`### Psalm titles and subscriptions (${titleDiffs.length} differences beyond typography)`);
L();
for (const t of titleDiffs) L(`- ${t}`);
L();
L(`### Where a comparison copy differs from both the app and the PCE`);
L();
L(`These are differences in the comparison copy, not in the app: Project Gutenberg #10 at ${onlyPg.length} places, CrossWire at ${onlyCw.length}.`);
L();
L('| Copy | Verse | App and PCE | Comparison copy |');
L('| --- | --- | --- | --- |');
for (const [k, x, y] of onlyPg) L(`| Gutenberg | ${k} | ${x || '(nothing)'} | ${y || '(nothing)'} |`);
for (const [k, x, y] of onlyCw) L(`| CrossWire | ${k} | ${x || '(nothing)'} | ${y || '(nothing)'} |`);
L();
L('## Italic (supplied) words');
L();
L(`- Italic words in the app: ${italicWords}`);
L(`- Verses whose italic words differ from the PCE: ${italicDiffs.length}, of which explained in kjv-variants.json: ${italicDiffs.filter((d) => d.explained).length}`);
L();
L('| Verse | App | PCE | CrossWire | Explained |');
L('| --- | --- | --- | --- | --- |');
for (const d of italicDiffs) L(`| ${d.ref} | ${d.app.join(' ')} | ${d.pce.join(' ')} | ${d.cw.join(' ')} | ${d.explained ? variants.italics.find((i) => i.ref === d.ref)!.note : 'NO'} |`);
L();
L('## Words of Christ (red letters)');
L();
L(`- Red words in the app: ${redWords}`);
L(`- Verses where the red words differ from CrossWire: ${redDiffs.length}, of which explained: ${redDiffs.filter((d) => d.explained).length}`);
L();
L('| Verse | App red words | CrossWire red words | Explained |');
L('| --- | --- | --- | --- |');
for (const d of redDiffs) L(`| ${d.ref} | ${d.app.join(' ')} | ${d.cw.join(' ')} | ${d.explained ? variants.red.find((i) => i.ref === d.ref)!.note : 'NO'} |`);
L();
L("## Translators' margin notes");
L();
L(`- Notes in the app: ${appNotes}; on the same verse with the same words as CrossWire: ${notesSame}`);
for (const d of noteDiffs) L(`- ${d}`);
L();
mkdirSync(join(root, 'docs/reports'), { recursive: true });
writeFileSync(join(root, 'docs/reports/kjv-check.md'), lines.join('\n'));

console.log(`KJV check: ${keys.length} verses; ${identical} identical to the PCE, ${sameAfterFold} more identical apart from typography.`);
console.log(`  ${sites.length} places differ from the PCE in ${new Set(sites.map((s) => s.ref)).size} verses: ${kinds.map(([k]) => `${k} ${byKind.get(k)?.length ?? 0}`).join(', ')}`);
console.log(`  italics: ${italicWords} words, ${italicDiffs.length} verses differ from the PCE (${italicDiffs.filter((d) => !d.explained).length} unexplained)`);
console.log(`  red letters: ${redWords} words, ${redDiffs.length} verses differ from CrossWire (${redDiffs.filter((d) => !d.explained).length} unexplained)`);
console.log(`  margin notes: ${notesSame} of ${appNotes} match CrossWire on the same verse`);
console.log(`  comparison copies off on their own: Gutenberg ${onlyPg.length}, CrossWire ${onlyCw.length}`);
console.log('  report: docs/reports/kjv-check.md');
const problems = [
  ...unexplained,
  ...staleReadings.map((s) => `kjv-variants.json lists ${s}, which no longer differs`),
  ...stale1769,
  ...italicDiffs.filter((d) => !d.explained).map((d) => `${d.ref}: italics app [${d.app.join(' ')}] / PCE [${d.pce.join(' ')}]`),
  ...redDiffs.filter((d) => !d.explained).map((d) => `${d.ref}: red letters app [${d.app.join(' ')}] / CrossWire [${d.cw.join(' ')}]`),
  ...titleDiffs.filter((t) => !variants.titles.some((v) => t.startsWith(`${v.ref}:`))),
  ...noteDiffs,
];
if (problems.length) {
  console.error(`\nCHECK FAILED: ${problems.length} differences are not explained.`);
  for (const p of problems.slice(0, 200)) console.error(`  ${p}`);
  process.exit(1);
}
console.log('All differences are explained.');
