import { createHash } from 'node:crypto';
// The read-only study library: the KJV, Strong's entries, related verses and the built-in content.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import {
  BOOKS, bookByNumber, formatPassage, parseRef, vBook, vChapter, vid, vVerse, verseText,
  type AnswerDoc, type BiblePack, type DictBook, type NotesSource, type Passage, type StrongsEntry, type StudyDoc, type TemplateDoc,
} from '@sb/shared';
import { config } from './config';

export interface Content {
  handouts?: Record<string, string>;
  generated: string;
  studies: (StudyDoc & { id: string; order: number })[];
  answers: AnswerDoc[];
  templates: TemplateDoc[];
  glossary: { word: string; meaning: string; ref?: string }[];
  intros: Record<string, { author: string; date: string; purpose: string; key: string; christ?: string; outline?: string[] }>;
  plans: { id: string; name: string; description: string; days: string[][] }[];
  memorySets: { id: string; name: string; refs: string[] }[];
  verseOfDay: string[];
}

export interface PackInfo {
  id: string;
  name: string;
  required: boolean;
  description: string;
  bytes: number;
  raw: number;
  sha256: string;
  license: string;
  credit: string;
}

let pack: BiblePack;
let plain: Map<number, string>;
let strongs: Record<string, StrongsEntry> | null = null;
let related: Record<string, number[][]> | null = null;
let topics: Map<string, Passage[]> | undefined;
let usage: Map<string, number[]> | null = null;
let content: Content;
const handouts = new Map<string, string>();
let manifest: { packs: PackInfo[] };
let notesSources: NotesSource[] = [];

const readGz = (name: string) => JSON.parse(gunzipSync(readFileSync(join(config.libraryDir, name))).toString('utf8'));

export function loadLibrary() {
  const need = ['kjv.json.gz', 'strongs.json.gz', 'related.json.gz', 'packs.json', 'content.json'];
  for (const f of need) {
    if (!existsSync(join(config.libraryDir, f))) {
      throw new Error(`The study library is missing ${f} in ${config.libraryDir}. Run "pnpm data" to build it.`);
    }
  }
  pack = readGz('kjv.json.gz');
  plain = new Map();
  for (const b of BOOKS) {
    pack.text[b.id].forEach((ch, ci) => ch.v.forEach((v, vi) => plain.set(vid(b.n, ci + 1, vi + 1), verseText(v))));
  }
  manifest = JSON.parse(readFileSync(join(config.libraryDir, 'packs.json'), 'utf8'));
  // Reference notes are optional: a library built before they existed still starts.
  const notesFile = join(config.libraryDir, 'notes.json');
  notesSources = existsSync(notesFile) ? JSON.parse(readFileSync(notesFile, 'utf8')).sources : [];
  const contentFile = readFileSync(join(config.libraryDir, 'content.json'));
  content = JSON.parse(contentFile.toString('utf8'));
  // Only PDFs declared in the compiled library are addressable. User drafts and
  // imports can reference these IDs but never supply a path on the server.
  handouts.clear();
  for (const study of content.studies) for (const session of study.sessions) for (const block of session.blocks) {
    if (block.type !== 'teach') continue;
    for (const m of block.media ?? []) {
      if (m.kind === 'pdf' && /^builtin-[a-z0-9-]{1,32}$/.test(m.fileId)) {
        handouts.set(m.fileId, join(config.libraryDir, 'handouts', `${m.fileId}.pdf`));
      }
    }
  }
  const contentBytes = contentFile.length;
  manifest.packs = manifest.packs.filter((p) => p.id !== 'content');
  manifest.packs.push({
    id: 'content', name: 'Studies and answers', required: true,
    description: 'Studies with offline PDFs, answers, templates, word help and reading plans.',
    bytes: contentBytes, raw: contentBytes, sha256: createHash('sha256').update(contentFile).digest('hex'), license: 'PolyForm Noncommercial 1.0.0 · Kennedy paper CC BY-NC-SA 4.0', credit: 'Study Buddy contributors and Titus Kennedy (2019)',
  });
}

