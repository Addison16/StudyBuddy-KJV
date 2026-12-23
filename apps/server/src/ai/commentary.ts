import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { bookByNumber, formatVerse, vBook, type NotesBook } from '@sb/shared';
import { library } from '../library';

/** One reference-notes source on one verse, shortened for a question. */
export function commentaryAt(id: string, verse: number) {
  const source = library.notesSources().find(s => s.id === id && !s.linksOnly);
  const file = source && library.notesFile(id, bookByNumber(vBook(verse))!.id);
  if (!file || !source) return;
  const book: NotesBook = JSON.parse(gunzipSync(readFileSync(file)).toString());
  const entry = book.entries.find(n => n.s % 1000 !== 0 && n.s <= verse && n.e >= verse);
  if (!entry) return;
  const text = entry.b.map(p => p.map(r => typeof r === 'string' ? r : r[1]).join('')).join('\n');
  if (!text.trim()) return;
  return {
    title: source.author + ' · ' + source.work, location: entry.a?.p ?? formatVerse(verse),
    text: text.slice(0, 1100), origin: entry.a?.u ?? source.origin.name, caution: source.caution,
  };
}
