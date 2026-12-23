// Builds the reference-note sources into one small download per source and book:
//   apps/server/library/notes/<source>/<BOOK>.json.gz and apps/server/library/notes.json
// Sources (see sources.json for each file, its checksum and why it may be shared):
//   public domain: the Scofield Reference Notes (1917), the Treasury of Scripture Knowledge, John Gill,
//     Matthew Henry (Concise and Complete), Jamieson-Fausset-Brown, Albert Barnes, Adam Clarke,
//     John Wesley and C. H. Spurgeon's Treasury of David;
//   openly licensed: Dr. Gene Kim's verse-by-verse commentary (Real Bible Believers, CC BY-SA), from a
//     snapshot kept with the code;
//   original reading guides with links to Peter Ruckman's Bulletin articles and public video recordings;
//   links only: Dr. Kent Hovind's creation seminars, listed on the verses they cover, with none of his words;
//     beside them his 2003 seminar notebook, whole and unedited, under its own free-distribution permission.
// Every source says who wrote it, which work, and where the copy came from (NotesSource.author, work and
// origin), and notes taken from separate articles or videos carry their own title and link (NoteEntry.a).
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
import type { BiblePack, NoteBody, NoteEntry, NoteOrigin, NotesBook, NotesDocument, NotesSource } from '../shared/src/types';
import { readSwordZip } from './sword';
import { compileRuckman } from './ruckman';
import { NoteBuilder, bodyText, parseMySwordHref, parseOsisRef, stripTags, tokens, treasuryList, validVerse, vid, type Tag } from './notes-lib';
import { KIM_CHANNELS, categoryPlace, fromPostHtml, origin, readSnapshot, textWithRefs, titlePassage } from './genekim';
import { isQuotation, sermonUrl, textMatches, type SpurgeonSnapshot } from './snapshot-spurgeon';

const here = dirname(fileURLToPath(import.meta.url));
const cache = join(here, '.cache');
const out = join(here, '../../apps/server/library');
const sources = JSON.parse(readFileSync(join(here, 'sources.json'), 'utf8')).files as { id: string; file: string; title?: string; url: string; license: string; licenseUrl?: string; credit: string; dataPath?: string; originName?: string; originUrl?: string }[];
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

/**
 * One note before conversion. 'post' is a web article (Gene Kim). 'made' is a note this project wrote
 * itself (the Hovind seminar listings): its body is given and there is no source text to compare.
 */
interface Raw { s: number; e: number; raw: string; kind: 'osis' | 'thml' | 'html' | 'post' | 'made' | 'text'; a?: NoteOrigin; made?: NoteBody }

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

/**
 * CrossWire's complete Matthew Henry prints each passage before its exposition, and in a few hundred places
 * a word ending a sentence and the next verse's number were marked up as a reference: "taken out of Man. 24
 * Therefore" became a link to the Prayer of Manasseh, "unto Dan. 15" a link to Daniel 15, "whose name was
 * John. 7" a link to John 7. A reference written "Word. N" (no colon) whose N is a verse of the note's own
 * passage is such a verse number, and is left as plain text. Counted.
 */
export const mhcRepairs: string[] = [];
export function repairMhc(raw: string, s: number, e: number): string {
  const from = s % 1000, to = e % 1000;
  return raw.replace(/<reference[^>]*>([1-3]?\s?[A-Z][a-z]+\.\s(\d+))<\/reference>/g, (all, text: string, n: string) => {
    if (Number(n) > from && Number(n) <= Math.max(to, from + 1) && from > 0) {
      mhcRepairs.push(`${s}: "${text}"`);
      return text;
    }
    return all;
  });
}

/**
 * Spurgeon's Treasury of David: CrossWire keeps each psalm as one note on its first verse (Psalm 119's is
 * 1.8 MB). It is split along Spurgeon's own headings: the overview goes with the psalm's introduction,
 * and each "Verse 3." or "Verses 1-4." part of the Exposition, the Explanatory Notes and the Hints to the
 * Village Preacher goes on its verses, under its section's title. Nothing is reworded or dropped.
 */
