// The Bible text and the study library are downloaded once, kept on the device and read from there.
// Downloads report real progress, because the server sends the bytes as they are stored.
import { useEffect, useState, useSyncExternalStore } from 'react';
import { gunzipSync, strFromU8 } from 'fflate';
import {
  BOOKS, BOOK_BY_ID, WRITINGS, WRITINGS_PACK, bookByNumber, formatPassage, formatVerse, rawText, TOPICS, vBook, vChapter, vVerse, verseText,
  type AnswerDoc, type BiblePack, type Edition, type PoolPassage, type Chapter, type StrongsEntry, type StudyDoc, type TemplateDoc,
} from '@sb/shared';
import { api, get } from './api';
import { packBytes, savePack, shared, type PackRow } from './db';

export interface PackInfo { id: string; name: string; required: boolean; edition?: string; description: string; bytes: number; raw: number; sha256: string; license: string; credit: string; url?: string }
export interface Content {
  handouts?: Record<string, string>;
  generated: string;
  studies: (StudyDoc & { id: string; order: number })[];
  answers: AnswerDoc[];
  templates: TemplateDoc[];
  glossary: { word: string; meaning: string; ref?: string }[];
  intros: Record<string, { author: string; date: string; purpose: string; key: string; christ?: string }>;
  plans: { id: string; name: string; description: string; days: string[][] }[];
  memorySets: { id: string; name: string; refs: string[] }[];
  verseOfDay: string[];
  /** The verses practice rounds draw on, with their KJV text. Older content files have none. */
  practice?: PoolPassage[];
}

type Progress = { loaded: number; total: number };
const packState: Record<string, { status: 'missing' | 'downloading' | 'ready' | 'error'; progress?: Progress; error?: string; stale?: boolean }> = {};
const subs = new Set<() => void>();
let version = 0;
function emit() {
  version++;
  subs.forEach((f) => f());
}
export function usePackState() {
  useSyncExternalStore((f) => (subs.add(f), () => subs.delete(f)), () => version);
  return packState;
}

let manifest: PackInfo[] | null = null;
export async function getManifest(): Promise<PackInfo[]> {
  if (manifest) return manifest;
  try {
    manifest = (await get<{ packs: PackInfo[] }>('/packs')).packs;
    localStorage.setItem('sb-manifest', JSON.stringify(manifest));
  } catch {
    manifest = JSON.parse(localStorage.getItem('sb-manifest') ?? '[]');
  }
  return manifest!;
}

async function download(info: PackInfo): Promise<Blob> {
  packState[info.id] = { status: 'downloading', progress: { loaded: 0, total: info.bytes } };
  emit();
  const res = await fetch(`/api/v1/packs/${info.id}`, { headers: { 'x-sb': '1' }, credentials: 'same-origin' });
  if (!res.ok || !res.body) throw new Error(`Download failed (${res.status})`);
  // When the server compresses the transfer, content-length counts the compressed bytes and the reader counts the unpacked ones.
  const total = (!res.headers.get('content-encoding') && Number(res.headers.get('content-length'))) || info.bytes;
  const gzip = res.headers.get('x-pack-gzip') !== '0';
  const reader = res.body.getReader();
  const parts: Uint8Array[] = [];
  let loaded = 0;
  let last = 0;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    parts.push(value);
    loaded += value.length;
    if (Date.now() - last > 80) {
      last = Date.now();
      packState[info.id] = { status: 'downloading', progress: { loaded, total } };
      emit();
    }
  }
  const blob = new Blob(parts as BlobPart[]);
  if (info.id === 'content' || info.id === WRITINGS_PACK) {
    // A partial download must never replace a working offline library.
    const parsed = await unpack({ blob, gzip });
    const incomplete = info.id === WRITINGS_PACK
      ? WRITINGS.some(b => !Array.isArray(parsed[b.id]) || parsed[b.id].length !== b.chapters)
      : !Array.isArray(parsed.studies) || !Array.isArray(parsed.answers);
    if (incomplete) throw new Error('The study download was incomplete.');
    if (info.sha256 && crypto.subtle) {
      const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', await blob.arrayBuffer()));
      if (Array.from(digest, b => b.toString(16).padStart(2, '0')).join('') !== info.sha256) {
        throw new Error('The study library changed during download. Please retry.');
      }
    }
  }
  await savePack({ id: info.id, sha256: info.sha256, bytes: loaded, gzip, blob, savedAt: Date.now() });
  packState[info.id] = { status: 'ready' };
  emit();
  return blob;
}

