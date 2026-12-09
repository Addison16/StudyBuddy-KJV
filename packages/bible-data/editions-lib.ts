// Readers for the two extra Bibles, and the word alignment both the build and the checks use.
import { BOOKS } from '../shared/src/books';
import { APOCRYPHA, apocryphaMissing, editionById, type ApocryphaBook } from '../shared/src/editions';
import { VERSE_COUNTS } from '../shared/src/versecounts';
import { FLAG_ADD, FLAG_ND, type BiblePack, type Chapter, type Token, type Verse } from '../shared/src/types';

export const tokText = (t: Token) => (typeof t === 'string' ? t : t[0]);
export const plainOf = (toks: Token[]) => toks.map(tokText).join('');

const DIVINE = /\b(LORD’S|LORD’s|LORDS|LORD|GOD|JEHOVAH|IEHOVAH|IEHOUAH|JAH|IAH)\b/;

/** Splits text into tokens. [bracketed] words become supplied words; LORD, GOD and the like become divine names. */
export function toTokens(s: string, brackets: boolean): Token[] {
  const runs: [string, number][] = [];
  let depth = 0;
  let cur = '';
  const flush = () => {
    if (cur) runs.push([cur, depth > 0 ? FLAG_ADD : 0]);
    cur = '';
  };
  for (const ch of s) {
    // A bracket inside an italic run is printed as a bracket: 1 John 2:23 reads "[but] he that…" in italics.
    if (brackets && ch === '[') { if (depth >= 1) cur += ch; else flush(); depth++; continue; }
    if (brackets && ch === ']') { if (depth >= 2) cur += ch; else flush(); depth = Math.max(0, depth - 1); continue; }
    cur += ch;
  }
  flush();
  const out: Token[] = [];
  const push = (text: string, flags: number) => {
    if (!text) return;
    const last = out[out.length - 1];
    if (flags === 0) {
      if (typeof last === 'string') out[out.length - 1] = last + text;
      else out.push(text);
    } else if (Array.isArray(last) && last[2] === flags && !(flags & FLAG_ND)) last[0] += text;
    else out.push([text, '', flags]);
  };
  for (const [text, flags] of runs) {
    for (const part of text.split(new RegExp(DIVINE.source, 'g'))) {
      if (!part) continue;
      push(part, DIVINE.test(part) && new RegExp(`^${DIVINE.source}$`).test(part) ? flags | FLAG_ND : flags);
    }
  }
  return out;
}

/** Collapses runs of spaces, also across tokens, and trims the ends. */
export function tidy(toks: Token[]): Token[] {
  let prevSpace = true;
  const out: Token[] = [];
  for (const t of toks) {
    let s = tokText(t).replace(/\s+/g, ' ');
    if (prevSpace) s = s.replace(/^ /, '');
    if (!s) continue;
    prevSpace = s.endsWith(' ');
    out.push(typeof t === 'string' ? s : [s, t[1], t[2]]);
  }
  while (out.length) {
    const i = out.length - 1;
    const s = tokText(out[i]).replace(/ $/, '');
    if (s) {
      out[i] = typeof out[i] === 'string' ? s : [s, (out[i] as [string, string, number])[1], (out[i] as [string, string, number])[2]];
      break;
    }
    out.pop();
  }
  return out;
}

// ---------------------------------------------------------------- Cambridge (studylamp.com KJV.csv)

export interface CambridgeRow { book: number; ch: number; v: number; text: string }

/** The CSV rows exactly as written in the file (quotes undone, nothing else changed). */
export function cambridgeRows(csv: string): CambridgeRow[] {
  const lines = csv.replace(/^﻿/, '').split(/\r?\n/).filter((l) => l.trim());
  if (!/^"Verse Index","Book Title \(Long\)","Book Title \(Short\)","Book Number",Chapter,Verse,Text$/.test(lines[0])) throw new Error('the Cambridge CSV header has changed');
  const re = /^(\d+),(?:"(?:[^"]|"")*"|[^,]*),(?:"(?:[^"]|"")*"|[^,]*),(\d+),(\d+),(\d+),"((?:[^"]|"")*)"$/;
  return lines.slice(1).map((l, i) => {
    const m = l.match(re);
    if (!m || Number(m[1]) !== i + 1) throw new Error(`Cambridge CSV line ${i + 2} cannot be read`);
    return { book: Number(m[2]), ch: Number(m[3]), v: Number(m[4]), text: m[5].replace(/""/g, '"') };
  });
}