export const tdavidReport = { psalms: 0, parts: 0, kept: [] as string[] };
export function tdavidEntries(): Raw[] {
  const out: Raw[] = [];
  for (const r of swordEntries('notes-tdavid', 'osis')) {
    const b = Math.floor(r.s / 1_000_000), c = Math.floor(r.s / 1000) % 1000;
    if (c === 0 || r.s % 1000 === 0) { out.push(r); continue; }
    tdavidReport.psalms++;
    const titles = [...r.raw.matchAll(/<title[^>]*>(.*?)<\/title>/gs)];
    const intro = vid(b, c, 0);
    let introRaw = r.raw.slice(0, titles[1]?.index ?? r.raw.length);
    for (let i = 1; i < titles.length; i++) {
      const head = titles[i][0];
      const body = r.raw.slice(titles[i].index! + head.length, titles[i + 1]?.index ?? r.raw.length);
      const marks = [...body.matchAll(/<hi type="bold">\s*Verses? (\d+)(?:\s*[-–,]\s*(\d+))?\.?\s*<\/hi>/g)];
      if (!marks.length) { introRaw += head + body; continue; }
      const before = body.slice(0, marks[0].index);
      if (stripTags(before)) introRaw += head + before;
      for (let j = 0; j < marks.length; j++) {
        const chunk = body.slice(marks[j].index, marks[j + 1]?.index ?? body.length);
        const v1 = Number(marks[j][1]), v2 = Number(marks[j][2] ?? marks[j][1]);
        const raw = head + chunk;
        if (validVerse(b, c, v1) && validVerse(b, c, v2) && v2 >= v1) {
          out.push({ s: vid(b, c, v1), e: vid(b, c, v2), raw, kind: 'osis' });
          tdavidReport.parts++;
        } else {
          tdavidReport.kept.push(`Psalm ${c}: "${stripTags(marks[j][0])}" is not a verse of the psalm, kept with the introduction`);
          introRaw += raw;
        }
      }
    }
    out.push({ s: intro, e: intro, raw: introRaw, kind: 'osis' });
  }
  return out.sort((x, y) => x.s - y.s || x.e - y.e);
}

/** Dr. Gene Kim's posts, each on the passage its title names. Counted for the report. */
export const kimReport = { posts: 0, placedByTitle: 0, introductions: [] as string[], otherChannel: [] as string[], noVideo: [] as string[] };
export function geneKimEntries(): Raw[] {
  const snap = readSnapshot(join(cache, src('notes-genekim').file));
  const out: Raw[] = [];
  for (const p of snap.posts) {
    kimReport.posts++;
    if (!p.video) kimReport.noVideo.push(p.title);
    else if (!KIM_CHANNELS.includes(p.video.channel) && p.video.channel) kimReport.otherChannel.push(`${p.title}: video on "${p.video.channel}"`);
    const place = categoryPlace(p.categories);
    const passage = /\bintro\b/i.test(p.title) ? null : titlePassage(p.title, place?.book);
    if (passage) {
      kimReport.placedByTitle++;
      for (const [a, b] of passage.spans) out.push({ s: a, e: b, raw: p.html, kind: 'post', a: origin(p, passage.label) });
    } else if (place) {
      // No passage in the title: the book's introduction, or the chapter's when the site files it under one.
      const at = /\bintro\b/i.test(p.title) ? vid(place.book, 0, 0) : vid(place.book, place.chapter, 0);
      kimReport.introductions.push(`${p.title} (${at % 1_000_000 ? `introduction to chapter ${place.chapter}` : 'book introduction'})`);
      out.push({ s: at, e: at, raw: p.html, kind: 'post', a: origin(p) });
    } else fail(`genekim: "${p.title}" names no passage and is filed under no book`);
  }
  return out.sort((x, y) => x.s - y.s || x.e - y.e);
}

/** Dr. Kent Hovind's seminars: a short listing on each verse, linking to where the video can be watched. */
export function hovindEntries(): Raw[] {
  const list = JSON.parse(readFileSync(join(cache, src('notes-hovind').file), 'utf8')) as {
    author: string; series: string; page: string; official: string;
    seminars: { n: number; title: string; refs: string[]; added: string[] }[];
  };
  const out: Raw[] = [];
  for (const sem of list.seminars) {
    for (const [ref, ours] of [...sem.refs.map((r) => [r, false] as const), ...sem.added.map((r) => [r, true] as const)]) {
      const span = parseOsisRef(ref);
      if (!span) fail(`hovind: "${ref}" is not a KJV reference`);
      const made: NoteBody = [
        [[2, `Creation Seminar ${sem.n}: ${sem.title}`]],
        [`${list.author} refers to this passage in this seminar. The video is not part of Study Buddy: follow the link to watch it where it is published.`],
        [[1, ours ? 'Study Buddy chose this passage because the seminar covers its subject; Blue Letter Bible does not list it.' : 'Blue Letter Bible lists this passage for this seminar.']],
      ];
      out.push({ s: span[0], e: span[1], raw: '', kind: 'made', made, a: { t: `${list.series}, part ${sem.n}: ${sem.title}`, u: list.page, p: ref } });
    }
  }
  return out.sort((x, y) => x.s - y.s || x.e - y.e);
}

