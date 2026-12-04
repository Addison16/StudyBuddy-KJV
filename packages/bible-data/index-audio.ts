// Makes the index of human-voice KJV recordings: for every chapter of the Bible, which LibriVox
// recording reads it, where in that file the chapter starts and ends, and who reads it.
//
//   pnpm data:bible                 # the KJV pack must exist: chapter word counts come from it
//   tsx packages/bible-data/index-audio.ts
//
// It writes packages/bible-data/audio-librivox.json, which is committed. Run it again only to pick up
// new LibriVox recordings. It needs curl, ffmpeg and ffprobe, and downloads about 2 GB of audio
// (one file at a time, deleted after use).
//
// LibriVox recordings are dedicated to the public domain (https://librivox.org/pages/public-domain/),
// and each reader is credited. Many recordings read several chapters in one file. For those, each
// chapter's start is placed at the pause nearest to where its words begin, estimated from the share
// of the file's words that come before it; chapters whose reading speed then looks wrong are marked
// "approx" so the app can say so.
import { execFile, execFileSync } from 'node:child_process';
import { promisify } from 'node:util';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';
import { BOOKS, type Book } from '../shared/src/books';
import { verseText, type BiblePack } from '../shared/src/types';

const here = dirname(fileURLToPath(import.meta.url));
const OUT = join(here, 'audio-librivox.json');
const API = 'https://librivox.org/api/feed/audiobooks/';

const kjv: BiblePack = JSON.parse(gunzipSync(readFileSync(join(here, '../../apps/server/library/kjv.json.gz'))).toString());
const words = (b: Book, c: number) => kjv.text[b.id][c - 1].v.reduce((n, v) => n + verseText(v).split(/\s+/).length, 0);

function curl(url: string): string {
  for (let i = 0; i < 4; i++) {
    try {
      return execFileSync('curl', ['-sfL', '-m', '120', url], { encoding: 'utf8', maxBuffer: 64 << 20 });
    } catch {
      execFileSync('sleep', [String(2 + i * 3)]);
    }
  }
  throw new Error(`Could not fetch ${url}`);
}
// The feed sometimes adds stray text after its JSON.
const json = (s: string) => JSON.parse(s.slice(0, s.lastIndexOf('}') + 1));

interface Section { title: string; url: string; secs: number; readers: string[] }
interface Project { id: string; title: string; url: string; sections: Section[] }

// ---------------------------------------------------------------- 1. the KJV projects on LibriVox
const projects: Project[] = [];
for (let offset = 0; ; offset += 200) {
  const page = json(curl(`${API}?title=%5EBible%20(KJV)&format=json&extended=1&limit=200&offset=${offset}`));
  if (!page.books?.length) break;
  for (const b of page.books) {
    if (!/^Bible \(KJV\)/.test(b.title) || /Apocrypha|Complete|Introduction|Preface|Psalm 133\b|Sermon On the Mount/i.test(b.title)) continue;
    projects.push({
      id: b.id, title: b.title, url: b.url_librivox,
      sections: (b.sections ?? []).map((s: any) => ({ title: s.title ?? '', url: String(s.listen_url).replace('http://', 'https://').replace('://www.archive.org', '://archive.org'), secs: Number(s.playtime), readers: (s.readers ?? []).map((r: any) => r.display_name) })),
    });
  }
  if (page.books.length < 200) break;
}
console.log(`${projects.length} KJV projects on LibriVox`);