async function unpack(row: Pick<PackRow, 'blob' | 'gzip'>): Promise<any> {
  const buf = await packBytes(row.blob);
  if (!row.gzip) return JSON.parse(strFromU8(buf));
  if (typeof DecompressionStream !== 'undefined') {
    const text = await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
    return JSON.parse(text);
  }
  return JSON.parse(strFromU8(gunzipSync(buf)));
}

const DAMAGED = 'The copy saved on this device is damaged. Connect to the internet once to download it again.';

/** A download problem in words a reader can act on, in place of the browser's own. */
export function plainError(e: unknown): string {
  if (e instanceof TypeError) return 'Study Buddy could not reach the server. Check your connection and try again.';
  if (e instanceof SyntaxError) return 'The download did not arrive whole. Please try again.';
  if ((e as Error)?.name === 'QuotaExceededError') return 'This device is out of storage space. Free some space and try again.';
  return (e as Error)?.message || 'Something went wrong. Please try again.';
}

const loaded = new Map<string, Promise<any>>();

/** Loads a pack from the device, downloading it first if needed. A newer version on the server replaces it. */
export function loadPack<T>(id: string): Promise<T> {
  let p = loaded.get(id);
  if (!p) {
    p = (async () => {
      const row = await shared.packs.get(id);
      const list = await getManifest().catch(() => [] as PackInfo[]);
      const info = list.find((x) => x.id === id);
      if (row) {
        try {
          const pack = await unpack(row);
          packState[id] = { status: 'ready', stale: !!(info && info.sha256 && info.sha256 !== row.sha256) || !!(info && !info.sha256 && info.bytes !== row.bytes) };
          emit();
          if (packState[id].stale && navigator.onLine) {
            // A new study shelf can add books to an existing offline download.
            // Use the updated copy on the first visit, keeping older books available on failure.
            if (id === WRITINGS_PACK || id === 'content') {
              try {
                return await unpack({ blob: await download(info!), gzip: id !== 'content' });
              } catch (e) {
                packState[id] = { status: 'ready', stale: true, error: plainError(e) };
                emit();
                return pack;
              }
            }
            // Refresh other packs in the background.
            void download(info!).catch((e) => {
              packState[id] = { status: 'ready', stale: true, error: plainError(e) };
              emit();
            });
          }
          return pack;
        } catch (e) {
          // The copy on this device is damaged. Fetch a good one instead of failing on every visit.
          console.warn(`The saved copy of ${id} cannot be read. Downloading it again.`, e);
          if (!info) {
            packState[id] = { status: 'error', error: DAMAGED };
            emit();
            throw new Error(DAMAGED);
          }
        }
      }
      if (!info) throw new Error('The study library is not on this device yet. Connect to the internet once to download it.');
      try {
        return await unpack({ blob: await download(info), gzip: id !== 'content' });
      } catch (e) {
        const error = plainError(e);
        packState[id] = { status: 'error', error };
        emit();
        throw new Error(error);
      }
    })();
    p.catch(() => loaded.delete(id));
    loaded.set(id, p);
  }
  return p as Promise<T>;
}

export async function refreshPackStates() {
  const list = await getManifest();
  for (const info of list) {
    if (packState[info.id]?.status === 'downloading') continue;
    const row = await shared.packs.get(info.id);
    packState[info.id] = row ? { status: 'ready', stale: !!info.sha256 && info.sha256 !== row.sha256 } : { status: 'missing' };
  }
  emit();
  return list;
}

export async function downloadPack(id: string) {
  if (id === WRITINGS_PACK) manifest = null;
  const info = (await getManifest()).find((x) => x.id === id);
  if (!info) return;
  loaded.delete(id);
  try {
    await download(info);
    await navigator.storage?.persist?.().catch(() => false);
  } catch (e) {
    packState[id] = { status: 'error', error: plainError(e) };
    emit();
  }
}

export async function removePack(id: string) {
  await shared.packs.delete(id);
  loaded.delete(id);
  packState[id] = { status: 'missing' };
  emit();
}

// ---------------------------------------------------------------- the Bible