/** Plain text, paragraphs separated by blank lines (CCEL's text editions), with its Bible references linked. */
export function fromPlain(raw: string): Converted {
  const nb = new NoteBuilder();
  for (const p of raw.split(/\n\s*\n/)) {
    textWithRefs(nb, p.replace(/\s+/g, ' ').trim());
    nb.br();
  }
  return { body: nb.done(), linked: nb.refs.linked, unresolved: nb.refs.unresolved };
}

/**
 * J. C. Ryle's Expository Thoughts on Matthew, from CCEL's text: each "Matthew 5:1-12" heading starts the
 * thoughts on that passage. Only Matthew is in a clean text; Mark, Luke and John exist only as page scans.
 */
export const ryleReport = { sections: 0 };
export function ryleEntries(): Raw[] {
  const text = readFileSync(join(cache, src('notes-ryle').file), 'utf8').replace(/\r/g, '');
  const end = text.search(/^Index of Scripture References/m);
  if (end < 0) fail('ryle: the index that ends the book is missing: CCEL\'s text may have changed');
  const out: Raw[] = [];
  let cur: { s: number; e: number; label: string; lines: string[] } | null = null;
  const flush = () => {
    if (cur && cur.lines.join('').trim()) out.push({ s: cur.s, e: cur.e, raw: cur.lines.join('\n').trim(), kind: 'text', a: { t: `Expository Thoughts on ${cur.label}`, u: 'https://ccel.org/ccel/ryle/matthew', p: cur.label } });
    cur = null;
  };
  for (const line of text.slice(0, end).split('\n')) {
    const h = line.match(/^Matthew (\d+)(?::(\d+)-(\d+))?\s*$/);
    if (h) {
      flush();
      if (h[2]) {
        const c = Number(h[1]), v1 = Number(h[2]), v2 = Number(h[3]);
        if (!validVerse(40, c, v1) || !validVerse(40, c, v2)) fail(`ryle: "${line.trim()}" is not a passage of Matthew`);
        cur = { s: vid(40, c, v1), e: vid(40, c, v2), label: `Matthew ${c}:${v1}-${v2}`, lines: [] };
        ryleReport.sections++;
      }
      continue;
    }
    if (/^\s*_{10,}\s*$/.test(line)) continue;
    cur?.lines.push(line);
  }
  flush();
  return out;
}

/** The KJV words of a range of verses, from the built Bible (pnpm data:bible runs first). */
let kjvPack: BiblePack | null = null;
function kjvRange(s: number, e: number): string {
  kjvPack ??= JSON.parse(gunzipSync(readFileSync(join(out, 'kjv.json.gz'))).toString('utf8')) as BiblePack;
  let text = '';
  for (let id = s; id <= e; id++) {
    const b = BOOKS[Math.floor(id / 1_000_000) - 1];
    const v = b && kjvPack.text[b.id]?.[Math.floor(id / 1000) % 1000 - 1]?.v[(id % 1000) - 1];
    if (v) text += ' ' + v.t.map((t) => (typeof t === 'string' ? t : t[0])).join('');
  }
  return text;
}

