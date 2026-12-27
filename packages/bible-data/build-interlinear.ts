// Build study aids independently of the KJV. Use STEP's English references (bracketed
// KJV numbers in TAGNT), never a guessed offset from the previous verse.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { BOOK_BY_ID, BOOKS } from '../shared/src/books';
import { verseCount, vid } from '../shared/src/refs';
import type { InterlinearPack, InterlinearWord } from '../shared/src/interlinear';

const root = dirname(fileURLToPath(import.meta.url));
const library = join(root, '../../apps/server/library');
const sources: { id: string; file: string; sha256: string }[] = JSON.parse(readFileSync(join(root, 'sources.json'), 'utf8')).files;
const sha = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');
const file = join(library, 'packs.json');
const manifest = JSON.parse(readFileSync(file, 'utf8'));
const verify = process.argv.includes('--verify');

function strong(tag: string, prefix: string) {
  const n = tag.match(new RegExp(prefix + '(\\d{4})'))?.[1];
  return n && Number(n) > 0 && Number(n) <= (prefix === 'G' ? 5624 : 8674) ? prefix + Number(n) : '';
}

function word(fields: string[], ot: boolean): InterlinearWord | null {
  const [ref, text, reading, gloss, tags, , variants] = fields;
  const type = ref.split('=')[1] || '';
  if (ot) {
    // Leningrad, read (Qere), restored parallels. Drop editorial morpheme separators.
    if (!text || !/^[LQR]/.test(type)) return null;
    return [text.replace(/[\\/]/g, ''), reading.replaceAll('/', ''), gloss.replace(/\/\s*/g, ' ').trim(), strong(tags.split('{')[1] || fields[8] || '', 'H')];
  }
  // K/k means a reading associated with the KJV. Parentheses refer to a variant
  // in the same row. A variant can group several words, so don't assign a single
  // dictionary link to such a phrase. Preserve STEP's order and pointing.
  if (!/k/i.test(type)) return null;
  if (/\(k\)/i.test(type)) {
    const alt = variants.split('¦').find(v => /\(t=/i.test(v));
    if (!alt) return null; // e.g. remaining tokens of an already grouped phrase
    const m = alt.trim().match(/^(.+?) \([tT]=([^)]+)\)\s*(.*?) - (.+?) in:/);
    if (!m) throw Error('Unexpected traditional reading at ' + ref + ': ' + alt);
    return [m[1], m[2], m[3], m[4].includes('+') ? '' : strong(m[4], 'G')];
  }
  const m = text.match(/^(.+?)\s+\((.+)\)$/);
  if (!m) throw Error('Unexpected Greek at ' + ref + ': ' + text);
  return [m[1].replaceAll('¶', ''), m[2], reading.replaceAll('ˍ', ''), strong(gloss, 'G')];
}

function build(testament: 'OT' | 'NT', ranges: string[]) {
  const ot = testament === 'OT';
  const words: InterlinearPack = {};
  let count = 0;
  for (const range of ranges) {
    const src = sources.find(s => s.id === 'step-' + range)!;
    const bytes = readFileSync(join(root, '.cache', src.file));
    if (sha(bytes) !== src.sha256) throw Error('Unverified ' + src.file);
    for (const line of bytes.toString('utf8').split(/\r?\n/)) {
      const ref = line.match(/^(\w{3})\.(\d+)\.(\d+)([^\t#]*)#/);
      if (!ref) continue;
      const book = BOOK_BY_ID[ref[1].toUpperCase()];
      const [, c, v] = ref[4].match(/\[(\d+)\.(\d+)\]/) ?? ref.slice(1);
      if (!book || book.t !== testament) throw Error('Unexpected book ' + ref[1]);
      const w = word(line.split('\t'), ot);
      if (!w) continue;
      (words[vid(book.n, +c, +v)] ??= []).push(w);
      count++;
    }
  }
  const missing: string[] = [];
  for (const book of BOOKS.filter(b => b.t === testament)) {
    for (let c = 1; c <= book.chapters; c++) {
      for (let v = 1; v <= verseCount(book.n, c); v++) {
        if (!words[vid(book.n, c, v)]) missing.push(`${book.id} ${c}:${v}`);
      }
    }
  }
  if (missing.length) throw Error('Missing interlinear verses: ' + missing.slice(0, 15).join(', '));
  const expected = ot ? 305478 : 140897;
  if (count !== expected) throw Error(`Check the ${testament} word count (${count}, expected ${expected})`);
  if (ot) {
    if (words[vid(19, 23, 0)]?.[0][3] !== 'H4210' || words[vid(19, 23, 1)][0][3] !== 'H3068'
      || words[vid(1, 1, 1)][0][3] !== 'H7225') throw Error('Check Hebrew titles and word tags');
  } else {
    if (!words[vid(40, 1, 10)].some(w => w[3] === 'G300') || !words[vid(62, 5, 7)].some(w => w[3] === 'G3056')
      || !words[vid(43, 3, 16)].some(w => w[3] === 'G25')) throw Error('Check traditional Greek readings and word tags');
  }
  console.log(testament, count, 'word groups. All KJV verse numbers covered.');
  const raw = Buffer.from(JSON.stringify(words));
  const data = gzipSync(raw, { level: 9 });
  const id = 'interlinear-' + testament.toLowerCase();
  const target = join(library, id + '.json.gz');
  if (verify) {
    if (!data.equals(readFileSync(target)) || manifest.packs.find((p: { id: string }) => p.id === id)?.sha256 !== sha(data))
      throw Error('Rebuild the word guides with pnpm data:interlinear');
    return;
  }
  writeFileSync(target, data);
  manifest.packs = manifest.packs.filter((p: { id: string }) => p.id !== id);
  manifest.packs.push({
    id, required: false, name: ot ? 'Hebrew interlinear' : 'Greek interlinear',
    description: (ot ? 'Old Testament Hebrew and Aramaic' : 'New Testament Greek') + ' with transliterations and English glosses.',
    bytes: data.length, raw: raw.length, sha256: sha(data),
    license: 'CC BY 4.0 https://creativecommons.org/licenses/by/4.0/',
    credit: 'STEPBible.org, Tyndale House, Cambridge. ' + (ot ? 'TAHOT (L, Q, R)' : 'TAGNT (K readings in STEP order)') + ' adapted into verse groups with simplified tags and punctuation.',
    url: 'https://STEPBible.github.io/STEPBible-Data/',
  });
}
build('OT', ['Gen-Deu', 'Jos-Est', 'Job-Sng', 'Isa-Mal']);
build('NT', ['Mat-Jhn', 'Act-Rev']);
if (!verify) writeFileSync(file, JSON.stringify(manifest, null, 2));
