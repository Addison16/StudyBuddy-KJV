// Reference notes: the classic commentaries, the Treasury, Dr. Gene Kim's teaching and Dr. Kent Hovind's
// seminar links (see packages/bible-data/build-notes.ts), plus the 1611 translators' margin notes
// that come with the Bible text. Each source is fetched one book at a time and kept on the device,
// so a book read once stays readable offline. A whole source can also be downloaded from Settings,
// with real progress, the same way as the other downloads.
import { useEffect, useState } from 'react';
import { gunzipSync, strFromU8 } from 'fflate';
import { BOOKS, type NoteEntry, type NotesBook, type NotesSource } from '@sb/shared';
import { get } from './api';
import { packBytes, savePack, shared, type PackRow } from './db';
import { usePackState } from './library';

/** The 1611 translators' margin notes are always available: they are part of the Bible download. */
export const MARGIN_SOURCE = { id: 'kjv1611', name: "Translators' margin notes (1611)", short: '1611 margin', author: 'The King James translators', work: 'margin notes of the 1611 edition', description: 'The notes the King James translators printed in the margin: other possible renderings, and the literal Hebrew or Greek.' };

export const NOTES_GUIDANCE = 'These study helps draw on the work of like-minded believers who study the Bible deeply. Any of us can be mistaken. Check every teaching against the KJV, our final authority (Acts 17:11).';

/** The groups of the notes picker, in the order they are shown. */
export const NOTE_KINDS: { kind: NotesSource['kind']; label: string }[] = [
  { kind: 'commentary', label: 'Classic commentaries' },
  { kind: 'cross-references', label: 'Cross references' },
  { kind: 'teaching', label: 'Teachers today' },
  { kind: 'links', label: 'Where to watch or read' },
  { kind: 'books', label: 'Books and charts (PDF)' },
];

/** The sets a person can pick: every set except the hidden-by-default ones they have not turned on in Settings. */
export const pickable = (list: NotesSource[] | null, shown: string[] | undefined): NotesSource[] => (list ?? []).filter((s) => !s.optIn || (shown ?? []).includes(s.id));

let sources: NotesSource[] | null = null;
/** Sets hidden by default (they question the KJV), for a list saved before the server marked them. */
const OPT_IN = ['scofield', 'jfb', 'barnes', 'clarke'];
/** A list saved by an older version of the app lacks who, what and where: filled in so nothing breaks until it refreshes. */
const complete = (s: NotesSource): NotesSource => ({ ...s, optIn: s.optIn ?? OPT_IN.includes(s.id), author: s.author ?? s.name, work: s.work ?? s.name, kind: s.kind ?? 'commentary', origin: s.origin ?? { name: 'the Study Buddy server', url: '/' } });
export async function notesSources(): Promise<NotesSource[]> {
  if (sources) return sources;
  try {
    sources = (await get<{ sources: NotesSource[] }>('/notes')).sources.map(complete);
    localStorage.setItem('sb-notes-sources', JSON.stringify(sources));
  } catch {
    sources = (JSON.parse(localStorage.getItem('sb-notes-sources') ?? '[]') as NotesSource[]).map(complete);
  }
  return sources!;
}
export function useNotesSources(): NotesSource[] | null {
  const [s, setS] = useState<NotesSource[] | null>(sources);
  useEffect(() => {
    if (!s) void notesSources().then(setS);
  }, [s]);
  return s;
}

const rowId = (source: string, book: string) => `notes:${source}:${book}`;

async function fetchBook(source: string, book: string): Promise<Blob> {
  const res = await fetch(`/api/v1/notes/${source}/${book}`, { headers: { 'x-sb': '1' }, credentials: 'same-origin' });
  if (!res.ok) throw new Error(res.status === 404 ? 'These notes are not on this server.' : `Download failed (${res.status})`);
  return await res.blob();
}

async function unpack(blob: PackRow['blob']): Promise<NotesBook> {
  const buf = await packBytes(blob);
  if (typeof DecompressionStream !== 'undefined') {
    return JSON.parse(await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).text());
  }
  return JSON.parse(strFromU8(gunzipSync(buf)));
}

const memo = new Map<string, Promise<NotesBook>>();
/** One book of a source, from the device if it is there (refreshed quietly when the server has a newer copy). */
export function loadNotesBook(source: string, book: string): Promise<NotesBook> {
  const id = rowId(source, book);
  let p = memo.get(id);
  if (!p) {
    p = (async () => {
      const row = await shared.packs.get(id);
      const info = (await notesSources()).find((s) => s.id === source)?.books[book];
      if (row) {
        if (info && info.sha256 !== row.sha256 && navigator.onLine) {
          void fetchBook(source, book).then((blob) => savePack({ id, sha256: info.sha256, bytes: blob.size, gzip: true, blob, savedAt: Date.now() })).catch(() => undefined);
        }
        return unpack(row.blob);
      }
      const blob = await fetchBook(source, book);
      await savePack({ id, sha256: info?.sha256 ?? '', bytes: blob.size, gzip: true, blob, savedAt: Date.now() });
      return unpack(blob);
    })();
    p.catch(() => memo.delete(id));
    memo.set(id, p);
  }
  return p;
}

