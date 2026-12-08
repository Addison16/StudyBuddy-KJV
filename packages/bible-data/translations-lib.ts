// Readers for the other English translations (BSB, WEB, ASV, Young's, Darby, Geneva, Webster and the
// Douay-Rheims), all from eBible.org's USFM files, and the code that puts their verses on the King James
// verse numbers. Highlights, notes and bookmarks are kept by KJV verse, so every Bible a reader can
// switch to must have the same books, chapters and verses as the KJV. Where a translation numbers a
// verse differently, its words are placed on the KJV verse they belong to and its own number is kept
// beside them; where it has no verse, the place says so instead of being left blank.
import { BOOKS } from '../shared/src/books';
import { VERSE_COUNTS } from '../shared/src/versecounts';
import { FLAG_ADD, FLAG_ND, FLAG_WJ, type BiblePack, type Chapter, type Token, type Verse } from '../shared/src/types';
import { align, plainOf, skeleton, tidy, tokText, toTokens, wordsOf } from './editions-lib';

// ---------------------------------------------------------------- USFM

/** A verse as the translation numbers it. */
export interface SrcVerse {
  c: number;
  v: number;
  /** The last verse number of a joined verse ("\v 15-16"), else v. */
  end: number;
  t: Token[];
  p?: 1;
  /** A section heading printed before this verse. */
  h?: string;
  /** Translators' footnotes: [token index the mark follows, text]. */
  f?: [number, string][];
}
export interface SrcBook {
  id: string;
  verses: SrcVerse[];
  /** Psalm titles printed apart from verse 1 (\d), by chapter. */
  titles: Map<number, { t: Token[]; f?: [number, string][] }>;
}

export interface ParseOptions {
  /** [Square brackets] mark supplied words (Darby), shown in italics like the KJV's. */
  brackets?: boolean;
}

/** Footnote marks are carried through the text as this character, then turned into Verse.f. */
const NOTE = '\u0003';

const DROP_LINE = /^\\(id|ide|h|toc\d?|mt\d?|imt\d?|is\d?|ip|ipr|ili\d?|ib|iot|io\d?|ie|rem|cl|ms\d?|mr|r|s2|s3|sr|cp|periph)\b/;
const PARA = new Set(['p', 'm', 'pmo', 'pmc', 'pc', 'pi', 'pi1', 'pi2', 'mi', 'li', 'li1', 'li2', 'li3', 'q', 'q1', 'q2', 'q3', 'qc', 'qr', 'qm1', 'qm2']);
/** Character styles whose words are kept as plain text. */
const PLAIN = new Set(['w', 'bd', 'it', 'em', 'sc', 'bk', 'k', 'qs', 'tl', 'pn', 'wh', 'wg', 'qac', 'sls', 'no', 'ord', 'fk', 'bdit']);

