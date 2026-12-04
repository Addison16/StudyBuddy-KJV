// Turns the reference-note sources (OSIS and ThML from CrossWire, HTML from MySword) into the app's
// small, safe note format: paragraphs of plain, italic, bold and Bible-reference runs. Nothing is
// passed on as HTML, so a note can never inject markup into the app.
import { BOOKS, findBook, type Book } from '../shared/src/books';
import { VERSE_COUNTS } from '../shared/src/versecounts';
import type { NoteBody, NoteRun } from '../shared/src/types';

export const vid = (b: number, c: number, v: number) => b * 1_000_000 + c * 1_000 + v;
const verseCount = (b: number, c: number) => VERSE_COUNTS[b - 1]?.[c - 1] ?? 0;
export const validVerse = (b: number, c: number, v: number) => b >= 1 && b <= 66 && c >= 1 && v >= 1 && v <= verseCount(b, c);

// ---------------------------------------------------------------- building a note

const ITALIC = 1, BOLD = 2;
export class NoteBuilder {
  paras: NoteRun[][] = [];
  private cur: NoteRun[] = [];
  bold = 0;
  italic = 0;
  refs = { linked: 0, unresolved: [] as string[] };

  text(s: string) {
    s = s.replace(/\s+/g, ' ');
    if (!s) return;
    if (!this.cur.length) s = s.replace(/^ /, '');
    if (!s) return;
    const style = this.bold ? BOLD : this.italic ? ITALIC : 0;
    const last = this.cur[this.cur.length - 1];
    if (style === 0) {
      if (typeof last === 'string') this.cur[this.cur.length - 1] = last + s;
      else this.cur.push(s);
    } else if (Array.isArray(last) && last[0] === style) last[1] += s;
    else this.cur.push([style, s] as NoteRun);
  }

  /** A Bible reference. Unresolved references stay as plain text and are counted. */
  ref(display: string, span: [number, number] | null, raw = display) {
    if (!display.trim()) return;
    if (!span) {
      this.refs.unresolved.push(raw);
      return this.text(display);
    }
    this.refs.linked++;
    if (!this.cur.length) display = display.replace(/^\s+/, '');
    this.cur.push([3, display.replace(/\s+/g, ' '), span[0], span[1]]);
  }

  /** A "see" link to another article of the same dictionary (Bible dictionaries only, never in notes). */
  term(display: string, key: string) {
    if (!display.trim()) return;
    if (!this.cur.length) display = display.replace(/^\s+/, '');
    this.cur.push([4, display.replace(/\s+/g, ' '), key] as unknown as NoteRun);
  }

  br() {
    // Trim the paragraph's edges and keep it if anything is left.
    const p = this.cur;
    while (p.length && typeof p[p.length - 1] === 'string' && !(p[p.length - 1] as string).trim()) p.pop();
    if (p.length) {
      const l = p.length - 1;
      if (typeof p[l] === 'string') p[l] = (p[l] as string).replace(/\s+$/, '');
      else if (p[l][0] !== 3) (p[l] as [number, string])[1] = (p[l] as [number, string])[1].replace(/\s+$/, '');
      this.paras.push(p);
    }
    this.cur = [];
  }

  done(): NoteBody {
    this.br();
    return this.paras;
  }
}

export const runText = (r: NoteRun) => (typeof r === 'string' ? r : r[1]);
export const bodyText = (b: NoteBody) => b.map((p) => p.map(runText).join('')).join('\n');