/** The notes that cover a verse, and the introductions to its chapter and book. */
export function notesFor(book: NotesBook, verse: number) {
  const chapter = verse - (verse % 1000);
  const bookStart = Math.floor(verse / 1_000_000) * 1_000_000;
  return {
    verse: book.entries.filter((e) => e.s % 1000 !== 0 && e.s <= verse && e.e >= verse),
    chapterIntro: book.entries.filter((e) => e.s === chapter),
    bookIntro: book.entries.filter((e) => e.s === bookStart),
  };
}

/** Which verses of a chapter have a note: used to mark them in the text. */
export function versesWithNotes(book: NotesBook, chapter: number): Set<number> {
  const out = new Set<number>();
  for (const e of book.entries) {
    if (e.s % 1000 === 0 || Math.floor(e.s / 1000) % 1000 !== chapter) continue;
    out.add(e.s % 1000);
  }
  return out;
}

export function useNotesBook(source: string | null, book: string): { data: NotesBook | null; error?: string; loading: boolean } {
  const [state, setState] = useState<{ key: string; data: NotesBook | null; error?: string }>({ key: '', data: null });
  const key = source ? rowId(source, book) : '';
  useEffect(() => {
    if (!source || source === MARGIN_SOURCE.id) return;
    let live = true;
    loadNotesBook(source, book).then(
      (data) => live && setState({ key, data }),
      (e) => live && setState({ key, data: null, error: (e as Error).message }),
    );
    return () => {
      live = false;
    };
  }, [source, book, key]);
  if (!source || source === MARGIN_SOURCE.id) return { data: null, loading: false };
  return state.key === key ? { data: state.data, error: state.error, loading: false } : { data: null, loading: true };
}

// ---------------------------------------------------------------- whole-source downloads (Settings, Offline)

type DlState = { status: 'missing' | 'partial' | 'downloading' | 'ready' | 'error'; loaded?: number; total?: number; books?: number; error?: string };
const dl: Record<string, DlState> = {};
const subs = new Set<() => void>();
let ver = 0;
const emit = () => { ver++; subs.forEach((f) => f()); };
export function useNotesDownloads() {
  usePackState(); // re-render alongside the other downloads
  const [, force] = useState(0);
  useEffect(() => {
    const f = () => force(ver);
    subs.add(f);
    return () => void subs.delete(f);
  }, []);
  return dl;
}

export async function refreshNotesState() {
  const list = await notesSources();
  for (const s of list) {
    if (dl[s.id]?.status === 'downloading') continue;
    let have = 0;
    for (const b of BOOKS) if (await shared.packs.get(rowId(s.id, b.id))) have++;
    dl[s.id] = { status: have === BOOKS.length ? 'ready' : have ? 'partial' : 'missing', books: have };
  }
  emit();
  return list;
}

export async function downloadNotesSource(id: string) {
  const s = (await notesSources()).find((x) => x.id === id);
  if (!s) return;
  const total = s.bytes;
  let loaded = 0;
  dl[id] = { status: 'downloading', loaded, total };
  emit();
  try {
    for (const b of BOOKS) {
      const info = s.books[b.id];
      if (!info) continue;
      const row = await shared.packs.get(rowId(id, b.id));
      if (!row || row.sha256 !== info.sha256) {
        const blob = await fetchBook(id, b.id);
        await savePack({ id: rowId(id, b.id), sha256: info.sha256, bytes: blob.size, gzip: true, blob, savedAt: Date.now() });
        memo.delete(rowId(id, b.id));
      }
      loaded += info.bytes;
      dl[id] = { status: 'downloading', loaded, total };
      emit();
    }
    dl[id] = { status: 'ready', books: BOOKS.length };
    await navigator.storage?.persist?.().catch(() => false);
  } catch (e) {
    dl[id] = { status: 'error', error: (e as Error).message, loaded, total };
  }
  emit();
}

export async function removeNotesSource(id: string) {
  await shared.packs.bulkDelete(BOOKS.map((b) => rowId(id, b.id)));
  for (const b of BOOKS) memo.delete(rowId(id, b.id));
  dl[id] = { status: 'missing', books: 0 };
  emit();
}

export type { NoteEntry };
