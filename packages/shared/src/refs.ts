import { BOOKS, bookByNumber, findBook, type Book } from './books';
import { VERSE_COUNTS } from './versecounts';

/**
 * A verse id is one whole number: book * 1_000_000 + chapter * 1_000 + verse.
 * John 3:16 is 43003016. A passage is a start id and an end id (inclusive).
 */
export const vid = (book: number, chapter: number, verse: number) => book * 1_000_000 + chapter * 1_000 + verse;
export const vBook = (id: number) => Math.floor(id / 1_000_000);
export const vChapter = (id: number) => Math.floor(id / 1_000) % 1_000;
export const vVerse = (id: number) => id % 1_000;

export interface Passage {
  start: number;
  end: number;
}

export function verseCount(book: number, chapter: number): number {
  return VERSE_COUNTS[book - 1]?.[chapter - 1] ?? 0;
}

export function chapterCount(book: number): number {
  return VERSE_COUNTS[book - 1]?.length ?? 0;
}

export function isValidVerse(id: number): boolean {
  const b = vBook(id), c = vChapter(id), v = vVerse(id);
  return b >= 1 && b <= 66 && c >= 1 && c <= chapterCount(b) && v >= 1 && v <= verseCount(b, c);
}

/** Step to the next or previous verse id, crossing chapters and books. Returns 0 past either end. */
export function stepVerse(id: number, dir: 1 | -1): number {
  let b = vBook(id), c = vChapter(id), v = vVerse(id) + dir;
  if (v < 1) {
    c -= 1;
    if (c < 1) {
      b -= 1;
      if (b < 1) return 0;
      c = chapterCount(b);
    }
    v = verseCount(b, c);
  } else if (v > verseCount(b, c)) {
    c += 1;
    v = 1;
    if (c > chapterCount(b)) {
      b += 1;
      c = 1;
      if (b > 66) return 0;
    }
  }
  return vid(b, c, v);
}

/** Every verse id in a passage, in order. */
export function versesIn(p: Passage): number[] {
  const out: number[] = [];
  let id = p.start;
  let guard = 0;
  while (id && id <= p.end && guard++ < 40000) {
    out.push(id);
    id = stepVerse(id, 1);
  }
  return out;
}

const RANGE_SEP = /\s*(?:-|–|—|\bto\b|\bthrough\b)\s*/i;

interface Point {
  c: number;
  v?: number;
}

function parsePoint(s: string): Point | null {
  const m = s.trim().match(/^(\d{1,3})(?:\s*[:.]\s*(\d{1,3})|\s+(\d{1,3}))?$/);
  if (!m) return null;
  const c = Number(m[1]);
  const v = m[2] ?? m[3];
  return v ? { c, v: Number(v) } : { c };
}

/**
 * Parse one reference such as "John 3:16", "jn 3 16", "1 John 1:5-2:2", "Genesis 1 to 2", "Psalm 23".
 * A bare chapter means the whole chapter. Returns null for anything that does not exist in the KJV.
 */
export function parseRef(input: string, defaultBook?: Book): Passage | null {
  const s = input.trim().replace(/\s+/g, ' ');
  if (!s) return null;
  // Split the book part from the numeric part: the book is everything up to the first digit that follows a letter.
  const m = s.match(/^((?:[1-3]\s*)?[A-Za-z][A-Za-z .]*?)\s*(\d.*)?$/);
  let book: Book | undefined;
  let rest = '';
  if (m && /[A-Za-z]/.test(m[1])) {
    book = findBook(m[1]);
    rest = (m[2] ?? '').trim();
  } else if (defaultBook) {
    book = defaultBook;
    rest = s;
  }
  if (!book) return null;
  if (!rest) {
    // A book on its own: the whole book.
    const last = chapterCount(book.n);
    return { start: vid(book.n, 1, 1), end: vid(book.n, last, verseCount(book.n, last)) };
  }
  // In a one-chapter book, "Jude 3" and "Philemon 15-16" name verses.
  if (chapterCount(book.n) === 1 && !/[:.\s]/.test(rest.replace(RANGE_SEP, '-'))) rest = rest.split(RANGE_SEP).map((x) => `1:${x}`).join('-');
  const parts = rest.split(RANGE_SEP);
  if (parts.length > 2) return null;
  const a = parsePoint(parts[0]);
  if (!a) return null;
  let b: Point | null = null;
  if (parts.length === 2) {
    const raw = parts[1].trim();
    if (/^\d{1,3}$/.test(raw)) {
      // "3:16-18" means verses; "1-2" means chapters.
      b = a.v !== undefined ? { c: a.c, v: Number(raw) } : { c: Number(raw) };
    } else {
      b = parsePoint(raw);
    }
    if (!b) return null;
  }
  const n = book.n;
  if (a.c < 1 || a.c > chapterCount(n)) return null;
  const start = vid(n, a.c, a.v ?? 1);
  let end: number;
  if (!b) {
    end = a.v !== undefined ? start : vid(n, a.c, verseCount(n, a.c));
  } else {
    if (b.c < 1 || b.c > chapterCount(n)) return null;
    end = b.v !== undefined ? vid(n, b.c, b.v) : vid(n, b.c, verseCount(n, b.c));
  }
  if (!isValidVerse(start) || !isValidVerse(end) || end < start) return null;
  return { start, end };
}