// ---------------------------------------------------------------- 2. which chapters each section reads
const NAMES = [...BOOKS].sort((a, b) => b.name.length - a.name.length);
const ALIASES: Record<string, string> = { Phillippians: 'Philippians', Philomon: 'Philemon', Psalm: 'Psalms', 'Song of Songs': 'Song of Solomon' };
function bookIn(text: string): Book | undefined {
  let t = text;
  for (const [a, b] of Object.entries(ALIASES)) t = t.replace(new RegExp(`\\b${a}\\b`), b);
  return NAMES.find((b) => new RegExp(`(^|[^\\w])${b.name.replace(/ /g, '\\s+')}($|[^\\w])`, 'i').test(t));
}
/** The book or books a project reads, from its title. */
function projectBooks(p: Project): Book[] {
  const t = p.title.replace(/^Bible \(KJV\)\s*(NT\s*)?[\d-]+:\s*/, '');
  return NAMES.filter((b) => new RegExp(`(^|[^\\w])${b.name.replace(/ /g, '\\s+')}($|[^\\w])`, 'i').test(t.replace(/Phillippians/, 'Philippians'))).sort((a, b) => a.n - b.n);
}
interface Span { book: Book; from: number; to: number; section: Section; project: Project }
function spans(p: Project): Span[] | null {
  const books = projectBooks(p);
  // Titles such as "Minor Prophets (Hosea through Malachi)" or "1, 2, & 3 John" name only some of their books; the sections name the rest.
  const out: Span[] = [];
  for (const s of p.sections) {
    // "01 - Hosea 1-4", "Chapter 01 - Psalms 1 - 5", "Chapters 1 & 2", "1 - 1 John 1", "Ruth 1-4", "1 - 1 Peter", "Cast Credit and Chapter 1"
    let title = s.title.replace(/^\s*\d+\s*-\s*/, '').replace(/^Chapter\s+\d+\s*-\s*(?=\D)/i, '');
    const named = bookIn(title);
    const book = named ?? (books.length === 1 ? books[0] : undefined);
    if (!book) return null;
    if (named) title = title.replace(new RegExp(named.name.replace(/ /g, '\\s+'), 'i'), ' ');
    const nums = [...title.matchAll(/\d+/g)].map((m) => Number(m[0]));
    if (/^(dramatis|cast)/i.test(s.title) && !nums.length) continue;
    const from = nums.length ? nums[0] : 1;
    const to = nums.length > 1 ? nums[nums.length - 1] : nums.length ? nums[0] : book.chapters;
    if (from < 1 || to > book.chapters || to < from) return null;
    out.push({ book, from, to, section: s, project: p });
  }
  return out;
}

// ---------------------------------------------------------------- 3. the best recording of each book
// Prefer recordings that put each chapter in its own file, then full readings over dramatic ones.
const chosen = new Map<string, Span[]>();
for (const p of projects) {
  const sp = spans(p);
  if (!sp) {
    console.log(`  skipped (titles not understood): ${p.title}`);
    continue;
  }
  for (const book of new Set(sp.map((s) => s.book))) {
    const mine = sp.filter((s) => s.book === book);
    const covered = new Set(mine.flatMap((s) => Array.from({ length: s.to - s.from + 1 }, (_, i) => s.from + i)));
    if (covered.size !== book.chapters) continue;
    const score = (x: Span[]) => x.filter((s) => s.from === s.to).length * 10 - (/Dramatic/i.test(x[0].project.title) ? 5 : 0) - x.length * 0.01;
    const prev = chosen.get(book.id);
    if (!prev || score(mine) > score(prev)) chosen.set(book.id, mine);
  }
}
const missing = BOOKS.filter((b) => !chosen.has(b.id));
if (missing.length) console.log(`No complete recording for: ${missing.map((b) => b.name).join(', ')}`);
if (process.env.DRY) {
  for (const b of BOOKS) {
    const sp = chosen.get(b.id);
    console.log(`${b.name}: ${sp ? `${sp[0].project.title} — ${sp.length} files, ${sp.filter((x) => x.from === x.to).length} single-chapter` : 'NONE'}`);
  }
  process.exit(0);
}

// ---------------------------------------------------------------- 4. where each chapter starts in a shared file
interface Entry { u: string; s?: number; e?: number; r: string; p: string; approx?: 1 }
const index: Record<string, Entry[]> = {};
const work = mkdtempSync(join(tmpdir(), 'sb-audio-'));
let approx = 0;
let split = 0;