export const library = {
  packs: () => manifest.packs,
  notesSources: () => notesSources,
  /** A whole document shipped with a notes source, when the source lists it. */
  notesDocument(source: string, name: string): { path: string; type: string } | null {
    const d = notesSources.find((x) => x.id === source)?.documents?.find((x) => x.name === name);
    return d ? { path: join(config.libraryDir, 'notes', source, d.name), type: d.type } : null;
  },
  notesFile(source: string, book: string): string | null {
    const s = notesSources.find((x) => x.id === source);
    return s && s.books[book] ? join(config.libraryDir, 'notes', s.id, `${book}.json.gz`) : null;
  },
  /** The index of human-voice recordings (audio.json), or null when this build has none. Read once. */
  audioFile(): string | null {
    const f = join(config.libraryDir, 'audio.json');
    return existsSync(f) ? f : null;
  },
  /** The Bible timeline, dated by Ussher's Annals (timeline.json), or null when this build has none. */
  timelineFile(): string | null {
    const f = join(config.libraryDir, 'timeline.json');
    return existsSync(f) ? f : null;
  },
  /** Bible places and the map outline (places.json), or null when this build has none. */
  placesFile(): string | null {
    const f = join(config.libraryDir, 'places.json');
    return existsSync(f) ? f : null;
  },
  packFile: (id: string) => (id === 'content' ? join(config.libraryDir, 'content.json') : join(config.libraryDir, `${id}.json.gz`)),
  content: () => content,
  studyHandout: (id: string) => handouts.get(id),
  verse: (id: number) => plain.get(id),
  verses: () => plain.entries(),
  topic(key: string) {
    if (!topics) {
      topics = new Map();
      const file = 'dict/torrey.json.gz';
      if (existsSync(join(config.libraryDir, file))) {
        const dict: DictBook = readGz(file);
        for (const article of dict.articles) {
          const refs = new Map<number, Passage>();
          for (const line of article.b) for (const run of line) {
            if (typeof run !== 'string' && run[0] === 3 && refs.size < 4) {
              refs.set(run[2], { start: run[2], end: run[3] });
            }
          }
          topics.set(article.h.toLowerCase(), [...refs.values()]);
        }
      }
    }
    return topics.get(key) ?? [];
  },
  wordNumber(id: number, word: string) {
    const verse = pack.text[bookByNumber(vBook(id))!.id][vChapter(id) - 1].v[vVerse(id) - 1];
    for (const token of verse.t) {
      if (typeof token !== 'string' && token[1] && token[0].trim().toLowerCase() === word.trim().toLowerCase()) return token[1];
    }
  },
  passage(p: Passage, limit = 400): { id: number; ref: string; text: string }[] {
    const out: { id: number; ref: string; text: string }[] = [];
    for (let b = vBook(p.start); b <= vBook(p.end); b++) {
      const book = bookByNumber(b)!;
      const chapters = pack.text[book.id];
      for (let c = 1; c <= chapters.length; c++) {
        for (let v = 1; v <= chapters[c - 1].v.length; v++) {
          const id = vid(b, c, v);
          if (id < p.start) continue;
          if (id > p.end || out.length >= limit) return out;
          out.push({ id, ref: `${book.name} ${c}:${v}`, text: plain.get(id)! });
        }
      }
    }
    return out;
  },
  passageText(ref: string, limit = 60): { ref: string; text: string } | null {
    const p = parseRef(ref);
    if (!p) return null;
    const verses = library.passage(p, limit);
    return { ref: formatPassage(p), text: verses.map((v) => `${vVerse(v.id)} ${v.text}`).join(' ') };
  },
  search(q: string, opts: { book?: number; testament?: 'OT' | 'NT'; limit?: number } = {}) {
    const limit = opts.limit ?? 100;
    const phrase = q.trim().toLowerCase();
    if (phrase.length < 2) return { total: 0, results: [] as { id: number; ref: string; text: string }[] };
    const exact = /^".*"$/.test(phrase);
    const words = exact ? [phrase.slice(1, -1)] : phrase.split(/\s+/).filter(Boolean);
    const results: { id: number; ref: string; text: string }[] = [];
    let total = 0;
    for (const [id, text] of plain) {
      const b = vBook(id);
      if (opts.book && b !== opts.book) continue;
      if (opts.testament && (b <= 39 ? 'OT' : 'NT') !== opts.testament) continue;
      const lower = text.toLowerCase();
      if (words.every((w) => lower.includes(w))) {
        total++;
        if (results.length < limit) results.push({ id, ref: `${bookByNumber(b)!.name} ${vChapter(id)}:${vVerse(id)}`, text });
      }
    }
    return { total, results };
  },
  strongs(id: string): StrongsEntry | undefined {
    strongs ??= readGz('strongs.json.gz');
    return strongs![id.toUpperCase()];
  },
  strongsUsage(id: string): number[] {
    if (!usage) {
      usage = new Map();
      for (const b of BOOKS) {
        pack.text[b.id].forEach((ch, ci) =>
          ch.v.forEach((v, vi) => {
            for (const t of v.t) {
              if (typeof t !== 'string' && t[1]) {
                let list = usage!.get(t[1]);
                if (!list) usage!.set(t[1], (list = []));
                const id = vid(b.n, ci + 1, vi + 1);
                if (list[list.length - 1] !== id) list.push(id);
              }
            }
          }),
        );
      }
    }
    return usage.get(id.toUpperCase()) ?? [];
  },
  related(verse: number): number[][] {
    related ??= readGz('related.json.gz');
    return related![String(verse)] ?? [];
  },
};