/** Splits one Cambridge verse into its parts: <<psalm title>>, Psalm 119 letter, the verse, <<subscription>>. */
export function cambridgeParts(bookId: string, ch: number, v: number, raw: string) {
  let s = raw;
  let title: string | undefined;
  let post: string | undefined;
  let letter: string | undefined;
  if (bookId === 'PSA' && v === 1) {
    const m = s.match(/^<<(.*?)>>\s*/);
    if (m) { title = m[1]; s = s.slice(m[0].length); }
  }
  const p = s.match(/\s*<<(.*?)>>\s*$/);
  if (p) { post = p[1]; s = s.slice(0, p.index); }
  if (bookId === 'PSA' && ch === 119 && v % 8 === 1) {
    const m = s.match(/^([A-Z]+)\.\s+/);
    if (m) { letter = `${m[1]}.`; s = s.slice(m[0].length); }
  }
  return { title, post, letter, text: s };
}

/** The Cambridge text uses straight apostrophes; the app prints curly ones, as the default text does. */
const curl = (s: string) => s.replace(/'/g, '’');

export function parseCambridge(csv: string, base: BiblePack) {
  const rows = cambridgeRows(csv);
  const text: Record<string, Chapter[]> = {};
  const stats = { verses: 0, italic: 0, titles: 0, subscriptions: 0, letters: 0 };
  let i = 0;
  BOOKS.forEach((b, bi) => {
    const chapters: Chapter[] = [];
    VERSE_COUNTS[bi].forEach((n, ci) => {
      const c: Chapter = { v: [] };
      for (let v = 1; v <= n; v++, i++) {
        const r = rows[i];
        if (!r || r.book !== bi + 1 || r.ch !== ci + 1 || r.v !== v) throw new Error(`Cambridge row ${i + 1} should be ${b.name} ${ci + 1}:${v}`);
        const parts = cambridgeParts(b.id, ci + 1, v, r.text);
        const verse: Verse = { t: tidy(toTokens(curl(parts.text), true)) };
        stats.italic += verse.t.filter((t) => typeof t !== 'string' && t[2] & FLAG_ADD).length;
        // The CSV has no paragraph marks. The ¶ marks are the same in every edition of the King James
        // text, so they are taken from the default text, verse for verse.
        if (base.text[b.id][ci].v[v - 1].p) verse.p = 1;
        if (parts.letter) {
          const glyph = base.text[b.id][ci].v[v - 1].h?.split(' ')[0];
          verse.h = glyph ? `${glyph} ${parts.letter}` : parts.letter;
          stats.letters++;
        }
        if (parts.title !== undefined) { c.d = tidy(toTokens(curl(parts.title), true)); stats.titles++; }
        if (parts.post !== undefined) { c.post = tidy(toTokens(curl(parts.post), true)); stats.subscriptions++; }
        c.v.push(verse);
        stats.verses++;
      }
      chapters.push(c);
    });
    text[b.id] = chapters;
  });
  if (i !== rows.length) throw new Error(`the Cambridge CSV has ${rows.length - i} rows after Revelation 22:21`);
  return { text, stats };
}

// ---------------------------------------------------------------- AV 1611 (TEI transcription, lb42/KJV_1611)

/** chapter file name → XML */
export type Src1611 = Record<string, string>;

/** The 1611 file's own book codes for the Apocrypha, in its order, and the codes the app uses. */
const AV_APOCRYPHA: Record<string, string> = {
  '1ES': '1ES', '2ES': '2ES', TOB: 'TOB', IUD: 'JDT', ES2: 'ESG', WIS: 'WIS', ECS: 'SIR', BAR: 'BAR',
  S3C: 'S3Y', SUS: 'SUS', BEL: 'BEL', PRA: 'MAN', '1MA': '1MA', '2MA': '2MA',
};

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const decode = (s: string) => s.replace(/&(#x?[0-9a-f]+|\w+);/gi, (m, e: string) =>
  e[0] === '#' ? String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : ENTITIES[e] ?? m);
const clean = (s: string) => decode(s.replace(/<note>.*?<\/note>/gs, '').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();

const ROMAN: Record<string, number> = { I: 1, V: 5, X: 10, L: 50, C: 100 };
export function roman(s: string): number {
  let n = 0;
  for (let i = 0; i < s.length; i++) {
    const a = ROMAN[s[i]], b = ROMAN[s[i + 1]] ?? 0;
    if (a === undefined) return NaN;
    n += a < b ? -a : a;
  }
  return n;
}

export interface Raw1611Chapter { file: string; number: number; heads: string[]; verses: { n: number; text: string }[] }

/** The books of the 1611 file in its own order, each chapter exactly as transcribed (notes left out). */
export function raw1611(master: string, files: Src1611) {
  const books: { code: string; id: string; apocrypha: boolean; chapters: Raw1611Chapter[] }[] = [];
  let canon = 0;
  for (const m of master.matchAll(/<div type="book"(?: n="(\d+)")? xml:id="KJV_(\w+)">|xi:include href="chaps\/([^"]+)"/g)) {
    if (m[2]) {
      const apocrypha = m[1] === undefined;
      let id: string;
      if (apocrypha) {
        id = AV_APOCRYPHA[m[2]];
        if (!id) throw new Error(`unknown Apocrypha book KJV_${m[2]}`);
      } else {
        // The file's n="" numbers skip from 59 to 64, so each book is checked by its heading instead.
        const head = master.slice(m.index!).match(/<head>([^<]*)<\/head>/)?.[1].replace(/-/g, ' ').trim();
        if (head !== BOOKS[canon]?.name) throw new Error(`book KJV_${m[2]} is headed "${head}", expected ${BOOKS[canon]?.name}`);
        id = BOOKS[canon++].id;
      }
      books.push({ code: m[2], id, apocrypha, chapters: [] });
    } else {
      const xml = files[m[3]];
      if (xml === undefined) throw new Error(`the 1611 file names chaps/${m[3]}, which is not in the archive`);
      const heads = [...xml.matchAll(/<head>(.*?)<\/head>/gs)].map((h) => clean(h[1]));
      const cm = heads[0]?.match(/^CHAP\. ?([IVXLC]+)\.?$/);
      const verses = [...xml.matchAll(/<ab n="(\d+)">(.*?)<\/ab>/gs)].map((a) => ({ n: Number(a[1]), text: clean(a[2]) }));
      books[books.length - 1].chapters.push({ file: m[3], number: cm ? roman(cm[1]) : 0, heads: cm ? heads.slice(1) : heads, verses });
    }
  }
  if (canon !== 66) throw new Error(`the 1611 file has ${canon} books of the Bible, not 66`);
  return books;
}

export function parse1611(master: string, files: Src1611, base: BiblePack, corrections: { ref: string; from: string; to: string }[] = []) {
  const books = raw1611(master, files);
  const text: Record<string, Chapter[]> = {};
  const stats = { books: 0, apocrypha: 0, verses: 0, titles: 0, summaries: 0, subscriptions: 0, ndRestored: 0, pilcrows: 0, corrected: 0 };
  for (const book of books) {
    const meta = book.apocrypha ? APOCRYPHA.find((a) => a.id === book.id)! : BOOKS.find((b) => b.id === book.id)!;
    if (book.apocrypha && apocryphaMissing(meta as ApocryphaBook, editionById('av1611'))) continue;
    const chapters: Chapter[] = [];
    book.chapters.forEach((rc, ci) => {
      // The Epistle of Jeremy is Baruch 6 but its page is headed as a first chapter; the Prayer of
      // Manasses has one chapter and no chapter heading.
      const headOk = rc.number === ci + 1 || (book.id === 'BAR' && ci === 5 && rc.number === 1) || (book.chapters.length === 1 && rc.number === 0);
      if (!headOk) throw new Error(`${meta.name}: chapter file ${rc.file} is headed chapter ${rc.number}, expected ${ci + 1}`);
      const c: Chapter = { v: [] };
      if (rc.heads.length) { c.s = rc.heads.join(' '); stats.summaries++; }
      rc.verses.forEach((rv, vi) => {
        if (rv.n !== vi + 1) throw new Error(`${meta.name} ${ci + 1}: verse ${rv.n} where ${vi + 1} was expected`);
        let s = rv.text;
        const verse: Verse = { t: [] };
        if (s.includes('¶')) { verse.p = 1; stats.pilcrows++; s = s.replace(/¶\s?/g, ''); }
        if (book.id === 'PSA' && ci + 1 === 119) {
          const m = s.match(/^\[([A-Z]+\.)\]\s*/);
          if (m) {
            const glyph = base.text.PSA[118].v[vi].h?.split(' ')[0];
            verse.h = glyph ? `${glyph} ${m[1]}` : m[1];
            s = s.slice(m[0].length);
          }
        } else if (book.id === 'PSA' && vi === 0) {
          const m = s.match(/^\[([^\]]+)\]\s*/);
          if (m) { c.d = [m[1]]; s = s.slice(m[0].length); stats.titles++; }
        }
        verse.t = s ? [s] : [];
        c.v.push(verse);
        stats.verses++;
      });
      chapters.push(c);
    });
    // Paul's letters end with a line saying where each was written. The transcription runs it on
    // after the last verse ("Amen.Written to the Romanes…"); it is printed apart, so it is moved apart.
    const last = chapters[chapters.length - 1];
    const basePost = !book.apocrypha ? base.text[book.id][chapters.length - 1]?.post : undefined;
    if (basePost && last) {
      const lv = last.v[last.v.length - 1];
      const s = plainOf(lv.t);
      const first = plainOf(basePost).split(' ')[0].toLowerCase().replace(/[^a-z]/g, '');
      const bracketed = s.match(/\s*\[([^\]]+)\]$/);
      const at = [...s.matchAll(/[.!?]\s*([A-Z][a-z]+)/g)].filter((m) => skeleton(m[1]) === skeleton(first)).pop();
      if (bracketed) {
        // Some are transcribed in [brackets] after the last verse.
        last.post = [bracketed[1].trim()];
        lv.t = [s.slice(0, bracketed.index).trim()];
        stats.subscriptions++;
      } else if (at) {
        const cut = at.index! + 1;
        last.post = [s.slice(cut).trim()];
        lv.t = [s.slice(0, cut).trim()];
        stats.subscriptions++;
      }
    }
    text[book.id] = chapters;
    stats.books++;
    if (book.apocrypha) stats.apocrypha++;
  }
  // Transcription errors, each checked against the OCR of a 1611 scan (edition-variants.json). A fix
  // whose words are not found exactly once fails the build, so a changed source cannot be patched blindly.
  for (const fix of corrections) {
    const m = fix.ref.match(/^(\w{3}) (\d+):(\d+)$/);
    const v = m && text[m[1]]?.[Number(m[2]) - 1]?.v[Number(m[3]) - 1];
    if (!v) throw new Error(`1611 correction ${fix.ref}: no such verse`);
    const s = plainOf(v.t);
    const re = new RegExp(`(?<![\\p{L}])${fix.from.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}])`, 'gu');
    const hits = [...s.matchAll(re)];
    if (hits.length !== 1) throw new Error(`1611 correction ${fix.ref}: "${fix.from}" found ${hits.length} times`);
    v.t = [s.slice(0, hits[0].index) + fix.to + s.slice(hits[0].index! + fix.from.length)];
    stats.corrected++;
  }
  // The divine name. The 1611 printed it in capitals, LORD and GOD, as every later edition does; the
  // transcription lowered them to "Lord" and "God", so they cannot be told from Adonai and Elohim. Each
  // word the 1769 text prints as a divine name is matched to its word in the 1611 verse, and only when
  // that word is a spelling of the same name is it put back in capitals and marked.
  for (const b of BOOKS) {
    text[b.id].forEach((c, ci) => c.v.forEach((v, vi) => {
      const bv = base.text[b.id][ci]?.v[vi];
      if (!bv || !bv.t.some((t) => typeof t !== 'string' && t[2] & FLAG_ND)) return;
      const n = restoreDivineNames(v, bv);
      stats.ndRestored += n;
    }));
  }
  return { text, stats };
}

