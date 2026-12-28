import { verseCount } from './refs';
import type { Book } from './books';
import type { Chapter } from './types';

export interface OnlineChapter {
  chapter: Chapter;
  credit: string;
  fumsToken?: string;
}

// Preserve the supplied verse numbers. A gap in the source must never shift the rest of the chapter.
export function editionChapter(book: Book, ch: number, lines: Map<number, string>): Chapter {
  const count = verseCount(book.n, ch);
  if (!count || !lines.size) throw new Error('No verses for this chapter.');
  for (const [n, text] of lines) {
    if (!Number.isInteger(n) || n < 1 || n > count || !text.trim()) {
      throw new Error('This chapter uses different verse numbering. Open the web edition to read it.');
    }
  }
  return { v: Array.from({ length: count }, (_, i) => {
    const text = lines.get(i + 1);
    return text ? { t: [text] } : { t: [], x: 'No text supplied for this verse number.' };
  }) };
}