/** Parse a list such as "Zechariah 9:9; 12:10" or "Romans 3:23, 6:23". Later items may omit the book. */
export function parseRefList(input: string): Passage[] {
  const out: Passage[] = [];
  let lastBook: Book | undefined;
  let lastChapter: number | undefined;
  for (const piece of input.split(/\s*(?:;|,|\band\b)\s*/i)) {
    if (!piece.trim()) continue;
    // "Romans 1:24, 26" and "Daniel 7:18 and 27": after a verse, a bare number is another verse in the same chapter.
    const bare = lastBook && lastChapter !== undefined && /^\d{1,3}(?:\s*-\s*\d{1,3})?$/.test(piece.trim());
    const p = parseRef(bare ? `${lastChapter}:${piece.trim()}` : piece, lastBook);
    if (!p) return [];
    lastBook = bookByNumber(vBook(p.start));
    lastChapter = /:\s*\d|\d\s+\d/.test(piece) || bare ? vChapter(p.end) : undefined;
    out.push(p);
  }
  return out;
}

export function formatVerse(id: number, style: 'name' | 'short' = 'name'): string {
  const b = bookByNumber(vBook(id));
  if (!b) return '';
  return `${style === 'short' ? b.short : b.name} ${vChapter(id)}:${vVerse(id)}`;
}

/** Format a passage the way people write it: "John 3:16", "John 3:16-18", "John 3", "Genesis 1-2", "1 John 1:5-2:2". */
export function formatPassage(p: Passage, style: 'name' | 'short' = 'name'): string {
  const b = bookByNumber(vBook(p.start));
  if (!b) return '';
  const bn = style === 'short' ? b.short : b.name;
  const c1 = vChapter(p.start), v1 = vVerse(p.start);
  const c2 = vChapter(p.end), v2 = vVerse(p.end);
  if (vBook(p.end) !== b.n) {
    const b2 = bookByNumber(vBook(p.end))!;
    return `${bn} ${c1}:${v1} - ${b2.name} ${c2}:${v2}`;
  }
  const wholeStart = v1 === 1;
  const wholeEnd = v2 === verseCount(b.n, c2);
  if (wholeStart && wholeEnd) {
    if (c1 === 1 && c2 === chapterCount(b.n) && c2 > 1) return bn;
    return c1 === c2 ? `${bn} ${c1}` : `${bn} ${c1}-${c2}`;
  }
  if (c1 === c2) return v1 === v2 ? `${bn} ${c1}:${v1}` : `${bn} ${c1}:${v1}-${v2}`;
  return `${bn} ${c1}:${v1}-${c2}:${v2}`;
}

// A reader selection belongs to one chapter. A gap must stay visible in a quotation.
export function selectedPassages(verses: number[]): Passage[] {
  const runs: Passage[] = [];
  for (const id of [...new Set(verses)].sort((a, b) => a - b)) {
    const last = runs.at(-1);
    if (last && last.end + 1 === id) last.end = id;
    else runs.push({ start: id, end: id });
  }
  return runs;
}

export function formatSelection(verses: number[]): string {
  return selectedPassages(verses).map((run, i) => i === 0
    ? formatPassage(run)
    : vVerse(run.start) + (run.end === run.start ? '' : '-' + vVerse(run.end))).join(', ');
}

/** Older notes store a continuous range. Only a selection with gaps needs an explicit list. */
export interface NoteRange { v: number; end?: number; verses?: number[] }

export function notePassages(n: NoteRange): Passage[] {
  return n.verses?.length ? selectedPassages(n.verses) : [{ start: n.v, end: n.end ?? n.v }];
}

export function noteReference(n: NoteRange): string {
  return n.verses?.length ? formatSelection(n.verses) : formatPassage({ start: n.v, end: n.end ?? n.v });
}

export function noteOverlaps(n: NoteRange, start: number, end = start): boolean {
  return n.verses?.length ? n.verses.some(v => start <= v && v <= end) : n.v <= end && (n.end ?? n.v) >= start;
}

/** Find every Bible reference inside free text, for linking and for checking AI replies. */
export function findRefs(text: string): { index: number; length: number; text: string; passage: Passage | null }[] {
  const names = BOOKS.flatMap((b) => [b.name, b.short, ...b.aliases.filter((a) => a.length > 2)])
    .map((n) => n.replace(/^([1-3])\s*/, '$1\\s*').replace(/\s+/g, '\\s+'))
    .sort((a, b) => b.length - a.length);
  const re = new RegExp(
    `\\b((?:${names.join('|')})\\.?\\s+\\d{1,3}(?:\\s*:\\s*\\d{1,3})?(?:\\s*[-–]\\s*\\d{1,3}(?:\\s*:\\s*\\d{1,3})?)?)`,
    'gi',
  );
  const out: { index: number; length: number; text: string; passage: Passage | null }[] = [];
  for (const m of text.matchAll(re)) {
    out.push({ index: m.index ?? 0, length: m[0].length, text: m[0], passage: parseRef(m[0]) });
  }
  return out;
}

/** Keep an explicit verse 1. Only a chapter (verse 0) or whole chapters open at the heading. */
export function readerPath(target: number | Passage): string {
  const { start, end } = typeof target === 'number' ? { start: target, end: target } : target;
  const b = bookByNumber(vBook(start));
  if (!b) return '/read';
  const chapter = `/read/${b.slug}/${vChapter(start)}`;
  const verse = vVerse(start);
  const sameBook = b.n === vBook(end);
  if (!verse || (verse === 1 && sameBook && vVerse(end) === verseCount(b.n, vChapter(end)))) return chapter;
  const range = end > start && sameBook && vChapter(start) === vChapter(end);
  return `${chapter}/${verse}${range ? `?end=${vVerse(end)}` : ''}`;
}
