// Dr. Gene Kim's verse-by-verse commentary (Real Bible Believers), from the snapshot taken by
// snapshot-genekim.ts. Each post is one written-up sermon on a passage, which its title names
// ("Behemoth, Star Wars, Leviathan & Celestial Court (Revelation 12:7-10)"). The passage is read from the
// title; a post whose title names none goes with its book's introduction (or its chapter's, when the site
// files it under one chapter). Every note keeps its post's title, link, date, writer and video.
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { BOOKS } from '../shared/src/books';
import type { NoteOrigin } from '../shared/src/types';
import { NoteBuilder, bookOf, tokens, validVerse, vid, type Tag } from './notes-lib';
import type { GeneKimPost, GeneKimSnapshot } from './snapshot-genekim';

export function readSnapshot(file: string): GeneKimSnapshot {
  return JSON.parse(gunzipSync(readFileSync(file)).toString('utf8'));
}

/** A passage named in a post title: one or more [start, end] verse-id spans, each inside one chapter. */
export function titlePassage(title: string, fallbackBook?: number): { spans: [number, number][]; label: string } | null {
  // The passage is the last "Book c:v..." in the title (titles start with their own words). "Rev." and
  // "Eph." are the usual short forms; "Revelation 1:19 20" and "Ephesians 1: 15-17" occur too.
  const re = /((?:[1-3]\s?)?[A-Za-z]+)\.?\s*(\d+)\s*:\s*(\d+)[ab]?(?:\s*(?:[-–]|\s)\s*(?:(\d+)\s*:\s*)?(\d+)[ab]?)?((?:\s*,\s*\d+\s*:\s*\d+(?:\s*[-–]\s*\d+)?)*)/g;
  let last: RegExpMatchArray | null = null;
  for (const m of title.matchAll(re)) if (bookOf(m[1])) last = m;
  if (!last) return null;
  const book = bookOf(last[1]) ?? (fallbackBook ? BOOKS[fallbackBook - 1] : undefined);
  if (!book) return null;
  const spans: [number, number][] = [];
  const add = (c1: number, v1: number, c2: number, v2: number) => {
    // A passage that runs into the next chapter is stored as one span per chapter.
    for (let c = c1; c <= c2; c++) {
      const from = c === c1 ? v1 : 1;
      let to = c === c2 ? v2 : 0;
      if (!to) to = 999;
      while (to > from && !validVerse(book.n, c, to)) to--;
      if (!validVerse(book.n, c, from) || !validVerse(book.n, c, to)) return false;
      spans.push([vid(book.n, c, from), vid(book.n, c, to)]);
    }
    return true;
  };
  const c1 = Number(last[2]), v1 = Number(last[3]);
  const c2 = last[4] ? Number(last[4]) : c1, v2 = last[5] ? Number(last[5]) : v1;
  if (!add(c1, v1, c2, Math.max(v2, c2 === c1 ? v1 : v2))) return null;
  for (const more of (last[6] ?? '').matchAll(/(\d+)\s*:\s*(\d+)(?:\s*[-–]\s*(\d+))?/g)) {
    if (!add(Number(more[1]), Number(more[2]), Number(more[1]), Number(more[3] ?? more[2]))) return null;
  }
  const where = last[0].replace(/^[^\d]+/, '').replace(/\s*:\s*/g, ':').replace(/(\d)[ab]\b/g, '$1').replace(/(\d)\s+(?=\d)/g, '$1-').replace(/\s*[-–]\s*/g, '-').replace(/\s*,\s*/g, ', ').trim();
  return { spans, label: `${book.name} ${where}` };
}

/** The book (and chapter) the site files a post under: categories such as "revelation-12" or "ephesians". */
export function categoryPlace(categories: string[]): { book: number; chapter: number } | null {
  let best: { book: number; chapter: number } | null = null;
  for (const c of categories) {
    const m = c.match(/^([a-z0-9-]+?)(?:-(\d+))?$/);
    const b = m && BOOKS.find((x) => x.name.toLowerCase().replace(/ /g, '-') === m[1]);
    if (!b) continue;
    const chapter = m![2] ? Number(m![2]) : 0;
    if (!best || chapter > best.chapter) best = { book: b.n, chapter };
  }
  return best;
}