// ---------------------------------------------------------------- markup

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
export const decode = (s: string) =>
  s.replace(/&(#x?[0-9a-f]+|\w+);/gi, (m, e: string) =>
    e[0] === '#' ? String.fromCodePoint(e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : ENTITIES[e.toLowerCase()] ?? m,
  );

export interface Tag { close: boolean; name: string; attrs: Record<string, string>; selfClose: boolean }
export function* tokens(src: string): Generator<Tag | string> {
  for (const m of src.matchAll(/<(\/?)([a-zA-Z][\w:-]*)((?:\s+[\w:-]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?)*)\s*(\/?)>|<!--.*?-->|([^<]+|<)/gs)) {
    if (m[5] !== undefined) yield decode(m[5]);
    else if (m[2]) {
      const attrs: Record<string, string> = {};
      for (const a of (m[3] ?? '').matchAll(/([\w:-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g)) attrs[a[1].toLowerCase()] = decode(a[2] ?? a[3] ?? a[4] ?? '');
      yield { close: m[1] === '/', name: m[2].toLowerCase(), attrs, selfClose: m[4] === '/' };
    }
  }
}

/** The text a reader sees, with the tags simply removed: used to check that conversion lost nothing. */
export const stripTags = (src: string) => decode(src.replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();

// ---------------------------------------------------------------- references

// Abbreviations used by the Treasury and by OSIS references, beyond what the app's own book finder knows.
const ABBR: Record<string, string> = {
  ge: 'GEN', ex: 'EXO', le: 'LEV', nu: 'NUM', de: 'DEU', jos: 'JOS', jud: 'JDG', jdg: 'JDG', ru: 'RUT', '1sa': '1SA', '2sa': '2SA',
  '1ki': '1KI', '2ki': '2KI', '1ch': '1CH', '2ch': '2CH', ezr: 'EZR', ne: 'NEH', es: 'EST', job: 'JOB', ps: 'PSA', pr: 'PRO',
  ec: 'ECC', so: 'SNG', song: 'SNG', isa: 'ISA', jer: 'JER', la: 'LAM', eze: 'EZK', ezek: 'EZK', da: 'DAN', ho: 'HOS', joe: 'JOL',
  am: 'AMO', ob: 'OBA', jon: 'JON', mic: 'MIC', na: 'NAM', hab: 'HAB', zep: 'ZEP', hag: 'HAG', zec: 'ZEC', mal: 'MAL',
  mt: 'MAT', matt: 'MAT', mr: 'MRK', mark: 'MRK', lu: 'LUK', luke: 'LUK', joh: 'JHN', john: 'JHN', ac: 'ACT', acts: 'ACT', ro: 'ROM', rom: 'ROM',
  '1co': '1CO', '2co': '2CO', '1cor': '1CO', '2cor': '2CO', ga: 'GAL', gal: 'GAL', eph: 'EPH', php: 'PHP', phil: 'PHP', col: 'COL',
  '1th': '1TH', '2th': '2TH', '1thess': '1TH', '2thess': '2TH', '1ti': '1TI', '2ti': '2TI', '1tim': '1TI', '2tim': '2TI', tit: 'TIT', titus: 'TIT',
  phm: 'PHM', phlm: 'PHM', heb: 'HEB', jas: 'JAS', '1pe': '1PE', '2pe': '2PE', '1pet': '1PE', '2pet': '2PE', '1jo': '1JN', '2jo': '2JN', '3jo': '3JN',
  '1john': '1JN', '2john': '2JN', '3john': '3JN', jude: 'JUD', re: 'REV', rev: 'REV', gen: 'GEN', exod: 'EXO', lev: 'LEV', num: 'NUM', deut: 'DEU',
  josh: 'JOS', judg: 'JDG', ruth: 'RUT', '1sam': '1SA', '2sam': '2SA', '1kgs': '1KI', '2kgs': '2KI', '1chr': '1CH', '2chr': '2CH', neh: 'NEH', esth: 'EST',
  prov: 'PRO', eccl: 'ECC', lam: 'LAM', dan: 'DAN', hos: 'HOS', joel: 'JOL', amos: 'AMO', obad: 'OBA', jonah: 'JON', nah: 'NAM', zeph: 'ZEP',
  zech: 'ZEC', psa: 'PSA', 'song of solomon': 'SNG',
};
export function bookOf(name: string): Book | undefined {
  const k = name.toLowerCase().replace(/[\s.]/g, '');
  const id = ABBR[k];
  if (id) return BOOKS.find((b) => b.id === id);
  // Never guess from a short word: "Gr" (Greek) or "Sept" must not become a book.
  return k.length >= 3 || /^[1-3]/.test(k) ? findBook(name) : undefined;
}

/** "ge 1", "mr 2:22", "1John.5.20", "Jer.1.4-Jer.1.10", "Scofield:Ro 5:12", "isa 7:14-16". The first reference wins. */
export function parseOsisRef(ref: string): [number, number] | null {
  const first = ref.replace(/^\w+:/, '').trim().split(/\s+(?=(?:[1-3]\s?)?[A-Za-z])/)[0];
  const m = first.match(/^((?:[1-3]\s?)?[A-Za-z]+)[\s.]+(\d+)(?:[:.](\d+))?(?:-(?:(?:[1-3]\s?)?[A-Za-z]+[\s.]+)?(\d+)(?:[:.](\d+))?)?$/);
  if (!m) return null;
  const book = bookOf(m[1]);
  if (!book) return null;
  const c = Number(m[2]);
  const v = m[3] ? Number(m[3]) : 1;
  if (!validVerse(book.n, c, v)) return null;
  let e = m[3] ? vid(book.n, c, v) : vid(book.n, c, verseCount(book.n, c));
  if (m[4]) {
    const [c2, v2] = m[5] ? [Number(m[4]), Number(m[5])] : m[3] ? [c, Number(m[4])] : [Number(m[4]), verseCount(book.n, Number(m[4]))];
    if (validVerse(book.n, c2, v2) && vid(book.n, c2, v2) >= vid(book.n, c, v)) e = vid(book.n, c2, v2);
  }
  return [vid(book.n, c, v), e];
}

/** MySword links: "#b18.38.6", "#b47.5.19-47.5.21", "#b1.3.0" (a whole chapter), "#c1.2.3" (a link to another commentary entry). */
export function parseMySwordHref(href: string): [number, number] | null {
  const m = href.match(/^#[bc](\d+)\.(\d+)\.(\d+)(?:-(\d+)\.(\d+)\.(\d+))?/);
  if (!m) return null;
  const [b, c, v] = [1, 2, 3].map((i) => Number(m[i]));
  // Verse 0 is a link to a whole chapter ("#b1.3.0", Genesis 3).
  if (v === 0 && !m[4]) return validVerse(b, c, 1) ? [vid(b, c, 1), vid(b, c, verseCount(b, c))] : null;
  if (!validVerse(b, c, v)) return null;
  let e = vid(b, c, v);
  if (m[4] && validVerse(Number(m[4]), Number(m[5]), Number(m[6]))) e = Math.max(e, vid(Number(m[4]), Number(m[5]), Number(m[6])));
  return [vid(b, c, v), e];
}

/**
 * A Treasury reference list such as "1:14,18; Ge 22:12; Mr 12:6; Ro 5:10; 8:32" or "15; Mt 9:13", read in
 * the context of the verse it annotates. A bare number is a verse of the current chapter; "c:v" moves the
 * chapter; a book name moves the book. Each reference is linked; everything else stays as text.
 */
export function treasuryList(nb: NoteBuilder, list: string, ctxBook: number, ctxChapter: number): { book: number; chapter: number } {
  let book = ctxBook, chapter = ctxChapter, bookOnly = false;
  const re = /((?:[1-3]\s?)?[A-Z][a-z]+)\.?(?=\s+\d)|(\d+)(?::(\d+))?(?:\s*[-–]\s*(\d+)(?::(\d+))?)?|([^\dA-Z]+|[A-Z][a-z]*\.?|\d)/g;
  for (const m of list.matchAll(re)) {
    if (m[1]) {
      const b = bookOf(m[1]);
      if (b) {
        book = b.n;
        chapter = 0;
        bookOnly = true;
        nb.text(m[0]);
      } else nb.text(m[0]);
      continue;
    }
    if (m[2]) {
      let c: number, v: number, c2: number, v2: number;
      if (m[3]) {
        c = Number(m[2]); v = Number(m[3]);
        c2 = m[5] ? Number(m[4]) : c; v2 = m[5] ? Number(m[5]) : m[4] ? Number(m[4]) : v;
      } else if (bookOnly && !chapter) {
        // "Ps 23": a whole chapter, or a one-chapter book's verse ("Jude 3", "Ob 4").
        if (VERSE_COUNTS[book - 1]?.length === 1) { c = 1; v = Number(m[2]); c2 = 1; v2 = m[4] ? Number(m[4]) : v; }
        else { c = Number(m[2]); v = 1; c2 = m[4] ? Number(m[4]) : c; v2 = verseCount(book, c2); }
      } else {
        c = chapter || ctxChapter; v = Number(m[2]); c2 = c; v2 = m[4] ? Number(m[4]) : v;
      }
      chapter = c2;
      bookOnly = false;
      const ok = validVerse(book, c, v) && validVerse(book, c2, v2) && vid(book, c2, v2) >= vid(book, c, v);
      nb.ref(m[0], ok ? [vid(book, c, v), vid(book, c2, v2)] : null, `${BOOKS[book - 1]?.id} ${m[0]}`);
      continue;
    }
    nb.text(m[0]);
  }
  return { book, chapter };
}