/** C. H. Spurgeon's sermons: each listed on its text, with the text as printed and a link to read it. */
export const spurgeonReport = { sermons: 0, noText: [] as string[], unread: [] as string[], wrongVerse: [] as string[], samePage: [] as string[] };
export function spurgeonEntries(): Raw[] {
  const snap = JSON.parse(gunzipSync(readFileSync(join(cache, src('notes-spurgeon').file))).toString('utf8')) as SpurgeonSnapshot;
  const out: Raw[] = [];
  // Two sermons can carry the same page id in CCEL's volume (sermons 165 and 220 in volume 4): the link
  // could open either, so neither is listed.
  const pages = new Map<string, number>();
  for (const sm of snap.sermons) pages.set(sermonUrl(sm), (pages.get(sermonUrl(sm)) ?? 0) + 1);
  for (const sm of snap.sermons) {
    spurgeonReport.sermons++;
    if (pages.get(sermonUrl(sm))! > 1) { spurgeonReport.samePage.push(`No. ${sm.n}`); continue; }
    if (!sm.texts.length) { spurgeonReport.noText.push(`No. ${sm.n} ${sm.title}`); continue; }
    for (const [label, osis] of sm.texts) {
      const span = parseOsisRef(osis);
      if (!span) { spurgeonReport.unread.push(`No. ${sm.n}: ${osis}`); continue; }
      // CCEL marks a few texts with the wrong verse ("scales" from his eyes marked Acts 11:18, not 9:18):
      // a sermon whose printed text is not in the verse it is marked on is left out rather than misplaced.
      // A sermon on several texts prints one of them: it must be in one of the verses marked.
      const all = sm.texts.map(([, o]) => parseOsisRef(o)).filter((x): x is [number, number] => !!x).map(([a, b]) => kjvRange(a, b + 1)).join(' ');
      if (isQuotation(sm.quote) && !textMatches(sm.quote, sm.texts.length === 1 ? kjvRange(span[0], span[1] + 1) : all)) { spurgeonReport.wrongVerse.push(`No. ${sm.n} (${label})`); continue; }
      // CCEL's later volumes print the text in modern words ("You are bought with a price"), so the app
      // shows the reference, which opens the KJV words, rather than the text as printed.
      const made: NoteBody = [[[2, `Sermon No. ${sm.n}: ${sm.title}`]], ['Text: ', [3, label, span[0], span[1]]]];
      if (sm.delivered) made.push([sm.delivered]);
      made.push([[1, 'The sermon is not in the app: follow the link to read it in full.']]);
      out.push({ s: span[0], e: span[1], raw: '', kind: 'made', made, a: { t: `Sermon No. ${sm.n}, ${sm.title}`, u: sermonUrl(sm), p: label } });
    }
  }
  return out.sort((x, y) => x.s - y.s || x.e - y.e);
}