const execFileP = promisify(execFile);
async function analyse(file: string): Promise<{ dur: number; gaps: { at: number; len: number }[] }> {
  // ffmpeg writes its report to stderr.
  const { stderr } = await execFileP('ffmpeg', ['-hide_banner', '-nostats', '-i', file, '-af', 'silencedetect=noise=-38dB:d=0.45', '-f', 'null', '-'], { maxBuffer: 64 << 20 });
  const gaps: { at: number; len: number }[] = [];
  let start = 0;
  for (const line of stderr.split('\n')) {
    const a = line.match(/silence_start: ([\d.]+)/);
    if (a) start = Number(a[1]);
    const b = line.match(/silence_end: ([\d.]+) \| silence_duration: ([\d.]+)/);
    if (b) gaps.push({ at: Math.round((start + Number(b[2]) / 2) * 100) / 100, len: Math.round(Number(b[2]) * 100) / 100 });
  }
  const { stdout } = await execFileP('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file]);
  return { dur: Number(stdout.trim()), gaps };
}

// Pauses found in each shared file, kept between runs (they never change for a given file).
const CACHE_FILE = join(tmpdir(), 'sb-audio-pauses.json');
const pauses: Record<string, { dur: number; gaps: { at: number; len: number }[] }> = existsSync(CACHE_FILE) ? JSON.parse(readFileSync(CACHE_FILE, 'utf8')) : {};
const shared = [...new Set([...chosen.values()].flat().filter((s) => s.from !== s.to).map((s) => s.section.url))].filter((u) => !pauses[u]);
console.log(`Finding the pauses in ${shared.length} shared files (${Object.keys(pauses).length} already known)...`);
let next = 0;
let finished = 0;
await Promise.all(
  Array.from({ length: 8 }, async (_, w) => {
    while (next < shared.length) {
      const url = shared[next++];
      const file = join(work, `w${w}.mp3`);
      await execFileP('curl', ['-sfL', '-m', '900', '--retry', '4', '-o', file, url]);
      pauses[url] = await analyse(file);
      rmSync(file, { force: true });
      writeFileSync(CACHE_FILE, JSON.stringify(pauses));
      if (++finished % 10 === 0) console.log(`  ${finished} of ${shared.length}`);
    }
  }),
);

for (const book of BOOKS) {
  const sp = chosen.get(book.id);
  if (!sp) continue;
  const entries: Entry[] = new Array(book.chapters);
  for (const s of sp) {
    const credit = s.section.readers.join(', ') || 'LibriVox volunteers';
    if (s.from === s.to) {
      entries[s.from - 1] = { u: s.section.url, r: credit, p: s.project.id };
      continue;
    }
    split++;
    const { dur, gaps } = pauses[s.section.url];
    const counts = Array.from({ length: s.to - s.from + 1 }, (_, i) => words(book, s.from + i));
    const total = counts.reduce((a, b) => a + b, 0);
    // The LibriVox opening ("... This is a LibriVox recording ...") comes before the first chapter's words.
    // Take the speech to run from the first long pause after it to the end, and place each later chapter
    // at the best pause near its share of that time.
    const open = gaps.find((g) => g.at > 6 && g.at < 40 && g.len > 0.8)?.at ?? 0;
    const span = dur - open - 6;
    const starts: number[] = [0];
    let before = 0;
    for (let i = 1; i < counts.length; i++) {
      before += counts[i - 1];
      const guess = open + (span * before) / total;
      const win = Math.max(15, span * 0.05);
      const near = gaps.filter((g) => Math.abs(g.at - guess) <= win && g.at > starts[i - 1] + 5);
      const best = near.sort((a, b) => b.len - Math.abs(b.at - guess) / win - (a.len - Math.abs(a.at - guess) / win))[0];
      starts.push(best ? Math.round(best.at * 10) / 10 : Math.round(guess * 10) / 10);
    }
    // Check: each chapter's reading speed should be close to the file's.
    const rate = total / span;
    for (let i = 0; i < counts.length; i++) {
      const a = i === 0 ? open : starts[i];
      const b = i + 1 < counts.length ? starts[i + 1] : dur;
      const r = counts[i] / Math.max(1, b - a);
      const off = r / rate < 0.8 || r / rate > 1.25 || (i > 0 && !gaps.some((g) => Math.abs(g.at - starts[i]) < 0.2));
      const e: Entry = { u: s.section.url, r: credit, p: s.project.id };
      if (i > 0) e.s = starts[i];
      if (i + 1 < counts.length) e.e = starts[i + 1];
      if (off) {
        e.approx = 1;
        approx++;
      }
      entries[s.from - 1 + i] = e;
    }
  }
  index[book.id] = entries;
}
rmSync(work, { recursive: true, force: true });

const projectsUsed = [...new Set(Object.values(index).flatMap((e) => e.map((x) => x.p)))];
writeFileSync(
  OUT,
  JSON.stringify({
    generated: new Date().toISOString().slice(0, 10),
    source: 'LibriVox (https://librivox.org), recordings dedicated to the public domain',
    projects: Object.fromEntries(projects.filter((p) => projectsUsed.includes(p.id)).map((p) => [p.id, { title: p.title, url: p.url }])),
    chapters: index,
  }),
);
const n = Object.values(index).reduce((a, e) => a + e.length, 0);
console.log(`Wrote ${OUT}: ${n} of 1189 chapters, ${split} shared files split, ${approx} chapter starts approximate.`);
