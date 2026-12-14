import { useLiveQuery } from 'dexie-react-hooks';
import { newId, vBook } from '@sb/shared';
import { userDb } from './db';
import { setPrefs } from './prefs';
import type { Excerpt, Preview } from './parseCommentary';

// Only the signed-in user's unsynced metadata store. Never enqueue uploads,
// create personal notes, or put the source name/selection in shared preferences.
const catalog = 'local-commentary:', choice = 'local-choice';
const bookKey = (id: string) => `local-book:${id}:`;
type Source = { id: string; title: string; author: string; count: number };
export function useLocalSources() {
  const db = userDb();
  const result = useLiveQuery(async () => {
    const rows = await db.meta.where('key').startsWith(catalog).toArray();
    const list = rows.map(r => r.value as Source);
    const id = (await db.meta.get(choice))?.value;
    return { list, current: list.find(s => s.id === id) };
  }, [db]);
  return result ?? { list: [], current: undefined };
}

export function useLocalEntries(id: string | undefined, verse: number) {
  const db = userDb();
  const key = id ? bookKey(id) + vBook(verse) : '';
  const result = useLiveQuery(async () => {
    const rows: Excerpt[] = key ? (await db.meta.get(key))?.value ?? [] : [];
    return { key, rows };
  }, [db, key]);
  return result?.key === key ? result.rows.filter(n => n.start <= verse && n.end >= verse) : undefined;
}

export async function selectSource(id: string) {
  const db = userDb();
  if (id.startsWith('local-')) await db.meta.put({ key: choice, value: id });
  else {
    setPrefs({ notesSource: id });
    await db.meta.delete(choice);
  }
}

export async function saveLocal(db: ReturnType<typeof userDb>, preview: Preview, replace?: string) {
  const { title, author, notes } = preview;
  const id = replace ?? `local-${newId()}`;
  const books = new Map<number, Excerpt[]>();
  for (const n of notes) {
    const b = vBook(n.start);
    if (!books.has(b)) books.set(b, []);
    books.get(b)!.push(n);
  }
  await db.transaction('rw', db.meta, async () => {
    if (replace) await db.meta.where('key').startsWith(bookKey(id)).delete();
    await db.meta.bulkPut([...books].map(([book, value]) => ({ key: bookKey(id) + book, value })));
    await db.meta.put({ key: catalog + id, value: { id, title, author, count: notes.length } });
    await db.meta.put({ key: choice, value: id });
  });
}

export async function removeLocal(id: string) {
  const db = userDb();
  await db.transaction('rw', db.meta, async () => {
    await db.meta.where('key').startsWith(bookKey(id)).delete();
    await db.meta.delete(catalog + id);
    if ((await db.meta.get(choice))?.value === id) await db.meta.delete(choice);
  });
}