interface SourceDef {
  id: string;
  name: string;
  short: string;
  description: string;
  author: string;
  work: string;
  kind: NotesSource['kind'];
  /** Where the copy came from, when sources.json does not say (it does for the newer sources). */
  origin?: { name: string; url: string };
  /** Books it covers, when not the whole Bible. Every other source must have notes in all 66 books. */
  coverage?: string;
  linksOnly?: boolean;
  /** What the link under a links-only note says, before the site's name ("Watch on", the default). */
  linkLabel?: string;
  /** Study Buddy's warning for the whole set, and for particular notes (see CAUTIONS). */
  caution?: string;
  verseCautions?: { s: number; e: number; text: string }[];
  /** sources.json ids of whole documents shipped beside the notes, copied byte for byte. */
  documents?: string[];
  entries: () => Raw[] | { entries: Raw[]; readingIndex: NotesSource['readingIndex'] };
}
// Study Buddy's own warnings. The app follows the King James Bible and six-day creation; these sets are kept for
// their verse-by-verse help, but say where they part from either. The notes' own words are never changed.
const KJV_CAUTION = 'This commentator sometimes says a KJV word should be translated differently, or follows Greek manuscripts that leave out words the KJV keeps. Study Buddy follows the King James Bible: where a note questions its wording, read the note with care.';
const COMMA_CAUTION = 'Study Buddy note: this commentator says 1 John 5:7 is not genuine. Study Buddy holds it as Scripture, as the King James Bible prints it. See the hard question "How can God be three persons and still one God?" for why.';
const at = (b: number, c: number, v1: number, v2 = v1, text: string) => ({ s: vid(b, c, v1), e: vid(b, c, v2), text });
const COMMA = at(62, 5, 7, 8, COMMA_CAUTION);
// Addison's choice (Dec 8 2026): sets marked optIn are hidden from the pickers until a person turns them on in Settings.
const CAUTIONS: Record<string, { caution: string; verseCautions: { s: number; e: number; text: string }[]; optIn?: boolean }> = {
  scofield: {
    optIn: true,
    caution: `${KJV_CAUTION} Its notes on Genesis 1 also teach the "gap theory", that ages passed between Genesis 1:1 and 1:2, and allow that the days may be long periods. Study Buddy holds to six ordinary days.`,
    verseCautions: [
      at(1, 1, 2, 2, 'Study Buddy note: this note teaches the "gap theory", a ruined earlier world between verses 1 and 2. The text does not say this, and Study Buddy holds to a creation in six ordinary days (Exodus 20:11). See the hard question on evolution and the age of the earth.'),
      at(1, 1, 5, 5, 'Study Buddy note: this note allows that each creation day may be a long period. Study Buddy takes "the evening and the morning" as an ordinary day (Exodus 20:11).'),
      at(1, 1, 11, 11, 'Study Buddy note: this note puts the fossils in a world before Genesis 1:2. Study Buddy holds that most fossils were laid down in Noah\'s flood.'),
      COMMA,
    ],
  },
  jfb: {
    optIn: true,
    caution: `${KJV_CAUTION} Its note on Genesis 1:2 allows for ages before the six days.`,
    verseCautions: [at(1, 1, 2, 2, 'Study Buddy note: this note allows that the earth may have lain waste "for ages" before the six days. Study Buddy holds to a creation in six ordinary days (Exodus 20:11).'), COMMA],
  },
  barnes: {
    optIn: true,
    caution: `${KJV_CAUTION} Its notes on Genesis 1 allow that the earth may have existed for "myriads of ages" before the six days.`,
    verseCautions: [at(1, 1, 1, 2, 'Study Buddy note: these notes allow for long geological ages before the six days. Study Buddy holds to a creation in six ordinary days (Exodus 20:11).'), COMMA],
  },
  clarke: { caution: KJV_CAUTION, verseCautions: [COMMA], optIn: true },
  bullinger: {
    caution: `${KJV_CAUTION} Some appendixes (on Genesis 1:2 and on "the foundation of the world") also teach the "gap theory", a ruined earlier world between Genesis 1:1 and 1:2. Study Buddy holds to a creation in six ordinary days (Exodus 20:11).`,
    verseCautions: [],
  },
  wesley: { caution: "In the New Testament, Wesley's notes quote his own revised wording of the text in places, so a heading may not match the KJV word for word. Study Buddy follows the King James Bible.", verseCautions: [] },
};
export const SOURCES: SourceDef[] = [
  { id: 'scofield', name: 'Scofield Reference Notes (1917)', short: 'Scofield', description: "C. I. Scofield's notes on key words and doctrines, from the 1917 edition.", author: 'C. I. Scofield', work: 'The Scofield Reference Bible, 1917 edition', kind: 'commentary', origin: { name: 'CrossWire SWORD module Scofield', url: 'https://www.crosswire.org/sword/modules/ModInfo.jsp?modName=Scofield' }, entries: () => swordEntries('notes-scofield', 'osis') },
  { id: 'tsk', name: 'Treasury of Scripture Knowledge', short: 'Treasury', description: 'Cross references for every verse, word by word, with notes.', author: 'R. A. Torrey and others (from Canne, Browne and Blayney)', work: 'The Treasury of Scripture Knowledge, about 1880', kind: 'cross-references', origin: { name: 'MySword', url: 'https://mysword-bible.info/download-mysword/commentaries' }, entries: () => myswordEntries(src('notes-tsk').file).map((r) => ({ ...r, raw: repairTreasury(r.raw) })) },
  { id: 'gill', name: "John Gill's Exposition", short: 'Gill', description: 'A verse-by-verse exposition of the whole Bible (1746-1766), with Jewish sources.', author: 'John Gill', work: 'Exposition of the Entire Bible, 1746-1766', kind: 'commentary', origin: { name: 'MySword (theWord edition)', url: 'https://mysword-bible.info/download-mysword/commentaries' }, entries: () => myswordEntries(src('notes-gill').file) },
  { id: 'mhcc', name: "Matthew Henry's Concise Commentary", short: 'Henry', description: "The concise edition of Matthew Henry's commentary, passage by passage.", author: 'Matthew Henry', work: 'Concise Commentary on the Whole Bible (abridged from his Exposition, 1706-1721)', kind: 'commentary', origin: { name: 'CrossWire SWORD module MHCC', url: 'https://www.crosswire.org/sword/modules/ModInfo.jsp?modName=MHCC' }, entries: henryEntries },
  { id: 'mhc', name: "Matthew Henry's Complete Commentary", short: 'Henry (complete)', description: "Matthew Henry's full exposition, passage by passage: much longer than the concise edition.", author: 'Matthew Henry', work: 'An Exposition of the Old and New Testaments, 1708-1714 (completed by other ministers after his death)', kind: 'commentary', entries: () => swordEntries('notes-mhc', 'osis').map((r) => ({ ...r, raw: repairMhc(r.raw, r.s, r.e) })) },
  { id: 'jfb', name: 'Jamieson-Fausset-Brown Commentary', short: 'JFB', description: 'A careful, conservative verse-by-verse commentary on the whole Bible (1871).', author: 'Robert Jamieson, A. R. Fausset and David Brown', work: 'Commentary Critical and Explanatory on the Whole Bible, 1871', kind: 'commentary', entries: () => myswordEntries(src('notes-jfb').file) },
  { id: 'barnes', name: "Barnes' Notes on the Bible", short: 'Barnes', description: 'Plain verse-by-verse notes on the whole Bible, written for Sunday school teachers.', author: 'Albert Barnes', work: 'Notes on the Bible, 1832-1872', kind: 'commentary', entries: () => myswordEntries(src('notes-barnes').file) },
  { id: 'clarke', name: "Adam Clarke's Commentary", short: 'Clarke', description: 'Detailed notes on the whole Bible, with the Hebrew and Greek.', author: 'Adam Clarke', work: 'The Holy Bible with a Commentary and Critical Notes, 1810-1825', kind: 'commentary', entries: () => myswordEntries(src('notes-clarke').file) },
  { id: 'wesley', name: "John Wesley's Notes", short: 'Wesley', description: 'Short explanatory notes on the whole Bible.', author: 'John Wesley', work: 'Explanatory Notes upon the Old and New Testaments, 1755-1766', kind: 'commentary', entries: () => swordEntries('notes-wesley', 'osis') },
  { id: 'tdavid', name: "Spurgeon's Treasury of David", short: 'Treasury of David', description: "C. H. Spurgeon's exposition of the Psalms, psalm by psalm.", author: 'C. H. Spurgeon', work: 'The Treasury of David, 1869-1885', kind: 'commentary', coverage: 'Psalms only', entries: tdavidEntries },
  { id: 'genekim', name: "Dr. Gene Kim's Verse-by-Verse Commentary", short: 'Gene Kim', description: 'Written-up sermons from his verse-by-verse teaching, each with a link to the sermon video.', author: 'Dr. Gene Kim', work: 'Verse-by-verse commentary, Real Bible Believers (Bible Baptist Church, San Jose), 2020 onwards', kind: 'teaching', coverage: 'Genesis 1-2, Galatians 5, Ephesians and Revelation', entries: geneKimEntries },
  { id: 'ryle', name: "J. C. Ryle's Expository Thoughts on Matthew", short: 'Ryle', description: 'Plain, warm thoughts for family reading, passage by passage through Matthew.', author: 'J. C. Ryle', work: 'Expository Thoughts on the Gospels: St. Matthew, 1856', kind: 'commentary', coverage: 'Matthew only', entries: ryleEntries },
  { id: 'spurgeon', name: "Spurgeon's Sermons (links)", short: 'Spurgeon sermons', description: 'His printed sermons, each listed on the verse it preaches on, with a link to read it in full.', author: 'C. H. Spurgeon', work: 'The New Park Street Pulpit and The Metropolitan Tabernacle Pulpit, 1855-1917', kind: 'links', linksOnly: true, linkLabel: 'Read the sermon on', entries: spurgeonEntries },
  { id: 'larkin', name: "Clarence Larkin's Books and Charts", short: 'Larkin', description: 'His books with the famous dispensational charts: scans of the printed books (PDF) to read beside the Bible.', author: 'Clarence Larkin', work: 'Dispensational Truth (1920), The Book of Revelation (1919) and The Book of Daniel (1929)', kind: 'books', documents: ['doc-larkin-dt', 'doc-larkin-rev', 'doc-larkin-dan'], entries: () => [] },
  { id: 'bullinger', name: "E. W. Bullinger's Companion Bible Appendixes", short: 'Bullinger', description: 'The 198 appendixes of The Companion Bible, with their charts and tables: a scan of the printed pages (PDF).', author: 'E. W. Bullinger', work: 'The Companion Bible, Appendixes 1-198, 1909-1922', kind: 'books', documents: ['doc-bullinger-appendixes'], entries: () => [] },
  { id: 'hovind', name: "Dr. Kent Hovind's Creation Seminars (links)", short: 'Hovind', description: 'Where to watch the creation seminar that covers a passage, and his seminar notebook (PDF) to read. The videos are not in the app.', author: 'Dr. Kent Hovind', work: 'Creation Seminar Series, 2003', kind: 'links', coverage: '15 passages from his seven creation seminars', linksOnly: true, documents: ['doc-hovind-notebook'], entries: hovindEntries },
  { id: 'ruckman', name: 'Dr. Peter S. Ruckman · Study Buddy notes and links', short: 'Ruckman', description: 'Original notes with links to the page or video moment. Only the notes and index work offline.', author: 'Dr. Peter S. Ruckman', work: 'Bible Believers’ Bulletin and recorded teaching', kind: 'links', linksOnly: true, coverage: 'selected KJV passages',
    entries: () => compileRuckman(JSON.parse(readFileSync(join(cache, src('notes-ruckman').file), 'utf8'))) },
];

