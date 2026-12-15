// Checks the other translations (build-translations.ts) before a release. Fails on anything that would
// put the wrong words on a verse:
//   - every pack has every KJV book, chapter and verse, and every verse has words or says why not;
//   - no USFM markup is left in the text;
//   - known verses read as the printed translation does (by number, and where the verses were placed
//     by their words: Psalms, Job, Daniel, Joel and the books whose chapters the Vulgate divides
//     differently);
//   - the verses a translation leaves out are exactly the ones listed below, so a changed source
//     cannot add or lose a verse unnoticed;
//   - verses placed by their words match the KJV verse well on average;
//   - the extra books are present in the Douay-Rheims source and absent from every Bible pack.
// Rebuilding a pack from the pinned sources gives the same pack, so what ships is what was checked.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';
import { strFromU8, unzipSync } from 'fflate';
import { BOOKS } from '../shared/src/books';
import { APOCRYPHA, editionById } from '../shared/src/editions';
import { VERSE_COUNTS } from '../shared/src/versecounts';
import type { BiblePack, Chapter } from '../shared/src/types';
import { plainOf } from './editions-lib';
import { TRANSLATIONS, buildTranslation, hasText } from './translations-lib';

const here = dirname(fileURLToPath(import.meta.url));
const lib = join(here, '../../apps/server/library');
const sources = JSON.parse(readFileSync(join(here, 'sources.json'), 'utf8')).files as { id: string; file: string }[];
const base = JSON.parse(gunzipSync(readFileSync(join(lib, 'kjv.json.gz'))).toString('utf8')) as BiblePack;
const problems: string[] = [];
const fail = (m: string) => problems.push(m);

/** Words each translation prints at these places, from its printed text. "title" is the psalm title. */
const KNOWN: Record<string, [string, string][]> = {
  geneva: [
    ['GEN 1:1', 'In the beginning God created the heauen and the earth.'],
    ['PSA 23:1', 'The Lord is my shepheard, I shall not want.'],
    ['PSA 3:title', 'A Psalme of Dauid, when he fled from his sonne Absalom.'],
    ['PSA 3:1', 'Lord, howe are mine aduersaries increased?'],
    ['NUM 13:1', 'And the Lord spake vnto Moses, saying,'],
    ['JOB 41:1', 'Canst thou drawe out Liuiathan with an hooke'],
    ['DAN 4:1', 'Nebuchad-nezzar King vnto all people'],
    ['JHN 3:16', 'For God so loued the worlde'],
    ['PSA 119:9', 'Wherewith shall a yong man redresse his waie?'],
  ],
  webster: [
    ['GEN 1:1', 'In the beginning God created the heaven and the earth.'],
    ['PSA 23:title', 'A Psalm of David.'],
    ['PSA 23:1', 'The LORD is my shepherd; I shall not want.'],
    ['JHN 3:16', 'For God so loved the world, that he gave his only-begotten Son'],
  ],
  ylt: [
    ['GEN 1:1', 'In the beginning of God\'s preparing the heavens and the earth'],
    ['PSA 23:1', 'Jehovah [is] my shepherd, I do not lack,'],
    ['JHN 3:16', 'for God did so love the world, that His Son'],
  ],
  darby: [
    ['GEN 1:1', 'In the beginning God created the heavens and the earth.'],
    ['PSA 23:1', 'Jehovah is my shepherd; I shall not want.'],
    ['JHN 3:16', 'For God so loved the world, that he gave his only-begotten Son'],
  ],
  dra: [
    ['GEN 1:1', 'In the beginning God created heaven, and earth.'],
    ['PSA 23:title', 'A psalm for David.'],
    ['PSA 23:1', 'The Lord ruleth me: and I shall want nothing.'],
    ['PSA 51:1', 'Have mercy on me, O God, according to thy great mercy.'],
    ['PSA 100:2', 'Sing joyfully to God, all the earth'],
    ['PSA 119:1', 'Blessed are the undefiled in the way'],
    ['PSA 147:12', 'Praise the Lord, O Jerusalem'],
    ['JOB 41:1', 'Canst thou draw out the leviathan with a hook'],
    ['DAN 3:25', 'Behold I see four men loose'],
    ['DAN 4:1', 'Nabuchodonosor the king, to all peoples'],
    ['MAL 4:1', 'For behold the day shall come kindled as a furnace'],
    ['JHN 3:16', 'For God so loved the world, as to give his only begotten Son'],
    ['1JN 5:7', 'the Father, the Word, and the Holy Ghost'],
    // The Vulgate's order is the other way round in these two pairs.
    ['MAT 5:4', 'Blessed are they that mourn'],
    ['MAT 5:5', 'Blessed are the meek'],
    ['PHP 1:16', 'And some out of contention preach Christ'],
    ['PHP 1:17', 'Some out of charity'],
    // A verse covering two KJV verses goes on the first ("Salute one another… All the saints salute you").
    ['2CO 13:12', 'Salute one another with a holy kiss'],
  ],
  asv: [
    ['GEN 1:1', 'In the beginning God created the heavens and the earth.'],
    ['PSA 23:1', 'Jehovah is my shepherd; I shall not want.'],
    ['JHN 3:16', 'For God so loved the world, that he gave his only begotten Son'],
  ],
  web: [
    ['GEN 1:1', 'In the beginning, God created the heavens and the earth.'],
    ['PSA 23:1', 'The LORD is my shepherd; I shall lack nothing.'],
    ['ROM 16:25', 'Now to him who is able to establish you'],
    ['JHN 3:16', 'For God so loved the world, that he gave his only born Son'],
  ],
  bsb: [
    ['GEN 1:1', 'In the beginning God created the heavens and the earth.'],
    ['PSA 23:1', 'The LORD is my shepherd; I shall not want.'],
    ['JHN 3:16', 'For God so loved the world that He gave His one and only Son'],
  ],
};