const BOOK_NAMES = BOOKS.map((b) => b.name).sort((a, b) => b.length - a.length).join('|').replace(/ /g, '\\s');
/** Bible references written in running text ("Revelation 13:5", "Psalm 74:14", "Eph. 2:8-9"), linked. */
export function textWithRefs(nb: NoteBuilder, s: string) {
  const re = new RegExp(`\\b((?:${BOOK_NAMES}|Psalm|Rev|Eph|Gen|Matt|Rom|Cor|Heb|Isa|Dan|Ezek|Gal|Col|Phil|Thess|Tim|Pet)\\.?)\\s+(\\d+):(\\d+)(?:\\s*[-–]\\s*(\\d+))?`, 'g');
  let at = 0;
  for (const m of s.matchAll(re)) {
    const prefix = s.slice(0, m.index).match(/([1-3])\s*$/);
    const bookName = (prefix ? prefix[1] + ' ' : '') + m[1].replace(/\.$/, '');
    const book = bookOf(bookName.replace(/^Psalm$/i, 'Psalms'));
    const start = m.index! - (prefix ? prefix[0].length : 0);
    if (!book) continue;
    const c = Number(m[2]), v = Number(m[3]), v2 = m[4] ? Number(m[4]) : v;
    if (!validVerse(book.n, c, v) || !validVerse(book.n, c, v2) || v2 < v) continue;
    nb.text(s.slice(at, start));
    nb.ref(s.slice(start, m.index! + m[0].length), [vid(book.n, c, v), vid(book.n, c, v2)]);
    at = m.index! + m[0].length;
  }
  nb.text(s.slice(at));
}

/** A WordPress post's HTML as a note: headings in bold, quotes and list items as their own paragraphs. */
export function fromPostHtml(raw: string) {
  const nb = new NoteBuilder();
  let skip = 0;
  for (const t of tokens(raw)) {
    if (typeof t === 'string') {
      if (!skip) textWithRefs(nb, t);
      continue;
    }
    const tag = t as Tag;
    switch (tag.name) {
      case 'script': case 'style': case 'figcaption':
        if (!tag.selfClose) skip += tag.close ? -1 : 1;
        break;
      case 'h1': case 'h2': case 'h3': case 'h4':
        nb.br();
        nb.bold += tag.close ? -1 : 1;
        break;
      case 'p': case 'br': case 'div': case 'blockquote': case 'li': case 'ul': case 'ol': case 'tr': case 'hr': case 'table':
        nb.br();
        break;
      case 'td': case 'th':
        if (!tag.close) nb.text(' ');
        break;
      case 'b': case 'strong':
        if (!tag.selfClose) nb.bold += tag.close ? -1 : 1;
        break;
      case 'i': case 'em':
        if (!tag.selfClose) nb.italic += tag.close ? -1 : 1;
        break;
      default:
        break; // a, span, sup, iframe and img carry no text of their own (the video is kept as a link)
    }
  }
  return { body: nb.done(), linked: nb.refs.linked, unresolved: nb.refs.unresolved };
}

/** Text the site shows that is not part of the teaching (none so far): removed before the letter check. */
export const stripSiteChrome = (html: string) => html.replace(/<(script|style)[^>]*>.*?<\/\1>/gs, '');

export function origin(p: GeneKimPost, passage?: string): NoteOrigin {
  const o: NoteOrigin = { t: p.title, u: p.link, d: p.date.slice(0, 10) };
  if (p.video) o.v = `https://www.youtube.com/watch?v=${p.video.id}`;
  // The site lists its admin account as "andrea"; only full names are shown as the writer.
  if (/\s/.test(p.writer.trim())) o.w = p.writer.trim();
  if (passage) o.p = passage;
  return o;
}

/** The channels Dr. Kim's ministry publishes on. A post whose video is on another channel is reported. */
export const KIM_CHANNELS = ['REAL Bible Believers', 'Bible Believers Videos'];