export function convert(r: Raw): Converted {
  const b = Math.floor(r.s / 1_000_000), c = Math.floor(r.s / 1000) % 1000;
  if (r.kind === 'made') return { body: r.made!, linked: r.made!.flat().filter(run => Array.isArray(run) && run[0] === 3).length, unresolved: [] };
  if (r.kind === 'post') return fromPostHtml(r.raw);
  if (r.kind === 'text') return fromPlain(r.raw);
  return r.kind === 'osis' ? fromOsis(r.raw) : r.kind === 'thml' ? fromThml(r.raw, b, c) : fromHtml(r.raw);
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  rmSync(join(out, 'notes'), { recursive: true, force: true });
  const manifest: NotesSource[] = [];
  for (const def of SOURCES) {
    // A source made only of whole books has no file of its own: its credit and licence are its books'.
    const s = sources.find((x) => x.id === `notes-${def.id}`) ?? { id: def.id, file: '', url: '', credit: (def.documents ?? []).map((d) => src(d).credit.split('. A scan')[0] + '.').join(' '), license: [...new Set((def.documents ?? []).map((d) => src(d).license))].join(' '), originName: src(def.documents![0]).originName, originUrl: 'https://archive.org' };
    const result = def.entries();
    const { entries: raws, readingIndex } = Array.isArray(result) ? { entries: result, readingIndex: undefined } : result;
    const byBook = new Map<string, NoteEntry[]>();
    let linked = 0, garbled = 0;
    const unresolved: string[] = [];
    for (const r of raws) {
      const conv = convert(r);
      // Nothing lost, nothing added: the note's letters must equal the source's with the tags removed.
      const a = bodyText(conv.body).replace(/\s+/g, ''), b = r.kind === 'made' ? a : stripTags(r.raw).replace(/\s+/g, '');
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
      list.push(r.a ? { s: r.s, e: r.e, b: conv.body, a: r.a } : { s: r.s, e: r.e, b: conv.body });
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
    for (const book of def.kind === 'books' ? [] : BOOKS) {
      const entries = (byBook.get(book.id) ?? []).sort((x, y) => x.s - y.s || x.e - y.e);
      const doc: NotesBook = { format: 1, source: def.id, book: book.id, entries };
      const gz = gzipSync(Buffer.from(JSON.stringify(doc)), { level: 9 });
      writeFileSync(join(out, 'notes', def.id, `${book.id}.json.gz`), gz);
      books[book.id] = { bytes: gz.length, sha256: createHash('sha256').update(gz).digest('hex'), entries: entries.length };
      total += gz.length;
      count += entries.length;
    }
    // Whole documents go beside the notes exactly as downloaded (their checksum was checked by the fetch).
    const documents: NotesDocument[] = [];
    for (const docId of def.documents ?? []) {
      const d = src(docId);
      const bytes = readFileSync(join(cache, d.file));
      if (!d.originName || !d.originUrl) fail(`${docId}: no origin given`);
      writeFileSync(join(out, 'notes', def.id, d.file), bytes);
      if (!d.title) fail(`${docId}: no title given`);
      documents.push({ name: d.file, title: d.title!, type: d.file.endsWith('.pdf') ? 'application/pdf' : 'application/octet-stream', bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex'), credit: d.credit, license: d.license, origin: { name: d.originName!, url: d.originUrl! } });
      console.log(`  with ${d.file}, ${(bytes.length / 1024 / 1024).toFixed(1)} MB, unedited`);
    }
    const from = def.origin ?? (s.originName && s.originUrl ? { name: s.originName, url: s.originUrl } : null);
    if (!from) fail(`${def.id}: no origin (where the copy came from) given`);
    manifest.push({
      id: def.id, name: def.name, short: def.short, description: def.description, credit: s.credit, license: s.license,
      author: def.author, work: def.work, kind: def.kind, origin: from,
      ...(readingIndex ? { readingIndex } : {}),
      ...(CAUTIONS[def.id] ? { caution: CAUTIONS[def.id].caution, ...(CAUTIONS[def.id].optIn ? { optIn: true } : {}), ...(CAUTIONS[def.id].verseCautions.length ? { verseCautions: CAUTIONS[def.id].verseCautions } : {}) } : {}),
      ...(s.licenseUrl ? { licenseUrl: s.licenseUrl } : {}), ...(def.coverage ? { coverage: def.coverage } : {}), ...(def.linksOnly ? { linksOnly: true } : {}), ...(def.linkLabel ? { linkLabel: def.linkLabel } : {}), ...(documents.length ? { documents } : {}),
      books, bytes: total,
    });
    console.log(`${def.name}: ${count} notes, ${linked} references linked, ${unresolved.length} left as text, ${(total / 1024 / 1024).toFixed(2)} MB`);
    if (unresolved.length) console.log(`  examples left as text: ${[...new Set(unresolved)].slice(0, 8).join(' | ')}`);
    const missing = BOOKS.filter((b) => !byBook.get(b.id)?.length).map((b) => b.id);
    // A list of links (Spurgeon's sermons) covers the books it covers: no sermon of his is on 2 John.
    if (missing.length && !def.coverage && def.kind !== 'books' && def.kind !== 'links') fail(`${def.id}: no notes at all for ${missing.join(', ')}`);
    if (def.id === 'mhc') console.log(`  repaired: ${mhcRepairs.length} verse numbers that were marked up as references, left as text`);
    if (def.id === 'ryle') console.log(`  ${ryleReport.sections} passages of Matthew`);
    if (def.id === 'spurgeon') {
      console.log(`  ${spurgeonReport.sermons} sermons; ${spurgeonReport.noText.length} have no text marked in CCEL's copy and are not listed${spurgeonReport.noText.length ? ` (e.g. ${spurgeonReport.noText.slice(0, 3).join('; ')})` : ''}`);
      if (spurgeonReport.samePage.length) console.log(`  left out because CCEL gives them the same page: ${spurgeonReport.samePage.join(', ')}`);
      if (spurgeonReport.wrongVerse.length) console.log(`  ${spurgeonReport.wrongVerse.length} left out because the verse CCEL marks does not hold the text printed above the sermon: ${spurgeonReport.wrongVerse.join('; ')}`);
      if (spurgeonReport.unread.length) console.log(`  ${spurgeonReport.unread.length} texts marked with a verse that does not exist in CCEL's copy, left out: ${spurgeonReport.unread.join('; ')}`);
    }
    if (def.id === 'tdavid') console.log(`  ${tdavidReport.psalms} psalms split into ${tdavidReport.parts} verse parts${tdavidReport.kept.length ? `; kept with the introduction: ${tdavidReport.kept.join('; ')}` : ''}`);
    if (def.id === 'genekim') {
      console.log(`  ${kimReport.posts} posts: ${kimReport.placedByTitle} on the passage their title names, ${kimReport.introductions.length} as introductions`);
      if (kimReport.otherChannel.length) console.log(`  video on another channel: ${kimReport.otherChannel.join('; ')}`);
    }
  }
  writeFileSync(join(out, 'notes.json'), JSON.stringify({ generated: new Date().toISOString(), sources: manifest }, null, 2));
  console.log('Done.');
}