/** The verses each translation leaves out of its text (most give them in a footnote). */
const CRITICAL = ['MAT 17:21', 'MAT 18:11', 'MAT 23:14', 'MRK 7:16', 'MRK 9:44', 'MRK 9:46', 'MRK 11:26', 'MRK 15:28', 'LUK 17:36', 'LUK 23:17', 'JHN 5:4', 'ACT 8:37', 'ACT 15:34', 'ACT 24:7', 'ACT 28:29', 'ROM 16:24'];
const LEFT_OUT: Record<string, string[]> = {
  geneva: [], webster: [], ylt: [], dra: [],
  darby: ['MAT 23:14', 'ACT 8:37', 'ACT 15:34'],
  asv: CRITICAL,
  web: ['LUK 17:36', 'ACT 8:37', 'ACT 15:34', 'ACT 24:7'],
  bsb: CRITICAL,
};
/** The lowest average word likeness accepted for verses placed by their words. */
const MIN_LIKENESS: Record<string, number> = { geneva: 0.72, dra: 0.62 };

const at = (pack: BiblePack, ref: string) => {
  const m = ref.match(/^(\w{3}) (\d+):(\d+|title)$/)!;
  const ch: Chapter | undefined = pack.text[m[1]]?.[Number(m[2]) - 1];
  if (!ch) return undefined;
  if (m[3] === 'title') return ch.d ? plainOf(ch.d) : '';
  const v = ch.v[Number(m[3]) - 1];
  return v ? v.x ?? plainOf(v.t) : undefined;
};