/** Marks the 1611 words aligned with the 1769 divine names. Returns how many were marked. */
function restoreDivineNames(v: Verse, bv: Verse): number {
  const s = plainOf(v.t);
  const words = wordsOf(s);
  // The 1769 words, with whether each is (part of) a divine name.
  const bwords: { w: string; nd: boolean }[] = [];
  for (const t of bv.t) {
    const nd = typeof t !== 'string' && (t[2] & FLAG_ND) !== 0;
    for (const m of tokText(t).matchAll(/[A-Za-zÀ-ÿſæœÆŒ’'-]+/g)) bwords.push({ w: m[0], nd });
  }
  const pairs = align(words.map((w) => w.w), bwords.map((w) => w.w));
  const marks: { start: number; end: number }[] = [];
  for (const [i, j] of pairs) {
    if (!bwords[j].nd) continue;
    const w = words[i];
    if (!/^(Lord|Lords|God|Gods|Iehouah|Iehovah|Iah|LORD|LORDS|GOD|IEHOVAH|IEHOUAH|IAH)$/.test(w.w)) continue;
    marks.push({ start: w.start, end: w.end });
  }
  if (!marks.length) return 0;
  const toks: Token[] = [];
  let at = 0;
  for (const m of marks) {
    if (m.start > at) toks.push(s.slice(at, m.start));
    toks.push([s.slice(m.start, m.end).toUpperCase(), '', FLAG_ND]);
    at = m.end;
  }
  if (at < s.length) toks.push(s.slice(at));
  v.t = toks;
  return marks.length;
}

// ---------------------------------------------------------------- spelling-blind word alignment

const WORD = /[A-Za-zÀ-ɏſæœÆŒþÞ’'&-]+/g;
/** The words of a verse, with where each sits. "&" and the 1611's run-together "shalbe" count as their words. */
export function wordsOf(s: string) {
  const out: { w: string; start: number; end: number }[] = [];
  for (const m of s.matchAll(WORD)) {
    const split = CONTRACTED[m[0].toLowerCase()];
    if (split) for (const w of split.split(' ')) out.push({ w, start: m.index!, end: m.index! + m[0].length });
    else out.push({ w: m[0], start: m.index!, end: m.index! + m[0].length });
  }
  return out;
}
/** Words the 1611 printers ran together or shortened. */
const CONTRACTED: Record<string, string> = {
  '&': 'and', shalbe: 'shall be', wilbe: 'will be', 'þe': 'the', 'þt': 'that', wt: 'with', 'þu': 'thou',
};

/**
 * A word reduced to what survives the spelling changes between 1611 and 1769: u/v and i/j are one
 * letter, y is i, a final e and doubled letters are dropped, æ is ae, and "-" and "’" are ignored.
 * "Heauen" and "heaven", "vnto" and "unto", "sonne" and "son", "Iesus" and "Jesus" come out the same.
 */
const skelCache = new Map<string, string>();
export function skeleton(w: string): string {
  let k = skelCache.get(w);
  if (k === undefined) skelCache.set(w, (k = skeleton1(w)));
  return k;
}
function skeleton1(w: string): string {
  return w
    .toLowerCase()
    // A vowel with a stroke over it stands for the vowel and a following m or n ("frō" is "from"), so
    // m and n after a vowel are dropped on both sides.
    .normalize('NFD').replace(/([aeiouy])\u0304/g, '$1~').normalize('NFC')
    .replace(/[āēīōūȳ]/g, (c) => ({ ā: 'a~', ē: 'e~', ī: 'i~', ō: 'o~', ū: 'u~', ȳ: 'y~' })[c]!)
    .replace(/þ/g, 'th').replace(/&/g, 'and')
    .replace(/(?<=[aeiouy])([mn])\1?|~/g, '')
    .replace(/ſ/g, 's').replace(/æ/g, 'ae').replace(/œ/g, 'oe')
    .replace(/[’'-]/g, '')
    .replace(/v/g, 'u').replace(/j/g, 'i').replace(/y/g, 'i')
    .replace(/(.)\1+/g, '$1')
    .replace(/e$/, '')
    .replace(/ie(?=s?$)/, 'i');
}

/** How alike two words are after spelling is set aside: 0 is the same, 1 is nothing alike. */
export function wordDistance(a: string, b: string): number {
  const x = skeleton(a), y = skeleton(b);
  if (x === y) return 0;
  const d = lev(x, y);
  return d / Math.max(x.length, y.length, 1);
}

function lev(a: string, b: string): number {
  const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let diag = prev[0];
    prev[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = prev[j];
      prev[j] = Math.min(prev[j] + 1, prev[j - 1] + 1, diag + (a[i - 1] === b[j - 1] ? 0 : 1));
      diag = tmp;
    }
  }
  return prev[b.length];
}

/** Words count as the same word when their spellings are close enough. */
const sameCache = new Map<string, boolean>();
export const sameWord = (a: string, b: string) => {
  const key = `${a}\u0000${b}`;
  let r = sameCache.get(key);
  if (r === undefined) sameCache.set(key, (r = sameWord1(a, b)));
  return r;
};
const sameWord1 = (a: string, b: string) => {
  const d = wordDistance(a, b);
  if (d === 0 || (d <= 0.34 && Math.min(skeleton(a).length, skeleton(b).length) >= 3)) return true;
  // "yeeres" and "years": the same consonants in the same order, and a similar length.
  const ca = skeleton(a).replace(/[aeiou]/g, ''), cb = skeleton(b).replace(/[aeiou]/g, '');
  return ca.length >= 2 && ca === cb && Math.abs(a.length - b.length) <= 2;
};

/** Longest common subsequence of two word lists under sameWord. Returns the matched [i, j] pairs. */
export function align(a: string[], b: string[]): [number, number][] {
  const n = a.length, m = b.length;
  const L = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--)
    for (let j = m - 1; j >= 0; j--) L[i][j] = sameWord(a[i], b[j]) ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const pairs: [number, number][] = [];
  let i = 0, j = 0;
  while (i < n && j < m) {
    if (sameWord(a[i], b[j]) && L[i][j] === L[i + 1][j + 1] + 1) { pairs.push([i, j]); i++; j++; }
    else if (L[i + 1][j] >= L[i][j + 1]) i++;
    else j++;
  }
  return pairs;
}

/** The words of two verses that do not line up: runs of [1611 words, 1769 words]. Empty when only spelling differs. */
export function wordDiff(a: string, b: string): { a: string; b: string }[] {
  const wa = wordsOf(a).map((w) => w.w), wb = wordsOf(b).map((w) => w.w);
  const pairs = align(wa, wb);
  const out: { a: string; b: string }[] = [];
  const joined = (ws: string[]) => skeleton(ws.join('').replace(/-/g, ''));
  /** "thy selfe" and "thyself", "first borne" and "firstborn", "assoone as" and "as soon as": only the division differs. */
  const sameRun = (x: string[], y: string[]) => x.length > 0 && y.length > 0 && joined(x) === joined(y);
  let i = 0, j = 0;
  const all = [...pairs, [wa.length, wb.length] as [number, number]];
  all.forEach(([pi, pj], k) => {
    if (pi > i || pj > j) {
      const x = wa.slice(i, pi), y = wb.slice(j, pj);
      const prev = k > 0 ? all[k - 1] : null;
      const next = pi < wa.length && pj < wb.length ? [pi, pj] : null;
      const withPrev = prev ? sameRun([wa[prev[0]], ...x], [wb[prev[1]], ...y]) : false;
      const withNext = next ? sameRun([...x, wa[next[0]]], [...y, wb[next[1]]]) : false;
      const withBoth = prev && next ? sameRun([wa[prev[0]], ...x, wa[next[0]]], [wb[prev[1]], ...y, wb[next[1]]]) : false;
      const fuzzy = x.length > 1 && y.length > 1 && sameWord(x.join(''), y.join(''));
      if (!(sameRun(x, y) || fuzzy || withPrev || withNext || withBoth)) out.push({ a: x.join(' '), b: y.join(' ') });
    }
    i = pi + 1; j = pj + 1;
  });
  return out;
}