let bible: BiblePack | null = null;
export async function loadBible(): Promise<BiblePack> {
  if (!bible) bible = await loadPack<BiblePack>('kjv');
  return bible;
}
export function bibleNow() {
  return bible;
}

export function useBible(): { bible: BiblePack | null; error?: string } {
  const [b, setB] = useState<BiblePack | null>(bible);
  const [error, setError] = useState<string>();
  useEffect(() => {
    if (b) return;
    let live = true;
    loadBible().then((x) => live && setB(x), (e) => live && setError((e as Error).message));
    return () => {
      live = false;
    };
  }, [b]);
  return { bible: b, error };
}

export function chapterOf(b: BiblePack, bookN: number, ch: number): Chapter | undefined {
  const book = bookByNumber(bookN);
  return book ? b.text[book.id]?.[ch - 1] : undefined;
}

export function verseTextOf(b: BiblePack, id: number): string {
  const c = chapterOf(b, vBook(id), vChapter(id));
  const v = c?.v[vVerse(id) - 1];
  return v ? verseText(v) : '';
}

/** A verse's text exactly as the reader draws it (its tokens joined), which part-highlight offsets count into. */
export function verseRawOf(b: BiblePack, id: number): string {
  const v = chapterOf(b, vBook(id), vChapter(id))?.v[vVerse(id) - 1];
  return v ? rawText(v.t) : '';
}

export function passageVerses(b: BiblePack, p: { start: number; end: number }, max = 400): { id: number; text: string }[] {
  const out: { id: number; text: string }[] = [];
  for (let bk = vBook(p.start); bk <= vBook(p.end) && out.length < max; bk++) {
    const book = bookByNumber(bk)!;
    const chapters = b.text[book.id];
    const c0 = bk === vBook(p.start) ? vChapter(p.start) : 1;
    const c1 = bk === vBook(p.end) ? vChapter(p.end) : chapters.length;
    for (let c = c0; c <= c1 && out.length < max; c++) {
      const verses = chapters[c - 1]?.v ?? [];
      const v0 = bk === vBook(p.start) && c === c0 ? vVerse(p.start) : 1;
      const v1 = bk === vBook(p.end) && c === c1 ? vVerse(p.end) : verses.length;
      for (let v = v0; v <= v1 && v <= verses.length; v++) out.push({ id: bk * 1_000_000 + c * 1_000 + v, text: verseText(verses[v - 1]) });
    }
  }
  return out;
}

let vocabulary: Map<string, number> | null = null;
/** Every word of the KJV and how often it is used, with the everyday words topics answer to, for spelling suggestions. */
export function kjvWords(b: BiblePack): Map<string, number> {
  if (vocabulary) return vocabulary;
  vocabulary = new Map();
  for (const t of TOPICS) for (const w of t.words) if (/^[a-z]+$/.test(w)) vocabulary.set(w, 20);
  for (const chapters of Object.values(b.text)) for (const c of chapters) for (const v of c.v)
    for (const w of verseText(v).toLowerCase().match(/[a-z]+/g) ?? []) vocabulary.set(w, (vocabulary.get(w) ?? 0) + 1);
  return vocabulary;
}

