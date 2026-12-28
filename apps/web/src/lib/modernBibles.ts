import { useLiveQuery } from 'dexie-react-hooks';
import {
  BOOKS, ONLINE_EDITIONS, bookByNumber, editionChapter, findBook, formatSelection, normBookName,
  vBook, vChapter, verseCount, type Book, type Chapter, type OnlineId,
} from '@sb/shared';
import { userDb } from './db';

export function webReference(verse: number, selected: number[], whole: boolean) {
  const book = bookByNumber(vBook(verse))!;
  const chapter = vChapter(verse);
  if (whole) return book.chapters === 1 ? book.name : book.name + ' ' + chapter;
  return formatSelection(selected.length ? selected : [verse]);
}

export function gatewayUrl(reference: string, edition: OnlineId, beside: OnlineId | 'kjv' | '') {
  const code = (id: OnlineId | 'kjv') => id === 'kjv' ? 'KJV' : ONLINE_EDITIONS.find(e => e.id === id)!.gateway;
  const version = beside && beside !== edition ? code(beside) + ';' + code(edition) : code(edition);
  return 'https://www.biblegateway.com/passage/?' + new URLSearchParams({ search: reference, version });
}

export const catalogue = 'personal-bible:';
const prefix = (id: OnlineId) => 'personal-chapter:' + id + ':';
export const chapterKey = (id: OnlineId, book: Book, ch: number) => prefix(id) + book.id + ':' + ch;
export type PersonalInfo = { id: OnlineId; count: number; chapters: number; saved: number };

// Plain-text files are read as text, never decoded as markup or trusted as application objects.
export function parsePersonalBible(text: string) {
  const chapters = new Map<string, { book: Book; ch: number; lines: Map<number, string> }>();
  let count = 0;
  const number = (value: unknown) => typeof value === 'number' || (typeof value === 'string' && /^\d+$/.test(value)) ? Number(value) : NaN;
  function add(bookName: unknown, chapter: unknown, verse: unknown, words: unknown, row: number) {
    const name = typeof bookName === 'string' ? normBookName(bookName.trim()) : '';
    const book = BOOKS[number(bookName) - 1] ?? (name ? findBook(name) : undefined);
    const ch = number(chapter), n = number(verse);
    if (!book || (name && !/^\d+$/.test(name) && ![book.name, book.short, book.id, ...book.aliases].some(alias => normBookName(alias) === name))
        || !Number.isInteger(ch) || ch < 1 || ch > book.chapters || !Number.isInteger(n) || n < 1 || n > verseCount(book.n, ch)
        || typeof words !== 'string' || !words.trim() || words.length > 8000) {
      throw new Error('Check the book, chapter, verse number and text at row ' + row + '.');
    }
    const key = book.id + ':' + ch;
    if (!chapters.has(key)) chapters.set(key, { book, ch, lines: new Map() });
    const { lines } = chapters.get(key)!;
    if (lines.has(n)) throw new Error('Duplicate verse at row ' + row + '.');
    lines.set(n, words.trim());
    count++;
  }
  if (text.trimStart().startsWith('[')) {
    const data = JSON.parse(text);
    if (!Array.isArray(data)) throw new Error('Expected a list of verses.');
    data.forEach((r, i) => add(r?.book ?? r?.bookname, r?.chapter, r?.verse, r?.text, i + 1));
  } else {
    text.split(/\r?\n/).forEach((raw, i) => {
      const line = raw.trim();
      if (!line || line.startsWith('#') || /^book\tchapter\tverse\ttext$/i.test(line)) return;
      const m = /^(.+?)\s+(\d{1,3})[:\t](\d{1,3})\s+(.+)$/.exec(line);
      if (!m) throw new Error('Expected a reference and verse text on line ' + (i + 1) + '.');
      add(m[1], m[2], m[3], m[4], i + 1);
    });
  }
  if (!count) throw new Error('No verses found in this file.');
  return { count, chapters: Array.from(chapters.values(), ({ book, ch, lines }) =>
    ({ book, ch, value: editionChapter(book, ch, lines) })) };
}

export async function savePersonalBible(db: ReturnType<typeof userDb>, id: OnlineId, copy?: ReturnType<typeof parsePersonalBible>) {
  await db.transaction('rw', db.meta, async () => {
    await db.meta.where('key').startsWith(prefix(id)).delete();
    if (!copy) return db.meta.delete(catalogue + id);
    await db.meta.bulkPut(copy.chapters.map(({ book, ch, value }) => ({ key: chapterKey(id, book, ch), value })));
    const info: PersonalInfo = { id, count: copy.count, chapters: copy.chapters.length, saved: Date.now() };
    await db.meta.put({ key: catalogue + id, value: info });
  });
}

// Subscribe to just this chapter. An absent chapter in a personal copy must not
// silently trigger a network request or switch to another source.
export function usePersonalChapter(id?: OnlineId, book?: Book, ch?: number) {
  const db = userDb();
  const key = id && book && ch ? chapterKey(id, book, ch) : '';
  const result = useLiveQuery(async () => {
    if (!id || !key) return null;
    try {
      const personal = !!await db.meta.get(catalogue + id);
      const chapter = personal ? (await db.meta.get(key))?.value as Chapter | undefined : undefined;
      return { db, key, personal, chapter };
    } catch {
      return { db, key, personal: true, chapter: undefined };
    }
  }, [key, db]);
  return result?.db === db && result.key === key ? result : null;
}