/** One book of USFM. Returns null for files that are not a book of the Bible (front matter, glossary). */
export function parseUsfm(raw: string, opts: ParseOptions = {}): SrcBook | null {
  const idm = raw.replace(/^\uFEFF/, '').match(/^\\id (\w{3})/m);
  if (!idm) throw new Error('a USFM file has no \\id');
  const id = idm[1];
  if (['FRT', 'BAK', 'GLO', 'INT', 'OTH', 'CNC', 'TDX', 'NDX', 'XXA', 'XXB'].includes(id)) return null;
  // Everything before the first chapter is title and introduction.
  const lines = raw.replace(/^\uFEFF/, '').split(/\r?\n/);
  const first = lines.findIndex((l) => /^\\c \d/.test(l));
  let body = lines.slice(first).filter((l) => !DROP_LINE.test(l)).join('\n');
  body = body
    // Cross references are links, not text.
    .replace(/\\x .*?\\x\*/gs, '')
    // Strong's numbers and other word attributes: the translations' own tags are machine-made, so they are not kept.
    .replace(/\|[^\\|]*?(?=\\\+?w\*)/g, '')
    .replace(/\\\+?w\*/g, '')
    .replace(/\\\+?w /g, '');
  const notes: string[] = [];
  body = body.replace(/\\f [^\\]*?(\\.*?)\\f\*/gs, (_m, inner: string) => {
    const text = inner
      .replace(/\\fr [^\\]*/g, '')
      .replace(/\|[^\\]*?(?=\\)/g, '')
      .replace(/\\\+?[a-z]+\d*\*? ?/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    notes.push(text);
    return `${NOTE}${notes.length - 1}${NOTE}`;
  });

  const book: SrcBook = { id, verses: [], titles: new Map() };
  let c = 0;
  let verse: SrcVerse | null = null;
  let runs: [string, number][] = [];
  let mode: 'none' | 'verse' | 'heading' | 'title' | 'skip' = 'none';
  let heading = '';
  let pendingHeading = '';
  let pendingPara = false;
  let blank = false;
  let flags = 0;
  let noteIds: number[] = [];
  let titleRuns: [string, number][] = [];
  let titleNotes: number[] = [];

  const finishVerse = () => {
    if (!verse) return;
    const r = build(runs, noteIds, notes, opts);
    verse.t = r.t;
    if (r.f.length) verse.f = r.f;
    book.verses.push(verse);
    verse = null;
    runs = [];
    noteIds = [];
  };
  const finishTitle = () => {
    if (mode !== 'title') return;
    const r = build(titleRuns, titleNotes, notes, opts);
    if (r.t.length) book.titles.set(c, r.f.length ? { t: r.t, f: r.f } : { t: r.t });
    titleRuns = [];
    titleNotes = [];
  };
  const endHeading = () => {
    if (mode === 'heading') {
      const h = heading.replace(new RegExp(`${NOTE}\\d+${NOTE}`, 'g'), '').replace(/\s+/g, ' ').trim();
      if (h) pendingHeading = pendingHeading ? `${pendingHeading} ${h}` : h;
      heading = '';
    }
  };
  const text = (s: string) => {
    if (mode === 'heading') heading += s;
    else if (mode === 'title') titleRuns.push([s, flags]);
    else if (mode === 'verse') runs.push([s, flags]);
  };

  const TOKEN = new RegExp(`\\\\c (\\d+)|\\\\v (\\d+)(?:-(\\d+))?[ \\n]?|\\\\(\\+?)([a-z]+\\d*)(?:(\\*)| ?)|${NOTE}(\\d+)${NOTE}|([^\\\\${NOTE}]+)`, 'g');
  for (const m of body.matchAll(TOKEN)) {
    const [, cNum, vNum, vEnd, , marker, star, noteNum, plain] = m;
    if (cNum !== undefined) {
      endHeading();
      finishTitle();
      finishVerse();
      c = Number(cNum);
      mode = 'none';
      flags = 0;
      pendingPara = true;
    } else if (vNum !== undefined) {
      endHeading();
      finishTitle();
      finishVerse();
      verse = { c, v: Number(vNum), end: Number(vEnd ?? vNum), t: [] };
      if (pendingPara) verse.p = 1;
      if (pendingHeading) verse.h = pendingHeading;
      pendingPara = false;
      pendingHeading = '';
      blank = false;
      mode = 'verse';
      flags = 0;
    } else if (noteNum !== undefined) {
      if (mode === 'verse') { runs.push([NOTE, flags]); noteIds.push(Number(noteNum)); }
      else if (mode === 'title') { titleRuns.push([NOTE, flags]); titleNotes.push(Number(noteNum)); }
    } else if (marker !== undefined) {
      if (PARA.has(marker)) {
        endHeading();
        finishTitle();
        if (mode === 'heading' || mode === 'title' || mode === 'skip') mode = verse ? 'verse' : 'none';
        // A new paragraph, or the first line of a new stanza of poetry.
        if (!marker.startsWith('q') || blank) pendingPara = true;
        blank = false;
        if (mode === 'verse') runs.push([' ', 0]);
      } else if (marker === 'b' || marker === 'nb') {
        if (marker === 'b') blank = true;
      } else if (marker === 's' || marker === 's1' || marker === 'sp' || marker === 'qa' || marker === 'd') {
        endHeading();
        finishTitle();
        if (marker === 'd') {
          // Psalm titles: before verse 1 they are the title; after it (the letters of Psalm 119 in the
          // WEB) they head the next verse.
          if (verse) { finishVerse(); mode = 'heading'; heading = ''; }
          else { mode = 'title'; titleRuns = []; titleNotes = []; }
        } else {
          finishVerse();
          mode = 'heading';
          heading = '';
          pendingPara = true;
        }
      } else if (marker === 'add') flags = star ? flags & ~FLAG_ADD : flags | FLAG_ADD;
      else if (marker === 'wj') flags = star ? flags & ~FLAG_WJ : flags | FLAG_WJ;
      else if (marker === 'nd') flags = star ? flags & ~FLAG_ND : flags | FLAG_ND;
      else if (PLAIN.has(marker)) { /* the words go on as text */ }
      else throw new Error(`${id} ${c}: unexpected marker \\${marker}`);
    } else if (plain !== undefined) {
      text(plain.replace(/\s+/g, ' '));
    }
  }
  endHeading();
  finishTitle();
  finishVerse();
  return book;
}

/** Turns runs of [text, flags] into tokens, with the footnote marks taken out and placed. */
function build(runs: [string, number][], ids: number[], notes: string[], opts: ParseOptions): { t: Token[]; f: [number, string][] } {
  let toks: Token[] = [];
  for (const [s, flags] of runs) {
    for (const t of toTokens(s, !!opts.brackets)) {
      const tok: Token = typeof t === 'string' ? (flags ? [t, '', flags] : t) : [t[0], '', t[2] | flags];
      const last = toks[toks.length - 1];
      if (typeof tok === 'string' && typeof last === 'string') toks[toks.length - 1] = last + tok;
      else if (Array.isArray(tok) && Array.isArray(last) && last[2] === tok[2] && !(tok[2] & FLAG_ND)) last[0] += tok[0];
      else toks.push(tok);
    }
  }
  toks = tidy(toks);
  // Split each token at the note marks, so a mark sits right after the word it belongs to.
  const out: Token[] = [];
  const f: [number, string][] = [];
  let k = 0;
  for (const t of toks) {
    const s = tokText(t);
    if (!s.includes(NOTE)) { out.push(t); continue; }
    const parts = s.split(NOTE);
    parts.forEach((part, i) => {
      if (part) out.push(typeof t === 'string' ? part : [part, t[1], t[2]]);
      if (i < parts.length - 1) {
        const text = notes[ids[k++]];
        if (text) f.push([Math.max(0, out.length - 1), text]);
      }
    });
  }
  return { t: tidy(out), f };
}

// ---------------------------------------------------------------- putting the verses on KJV numbers

export interface MapOptions {
  /** The translation's short name, for the lines shown where it has no verse. */
  short: string;
  /** Verses this translation prints somewhere else: "ROM 14:24-26" → "ROM 16:25-27". */
  moves?: Record<string, string>;
  /** Books placed verse by verse by their words rather than their numbers (Geneva, Douay-Rheims). */
  alignBooks?: 'all' | 'differing';
  /** Paragraphs taken from the KJV where the translation marks none. */
  kjvParagraphs?: boolean;
  /** The translation runs the psalm title into verse 1 (Geneva, Webster, Young's, Douay-Rheims): split it off where the KJV prints one. */
  titlesInVerse1?: boolean;
}

export interface MapStats {
  verses: number;
  direct: number;
  aligned: number;
  moved: number;
  leftOut: string[];
  joined: string[];
  renumbered: number;
  titlesSplit: number;
  /** Aligned verses whose words match the KJV verse poorly, for the report. */
  weak: { ref: string; src: string; score: number }[];
  /** Mean word likeness of aligned verses, 0 to 1. */
  alignScore: number;
}

const ref = (book: string, c: number, v: number) => `${book} ${c}:${v}`;

/** Puts one book's verses on the KJV verses. `base` is the default KJV pack, for its grid and psalm titles. */
export function mapBook(src: SrcBook, base: BiblePack, opts: MapOptions, stats: MapStats): Chapter[] {
  const bi = BOOKS.findIndex((b) => b.id === src.id);
  if (bi < 0) throw new Error(`${src.id} is not a book of the KJV`);
  const grid = VERSE_COUNTS[bi];
  const kjv = base.text[src.id];
  const out: Chapter[] = grid.map((n) => ({ v: Array.from({ length: n }, () => ({ t: [] }) as Verse) }));
  const own = new Map<Verse, string[]>();
  const filled = new Set<Verse>();

  // Verses the translation prints in another place are moved first.
  const verses = src.verses.map((sv) => {
    const key = ref(src.id, sv.c, sv.v);
    const to = opts.moves?.[key];
    if (!to) return { sv, c: sv.c, v: sv.v, end: sv.end };
    const m = to.match(/^\w{3} (\d+):(\d+)$/)!;
    stats.moved++;
    return { sv, c: Number(m[1]), v: Number(m[2]), end: Number(m[2]) + (sv.end - sv.v), moved: `${sv.c}:${sv.v}` };
  });

  const inGrid = verses.every((x) => x.c >= 1 && x.c <= grid.length && x.v >= 1 && x.end <= grid[x.c - 1]);
  const differs = !inGrid || src.verses.some((sv) => sv.c > grid.length);
  const useAlign = opts.alignBooks === 'all' || (opts.alignBooks === 'differing' && (differs || gridDiffers(src, grid)));

  const place = (sv: SrcVerse, c: number, v: number, label?: string) => {
    const slot = out[c - 1].v[v - 1];
    if (filled.has(slot)) {
      // A second verse of the translation on the same KJV verse: run it on, with its number.
      const at = slot.t.length;
      slot.t = [...slot.t, ' ', ...sv.t];
      for (const [i, n] of sv.f ?? []) (slot.f ??= []).push([at + 1 + i, n]);
    } else {
      slot.t = [...sv.t];
      if (sv.f) slot.f = sv.f.map(([i, n]) => [i, n]);
      if (sv.p) slot.p = 1;
      if (sv.h) slot.h = sv.h;
      filled.add(slot);
    }
    if (label) own.set(slot, [...(own.get(slot) ?? []), label]);
    stats.verses++;
  };

  if (!useAlign) {
    if (!inGrid) {
      const bad = verses.find((x) => !(x.c >= 1 && x.c <= grid.length && x.v >= 1 && x.end <= grid[x.c - 1]))!;
      throw new Error(`${src.id} ${bad.c}:${bad.v} is not a KJV verse; this book has to be aligned`);
    }
    for (const x of verses) {
      place(x.sv, x.c, x.v, x.moved);
      stats.direct++;
      for (let v = x.v + 1; v <= x.end; v++) {
        const slot = out[x.c - 1].v[v - 1];
        slot.x = `The ${opts.short} joins this verse with verse ${x.v}.`;
        filled.add(slot);
        stats.joined.push(ref(src.id, x.c, v));
      }
    }
  } else {
    alignBook(src, verses.map((x) => x.sv), kjv, out, place, opts, stats);
  }

  // Psalm titles.
  for (const [c, title] of src.titles) {
    if (!out[c - 1]) continue;
    out[c - 1].d = title.t;
    if (title.f) out[c - 1].df = title.f;
  }
  if (opts.titlesInVerse1 && src.id === 'PSA') splitTitles(out, kjv, stats);

  if (src.id === 'PSA') psalm119(out, kjv);

  // Places with no verse of their own say why. Where the verses were placed by number, an empty place
  // is a verse the translation leaves out (it keeps the number, or skips it). Where they were placed by
  // their words, it is a verse the translation joins to the one before or after.
  out.forEach((ch, ci) => ch.v.forEach((v, vi) => {
    if (v.x || hasText(v)) return;
    if (filled.has(v) || !useAlign) {
      v.x = `The ${opts.short} leaves this verse out.`;
      stats.leftOut.push(ref(src.id, ci + 1, vi + 1));
    } else {
      const prev = vi > 0 && hasText(ch.v[vi - 1]);
      v.x = prev ? `In the ${opts.short} these words are part of verse ${vi}.` : `In the ${opts.short} these words are part of the verse after.`;
      stats.joined.push(ref(src.id, ci + 1, vi + 1));
    }
  }));

  // The translation's own numbers, where they differ, and a line above the chapter about them.
  out.forEach((ch, ci) => {
    const moved: string[] = [];
    ch.v.forEach((v, vi) => {
      const labels = own.get(v);
      if (!labels) return;
      const label = labels.length === 1 ? labels[0] : `${labels[0]}–${labels[labels.length - 1].split(':')[1]}`;
      if (label === `${ci + 1}:${vi + 1}`) return;
      v.o = label;
      moved.push(label);
      stats.renumbered++;
    });
    if (moved.length) ch.n = `The ${opts.short} numbers ${moved.length === 1 ? 'one verse' : 'some verses'} of this chapter differently. Verse numbers here follow the King James Bible, so notes and highlights stay on the same verses; the ${opts.short}’s own numbers are shown in grey.`;
  });

  if (opts.kjvParagraphs) out.forEach((ch, ci) => ch.v.forEach((v, vi) => {
    if (kjv[ci]?.v[vi]?.p) v.p = 1;
    else delete v.p;
  }));
  return out;
}

function gridDiffers(src: SrcBook, grid: number[]): boolean {
  const counts: number[] = [];
  for (const sv of src.verses) counts[sv.c - 1] = Math.max(counts[sv.c - 1] ?? 0, sv.end);
  return counts.length !== grid.length || counts.some((n, i) => n !== grid[i]);
}

// ---- word likeness of two verses, for aligning a translation that numbers verses its own way

const STOP = new Set(('the and of to in that unto for his he i a is be not shall with all they them their him it was which as from but '
  + 'my me by thou thy thee ye you your on are this have will at so were when there then upon or who what had out one also '
  + 'up an we us our hath said say saith she her its into were been no nor if now even let may might do did doth would should '
  + 'more o yea these those than come came go went made make every man men because before after over under against am art').split(' '));

/** The words of a verse that carry its meaning, reduced so that old and new spellings and simple endings meet. */
export function keyWords(s: string): string[] {
  const out = new Set<string>();
  for (const { w } of wordsOf(s)) {
    const lower = w.toLowerCase().replace(/[’']s$/, '');
    if (lower.length < 3 || STOP.has(lower)) continue;
    let k = skeleton(lower);
    k = k.replace(/(eth|est|ing|ed|es|s)$/, '') || k;
    if (k.length >= 3) out.add(k);
  }
  return [...out];
}

function likeness(a: Set<string>, b: Set<string>): number {
  if (!a.size || !b.size) return 0;
  let n = 0;
  for (const w of a) if (b.has(w)) n++;
  return (2 * n) / (a.size + b.size);
}

/**
 * Aligns a whole book verse by verse. The KJV places are every verse, plus each psalm title; each of the
 * translation's verses goes, in order, to one place: the next one, or the place of the verse before when
 * it is the rest of that verse. A place can be skipped when the translation has no verse for it. The
 * path with the most words in common wins.
 */
function alignBook(
  src: SrcBook, sverses: SrcVerse[], kjv: Chapter[], out: Chapter[],
  place: (sv: SrcVerse, c: number, v: number, label?: string) => void, opts: MapOptions, stats: MapStats,
) {
  const slots: { c: number; v: number; words: Set<string> }[] = [];
  kjv.forEach((ch, ci) => {
    if (ch.d && !src.titles.has(ci + 1)) slots.push({ c: ci + 1, v: 0, words: new Set(keyWords(plainOf(ch.d))) });
    ch.v.forEach((v, vi) => slots.push({ c: ci + 1, v: vi + 1, words: new Set(keyWords(plainOf(v.t))) }));
  });
  const units = sverses.map((sv) => new Set(keyWords(plainOf(sv.t))));
  // A psalm title and verse 1 together, for a translation that prints both as its verse 1.
  const both = slots.map((sl, j) => (sl.v === 0 && slots[j + 1] ? new Set([...sl.words, ...slots[j + 1].words]) : null));
  const n = units.length, m = slots.length;
  const SKIP = -0.2, EXTRA = -0.2;
  // S[i][j]: best score with i verses placed and j places passed, the last verse on place j-1.
  const S = new Float32Array((n + 1) * (m + 1)).fill(-Infinity);
  const B = new Uint8Array((n + 1) * (m + 1)); // 1 match, 2 extra, 3 skip, 4 title and verse 1 in one
  const at = (i: number, j: number) => i * (m + 1) + j;
  S[0] = 0;
  const sim = new Map<number, number>();
  const like = (i: number, j: number) => {
    const k = i * m + j;
    let s = sim.get(k);
    if (s === undefined) sim.set(k, (s = likeness(units[i], slots[j].words)));
    return s;
  };
  for (let i = 0; i <= n; i++) {
    for (let j = 0; j <= m; j++) {
      const here = S[at(i, j)];
      if (here === -Infinity) continue;
      if (i < n && j < m) {
        const s = here + like(i, j);
        if (s > S[at(i + 1, j + 1)]) { S[at(i + 1, j + 1)] = s; B[at(i + 1, j + 1)] = 1; }
      }
      if (i < n && j > 0) {
        const s = here + like(i, j - 1) + EXTRA;
        if (s > S[at(i + 1, j)]) { S[at(i + 1, j)] = s; B[at(i + 1, j)] = 2; }
      }
      if (i < n && both[j]) {
        const s = here + likeness(units[i], both[j]!);
        if (s > S[at(i + 1, j + 2)]) { S[at(i + 1, j + 2)] = s; B[at(i + 1, j + 2)] = 4; }
      }
      if (j < m) {
        const s = here + SKIP;
        if (s > S[at(i, j + 1)]) { S[at(i, j + 1)] = s; B[at(i, j + 1)] = 3; }
      }
    }
  }
  const to = new Array<number>(n);
  for (let i = n, j = m; i > 0 || j > 0;) {
    const b = B[at(i, j)];
    if (b === 1) { to[i - 1] = j - 1; i--; j--; }
    else if (b === 2) { to[i - 1] = j - 1; i--; }
    else if (b === 3) j--;
    else if (b === 4) { to[i - 1] = j - 1; i--; j -= 2; }
    else throw new Error(`${src.id}: alignment failed`);
  }
  // A verse of the translation that covers two KJV verses goes on the first of them, as a joined verse
  // ("\v 12-13") is numbered: where the path put it on the second and left the first empty, and it
  // shares words with the first, it moves back.
  const used = new Map<number, number>();
  to.forEach((j) => used.set(j, (used.get(j) ?? 0) + 1));
  for (let i = 0; i < n; i++) {
    const j = to[i];
    const prev = j - 1;
    if (prev < 0 || used.has(prev) || used.get(j) !== 1 || slots[prev].c !== slots[j].c || slots[prev].v === 0) continue;
    const here = like(i, prev);
    const before = i > 0 && slots[to[i - 1]].c === slots[prev].c ? like(i - 1, prev) : 0;
    if (here < 0.25 || here < before) continue;
    to[i] = prev;
    used.delete(j);
    used.set(prev, 1);
  }
  let total = 0;
  sverses.forEach((sv, i) => {
    const slot = slots[to[i]];
    const score = like(i, to[i]);
    total += score;
    if (score < 0.12 && units[i].size >= 4) stats.weak.push({ ref: `${src.id} ${slot.c}:${slot.v || 'title'}`, src: `${sv.c}:${sv.v}`, score: Math.round(score * 100) / 100 });
    stats.aligned++;
    const label = sv.end !== sv.v ? `${sv.c}:${sv.v}-${sv.end}` : `${sv.c}:${sv.v}`;
    if (slot.v === 0) {
      // A psalm title the translation numbers as a verse.
      const ch = out[slot.c - 1];
      ch.d = ch.d ? [...ch.d, ' ', ...sv.t] : [...sv.t];
      if (sv.f) ch.df = [...(ch.df ?? []), ...sv.f];
      titleLabel.set(ch, titleLabel.get(ch) ?? label);
      stats.verses++;
    } else place(sv, slot.c, slot.v, label);
  });
  stats.alignScore = sverses.length ? total / sverses.length : 1;
}

/** The translation's own number for a psalm title it numbers as a verse. */
const titleLabel = new WeakMap<Chapter, string>();

/** A run of tokens cut in two at a place in its text. */
export function cutTokens(toks: Token[], at: number): [Token[], Token[]] {
  const a: Token[] = [], b: Token[] = [];
  let pos = 0;
  for (const t of toks) {
    const s = tokText(t);
    if (pos + s.length <= at) a.push(t);
    else if (pos >= at) b.push(t);
    else {
      const k = at - pos;
      a.push(typeof t === 'string' ? s.slice(0, k) : [s.slice(0, k), t[1], t[2]]);
      b.push(typeof t === 'string' ? s.slice(k) : [s.slice(k), t[1], t[2]]);
    }
    pos += s.length;
  }
  return [tidy(a), tidy(b)];
}

/**
 * Psalm titles the translation runs into verse 1, or verse 1 run into a title it numbers as a verse.
 * Each place a sentence ends is tried as the cut; the cut whose two halves are most like the KJV's title
 * and verse 1 wins, and only when the first half is clearly the title.
 */
function splitTitles(out: Chapter[], kjv: Chapter[], stats: MapStats) {
  out.forEach((ch, ci) => {
    const kd = kjv[ci]?.d;
    const v1 = ch.v[0];
    if (!kd || !v1) return;
    let from: Token[];
    if (!ch.d && hasText(v1)) from = v1.t;
    else if (ch.d && !hasText(v1) && !v1.x) from = ch.d;
    else return;
    const s = plainOf(from);
    const td = new Set(keyWords(plainOf(kd))), tv = new Set(keyWords(plainOf(kjv[ci].v[0].t)));
    let best = { at: 0, score: likeness(new Set(keyWords(s)), from === v1.t ? tv : td), title: 0 };
    for (const m of s.matchAll(/[.:;!?]["”’]?\s+/g)) {
      const at = m.index! + m[0].length;
      if (at >= s.length - 2) continue;
      const t = likeness(new Set(keyWords(s.slice(0, at))), td);
      const score = t + likeness(new Set(keyWords(s.slice(at))), tv);
      if (score > best.score && (t >= 0.25 || td.size === 0)) best = { at, score, title: t };
    }
    // A short title with no key words of its own ("A Psalm of David.") is matched by its shape.
    if (!best.at) {
      const m = s.match(/^((?:To the [^.]{0,60}\.\s*|For the [^.]{0,60}\.\s*|Unto the end[^.]{0,80}\.\s*)?(?:An? |The )?(?:Psalm|Psalme|psalm|Song|song|canticle|Canticle|Prayer|Michtam|Maschil|Shiggaion)[^.]{0,80}\.\s+)(?=\S)/);
      if (m) best = { at: m[1].length, score: 0, title: 0 };
    }
    if (!best.at) return;
    const [title, verse] = cutTokens(from, best.at);
    const notes = from === v1.t ? v1.f : ch.df;
    const caseB = from !== v1.t;
    ch.d = title;
    v1.t = verse;
    const label = titleLabel.get(ch);
    if (caseB && label && label !== `${ci + 1}:1`) v1.o = label;
    // Footnote marks follow the half they were in.
    const nt = title.length;
    const tf = (notes ?? []).filter(([i]) => i < nt);
    const vf = (notes ?? []).filter(([i]) => i >= nt).map(([i, n]) => [i - nt, n] as [number, string]);
    if (tf.length) ch.df = tf; else delete ch.df;
    if (vf.length) v1.f = vf; else delete v1.f;
    stats.titlesSplit++;
  });
}

/**
 * The Hebrew letter heading each part of Psalm 119, however the translation prints it (in the text,
 * "ALEPH.", as a title or as a heading), put in the heading with the Hebrew letter, as the KJV prints it.
 */
function psalm119(out: Chapter[], kjv: Chapter[]) {
  const ch = out[118];
  if (!ch) return;
  if (ch.d && !kjv[118].d) {
    ch.v[0].h = plainOf(ch.d);
    delete ch.d;
    delete ch.df;
  }
  ch.v.forEach((v, vi) => {
    if (vi % 8 !== 0) return;
    let letter: string | undefined;
    const m = plainOf(v.t).match(/^([A-Z][A-Za-z]{0,7})\.\s+/);
    if (m) {
      letter = m[1];
      v.t = cutTokens(v.t, m[0].length)[1];
      if (v.f) v.f = v.f.map(([i, n]) => [Math.max(0, i - 1), n]);
    } else {
      const w = v.h?.trim().split(/\s+/).pop()?.replace(/\.$/, '');
      if (w && /^[A-Z][A-Za-z]{0,7}$/.test(w)) letter = w;
    }
    if (!letter) return;
    const glyph = kjv[118].v[vi].h?.split(' ')[0];
    v.h = glyph ? `${glyph} ${letter.toUpperCase()}.` : `${letter.toUpperCase()}.`;
  });
}

export const emptyStats = (): MapStats => ({ verses: 0, direct: 0, aligned: 0, moved: 0, leftOut: [], joined: [], renumbered: 0, titlesSplit: 0, weak: [], alignScore: 1 });

/** True when a verse has words. */
export const hasText = (v: Verse) => v.t.some((t) => tokText(t).trim());
export { FLAG_ADD };

// ---------------------------------------------------------------- the translations

export interface TranslationConfig {
  /** Edition id (editions.ts) and the source id in sources.json. */
  id: string;
  source: string;
  parse?: ParseOptions;
  map: Omit<MapOptions, 'short'>;
  /** Pairs of verses the translation prints in the opposite order to the KJV, swapped before its verses are placed by their words. */
  swaps?: [string, string][];
  /** Apocrypha the translation prints inside Esther and Daniel, taken out into their own books (Douay-Rheims). */
  apocryphaParts?: boolean;
  /** Whole Apocrypha books it prints. */
  apocryphaBooks?: string[];
}

export const TRANSLATIONS: TranslationConfig[] = [
  { id: 'geneva', source: 'tr-geneva', map: { alignBooks: 'differing', kjvParagraphs: true, titlesInVerse1: true } },
  { id: 'webster', source: 'tr-webster', map: { kjvParagraphs: true, titlesInVerse1: true } },
  { id: 'ylt', source: 'tr-ylt', map: { kjvParagraphs: true, titlesInVerse1: true } },
  { id: 'darby', source: 'tr-darby', parse: { brackets: true }, map: {} },
  // The Vulgate orders two pairs of verses the other way round: the meek before the mourners (Matthew
  // 5:4-5), and the preachers of charity before those of contention (Philippians 1:16-17).
  { id: 'dra', source: 'tr-dra', swaps: [['MAT 5:4', 'MAT 5:5'], ['PHP 1:16', 'PHP 1:17']], map: { alignBooks: 'all', titlesInVerse1: true }, apocryphaParts: true, apocryphaBooks: ['TOB', 'JDT', 'WIS', 'SIR', 'BAR', '1MA', '2MA'] },
  { id: 'asv', source: 'tr-asv', map: {} },
  // The WEB prints the closing praise of Romans (16:25-27 in the KJV) after Romans 14:23, as some Greek copies do.
  { id: 'web', source: 'tr-web', map: { moves: { 'ROM 14:24': 'ROM 16:25', 'ROM 14:25': 'ROM 16:26', 'ROM 14:26': 'ROM 16:27' } } },
  { id: 'bsb', source: 'tr-bsb', map: {} },
];

export interface BuiltTranslation {
  text: Record<string, Chapter[]>;
  stats: MapStats & { books: number; apocrypha: number; apocryphaVerses: number; byBook: Record<string, 'number' | 'words'> };
}

/** Builds one translation from its USFM files (name → text). */
export function buildTranslation(cfg: TranslationConfig, short: string, files: Record<string, string>, base: BiblePack): BuiltTranslation {
  const books: SrcBook[] = [];
  for (const [name, raw] of Object.entries(files)) {
    if (!name.endsWith('.usfm')) continue;
    const b = parseUsfm(raw, cfg.parse);
    if (!b) continue;
    for (const [x, y] of cfg.swaps ?? []) {
      const at = (r: string) => b.verses.findIndex((sv) => `${b.id} ${sv.c}:${sv.v}` === r);
      const i = at(x), k = at(y);
      if (x.startsWith(b.id) && (i < 0 || k < 0)) throw new Error(`${cfg.id}: cannot swap ${x} and ${y}`);
      if (i >= 0 && k >= 0) [b.verses[i], b.verses[k]] = [b.verses[k], b.verses[i]];
    }
    books.push(b);
  }
  const stats = { ...emptyStats(), books: 0, apocrypha: 0, apocryphaVerses: 0, byBook: {} as Record<string, 'number' | 'words'> };
  const text: Record<string, Chapter[]> = {};
  const scores: [number, number][] = [];
  const apo: { id: string; chapters: { note?: string; verses: SrcVerse[] }[] }[] = [];
  for (const b of books) {
    if (BOOKS.some((x) => x.id === b.id)) {
      let src = b;
      if (cfg.apocryphaParts && (b.id === 'EST' || b.id === 'DAN')) src = takeApocryphaParts(b, apo, short);
      const before = stats.aligned;
      text[b.id] = mapBook(src, base, { ...cfg.map, short }, stats);
      stats.books++;
      stats.byBook[b.id] = stats.aligned > before ? 'words' : 'number';
      if (stats.aligned > before) scores.push([stats.alignScore, stats.aligned - before]);
    } else if (cfg.apocryphaBooks?.includes(b.id)) {
      const chapters = new Map<number, SrcVerse[]>();
      for (const sv of b.verses) chapters.set(sv.c, [...(chapters.get(sv.c) ?? []), sv]);
      apo.push({ id: b.id, chapters: [...chapters.values()].map((verses) => ({ verses })) });
    } else throw new Error(`${cfg.id}: unexpected book ${b.id}`);
  }
  for (const a of apo) {
    text[a.id] = a.chapters.map(({ note, verses }, ci) => {
      const ch: Chapter = { v: [] };
      if (note) ch.n = note;
      verses.forEach((sv, vi) => {
        const v: Verse = { t: sv.t };
        if (sv.p) v.p = 1;
        if (sv.h) v.h = sv.h;
        if (sv.f) v.f = sv.f;
        const label = `${sv.c}:${sv.v}`;
        if (label !== `${ci + 1}:${vi + 1}`) v.o = label;
        ch.v.push(v);
        stats.apocryphaVerses++;
      });
      return ch;
    });
    stats.apocrypha++;
  }
  const n = scores.reduce((s, [, k]) => s + k, 0);
  stats.alignScore = n ? scores.reduce((s, [x, k]) => s + x * k, 0) / n : 1;
  return { text, stats };
}

/** Takes the Greek additions out of the Douay-Rheims Esther and Daniel into the Apocrypha books the 1611 names them by. */
function takeApocryphaParts(b: SrcBook, apo: { id: string; chapters: { note?: string; verses: SrcVerse[] }[] }[], short: string): SrcBook {
  const keep: SrcVerse[] = [];
  const parts = new Map<string, Map<number, SrcVerse[]>>();
  const put = (id: string, ch: number, sv: SrcVerse) => {
    const m = parts.get(id) ?? new Map<number, SrcVerse[]>();
    parts.set(id, m);
    m.set(ch, [...(m.get(ch) ?? []), sv]);
  };
  for (const sv of b.verses) {
    if (b.id === 'EST' && (sv.c > 10 || (sv.c === 10 && sv.v >= 4))) put('ESG', sv.c - 9, sv);
    else if (b.id === 'DAN' && sv.c === 3 && sv.v >= 24 && sv.v <= 90) put('S3Y', 1, sv);
    else if (b.id === 'DAN' && sv.c === 13) put('SUS', 1, sv);
    else if (b.id === 'DAN' && sv.c === 14) put('BEL', 1, sv);
    else keep.push(sv);
  }
  const bookName = b.id === 'EST' ? 'Esther' : 'Daniel';
  for (const [id, chapters] of parts) {
    apo.push({
      id,
      chapters: [...chapters.entries()].sort(([a], [z]) => a - z).map(([, verses]) => {
        const first = verses[0], last = verses[verses.length - 1];
        const whole = first.v === 1 && (b.id !== 'EST' || first.c !== 10);
        const where = whole ? `${bookName} ${first.c}` : `${bookName} ${first.c}:${first.v}–${last.v}`;
        return { note: `In the ${short} this is ${where}, part of the book of ${bookName}.`, verses };
      }),
    });
  }
  // The verses after the additions keep their own numbers; aligning puts them on the KJV's.
  return { ...b, verses: keep };
}