/** Search the whole Bible on the device. All words must appear; "quoted words" must appear together. */
export function searchBible(b: BiblePack, query: string, opts: { testament?: 'OT' | 'NT'; book?: number } = {}, limit = 500) {
  const q = query.toLowerCase().trim();
  if (q.length < 2 || !/[a-z0-9]/.test(q)) return { total: 0, results: [] as { id: number; text: string }[] };
  const phrases = [...q.matchAll(/"([^"]+)"/g)].map((m) => m[1].trim()).filter(Boolean);
  const words = q.replace(/"[^"]*"/g, ' ').split(/\s+/).filter(Boolean).map((w) => w.replace(/[^a-z0-9']/g, '')).filter(Boolean);
  const wordRes = words.map((w) => new RegExp(`\\b${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'i'));
  const results: { id: number; text: string }[] = [];
  let total = 0;
  for (const book of BOOKS) {
    if (opts.testament && book.t !== opts.testament) continue;
    if (opts.book && book.n !== opts.book) continue;
    b.text[book.id].forEach((c, ci) =>
      c.v.forEach((v, vi) => {
        const text = verseText(v);
        const low = text.toLowerCase();
        if (!phrases.every((p) => low.includes(p))) return;
        if (!wordRes.every((r) => r.test(text))) return;
        total++;
        if (results.length < limit) results.push({ id: book.n * 1_000_000 + (ci + 1) * 1_000 + vi + 1, text });
      }),
    );
  }
  return { total, results };
}

// ---------------------------------------------------------------- the other Bibles the reader can show

/**
 * The text of the Bible chosen in the reader. The KJV is the one loaded above; another edition is its
 * own download, fetched (with progress) the first time it is chosen and kept on the device after.
 */
export function useEditionText(edition: Edition): { pack: BiblePack | null; error?: string } {
  const { bible, error } = useBible();
  const [other, setOther] = useState<{ id: string; pack?: BiblePack; error?: string }>({ id: '' });
  useEffect(() => {
    if (edition.gateway || edition.pack === 'kjv') return;
    let live = true;
    setOther((o) => (o.id === edition.pack ? o : { id: edition.pack }));
    loadPack<BiblePack>(edition.pack).then(
      (pack) => live && setOther({ id: edition.pack, pack }),
      (e) => live && setOther({ id: edition.pack, error: (e as Error).message }),
    );
    return () => {
      live = false;
    };
  }, [edition.pack]);
  if (edition.pack === 'kjv') return { pack: bible, error };
  return other.id === edition.pack ? { pack: other.pack ?? null, error: other.error } : { pack: null };
}

// ---------------------------------------------------------------- word meanings and related verses

let strongsMap: Record<string, StrongsEntry> | null = null;
export async function strongsEntry(id: string): Promise<{ entry: StrongsEntry; count?: number; sample?: { id: number; ref: string; text: string }[] } | null> {
  const key = id.toUpperCase();
  const row = strongsMap ? true : await shared.packs.get('strongs');
  if (row) {
    strongsMap ??= await loadPack<Record<string, StrongsEntry>>('strongs');
    const entry = strongsMap[key];
    if (!entry) return null;
    const b = bibleNow();
    const sample = b ? usesOf(b, key, 50) : undefined;
    return { entry, count: sample?.length, sample };
  }
  const res = await get<{ entry: StrongsEntry; count: number; sample: { id: number; ref: string; text: string }[] }>(`/bible/strongs/${encodeURIComponent(key)}`);
  return res;
}

function usesOf(b: BiblePack, strongs: string, limit: number) {
  const out: { id: number; ref: string; text: string }[] = [];
  for (const book of BOOKS) {
    b.text[book.id].forEach((c, ci) =>
      c.v.forEach((v, vi) => {
        if (out.length >= limit) return;
        if (v.t.some((t) => typeof t !== 'string' && t[1].split(/\s+/).some((s) => s.toUpperCase() === strongs))) {
          const id = book.n * 1_000_000 + (ci + 1) * 1_000 + vi + 1;
          out.push({ id, ref: formatVerse(id), text: verseText(v) });
        }
      }),
    );
  }
  return out;
}

let relatedMap: Record<string, number[][]> | null = null;
export async function relatedVerses(verseId: number): Promise<{ start: number; end: number; ref: string; text: string }[]> {
  const row = relatedMap ? true : await shared.packs.get('related');
  const b = bibleNow();
  if (row && b) {
    relatedMap ??= await loadPack<Record<string, number[][]>>('related');
    return (relatedMap[String(verseId)] ?? []).map(([s, e]) => ({ start: s, end: e ?? s, ref: formatPassage({ start: s, end: e ?? s }), text: verseTextOf(b, s) }));
  }
  return (await get<{ related: { start: number; end: number; ref: string; text: string }[] }>(`/bible/related?ref=${encodeURIComponent(formatVerse(verseId))}`)).related;
}

// ---------------------------------------------------------------- the built-in studies and answers

let content: Content | null = null;
export async function loadContent(): Promise<Content> {
  if (!content) content = await loadPack<Content>('content');
  return content;
}
export function useContent(): Content | null {
  const [c, setC] = useState<Content | null>(content);
  useEffect(() => {
    if (c) return;
    let live = true;
    loadContent().then((x) => live && setC(x), (e) => {
      if (live) {
        packState.content = { status: 'error', error: (e as Error).message };
        emit();
      }
    });
    return () => {
      live = false;
    };
  }, [c]);
  return c;
}

export function bookIntro(c: Content | null, bookId: string) {
  return c?.intros[bookId];
}

export { BOOK_BY_ID, api };