for (const cfg of TRANSLATIONS) {
  const e = editionById(cfg.id);
  const label = e.name;
  let pack: BiblePack;
  try {
    pack = JSON.parse(gunzipSync(readFileSync(join(lib, `${e.pack}.json.gz`))).toString('utf8'));
  } catch {
    fail(`${label}: ${e.pack}.json.gz is missing; run pnpm data:translations`);
    continue;
  }
  // Every KJV place, with words or a reason.
  BOOKS.forEach((b, bi) => {
    const chs = pack.text[b.id];
    if (!chs) return fail(`${label}: ${b.name} is missing`);
    if (chs.length !== VERSE_COUNTS[bi].length) fail(`${label}: ${b.name} has ${chs.length} chapters, the KJV ${VERSE_COUNTS[bi].length}`);
    chs.forEach((c, ci) => {
      if (c.v.length !== VERSE_COUNTS[bi][ci]) fail(`${label}: ${b.name} ${ci + 1} has ${c.v.length} verses, the KJV ${VERSE_COUNTS[bi][ci]}`);
      c.v.forEach((v, vi) => {
        if (!hasText(v) && !v.x) fail(`${label}: ${b.id} ${ci + 1}:${vi + 1} is empty and does not say why`);
        if (hasText(v) && v.x) fail(`${label}: ${b.id} ${ci + 1}:${vi + 1} has words and a reason for having none`);
      });
    });
  });
  const allowed = new Set(BOOKS.map((b) => b.id));
  for (const id of Object.keys(pack.text)) if (!allowed.has(id)) fail(`${label}: unexpected book ${id}`);
  // No markup left over.
  const json = JSON.stringify(pack.text);
  const leftover = json.match(/\\\\[a-z]+\d?\*?|\|strong=|\u0003|\\u0003/);
  if (leftover) fail(`${label}: markup left in the text: ${leftover[0]}`);
  // Known verses.
  for (const [ref, words] of KNOWN[cfg.id] ?? []) {
    const got = at(pack, ref);
    if (got === undefined || !got.includes(words)) fail(`${label} ${ref}: expected “${words}”, found “${got ?? 'nothing'}”`);
  }
  // Verses left out.
  const out: string[] = [];
  BOOKS.forEach((b) => pack.text[b.id]?.forEach((c, ci) => c.v.forEach((v, vi) => {
    if (v.x && /leaves this verse out/.test(v.x)) out.push(`${b.id} ${ci + 1}:${vi + 1}`);
  })));
  const want = LEFT_OUT[cfg.id] ?? [];
  if (out.join() !== want.join()) fail(`${label}: leaves out ${out.join(', ') || 'nothing'}; expected ${want.join(', ') || 'nothing'}`);

  // The same pack again from the pinned source.
  const src = sources.find((s) => s.id === cfg.source)!;
  const files: Record<string, string> = {};
  for (const [name, bytes] of Object.entries(unzipSync(readFileSync(join(here, '.cache', src.file))))) if (name.endsWith('.usfm')) files[name] = strFromU8(bytes);
  const again = buildTranslation(cfg, e.short, files, base);
  if (e.id === 'dra' && !at({ ...pack, text: again.text }, 'SUS 1:1')?.includes('Joakim')) fail('Susanna missing from the Douay source');
  for (const id of e.apocryphaBooks ?? []) {
    const a = APOCRYPHA.find((x) => x.id === id)!;
    const n = again.text[id]?.length ?? 0;
    if (n !== a.chapters) fail(`${label}: ${a.name} has ${n} chapters, expected ${a.chapters}`);
    delete again.text[id];
  }
  if (JSON.stringify(again.text) !== json) fail(`${label}: the pack is not what the pinned source builds; run pnpm data:translations`);
  const min = MIN_LIKENESS[cfg.id];
  if (min !== undefined && again.stats.alignScore < min) fail(`${label}: verses placed by their words match the KJV ${Math.round(again.stats.alignScore * 100)}% on average, below ${min * 100}%`);
  console.log(`  ${label}: ${again.stats.verses} verses, ${out.length} left out, ${again.stats.joined.length} joined${again.stats.aligned ? `, placed by words ${Math.round(again.stats.alignScore * 100)}%` : ''}`);
}

if (problems.length) {
  console.error(`\nTRANSLATIONS CHECK FAILED (${problems.length}):`);
  for (const p of problems) console.error(`  ${p}`);
  process.exit(1);
}
console.log('Translations: all checks passed.');
