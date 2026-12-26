// Optional, independently numbered reference texts. Never replace a missing reading with KJV.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync, gunzipSync } from 'node:zlib';
import { strFromU8, unzipSync } from 'fflate';
import { verseCount } from '../shared/src/refs';
import type { OTSource, OTTexts } from '../shared/src/ot-texts';
import { locations, otBooks, readSource } from './ot-texts-lib';

const root = dirname(fileURLToPath(import.meta.url));
const library = join(root, '../../apps/server/library');
const sources: { id: string; file: string; sha256: string }[] = JSON.parse(readFileSync(join(root, 'sources.json'), 'utf8')).files;
const sha = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');

function source(id: string, total: number): OTSource {
  const info = sources.find(s => s.id === 'study-' + id)!;
  const data = readFileSync(join(root, '.cache', info.file));
  if (sha(data) !== info.sha256) throw Error('Unverified source ' + id);
  const text: OTSource = id === 'peshitta' ? JSON.parse(gunzipSync(data).toString('utf8')) : {};
  let count = 0;
  for (const [file, bytes] of Object.entries(id === 'peshitta' ? {} : unzipSync(data))) {
    const usfm = strFromU8(bytes).replace(/^\uFEFF/, '');
    const code = usfm.match(/^\\id (\w{3})\b/)?.[1];
    if (!code || text[code] || code !== file.slice(3, 6)) throw Error('Unexpected book ' + file);
    const chapters = readSource(usfm);
    // This is a comparison with the 39 OT books, including the longer Greek forms.
    if (code === 'PSA') delete chapters[151];
    if (code === 'EZR' && chapters[11]) {
      text.NEH = {};
      for (let n = 11; n <= 23; n++) {
        text.NEH[n] = chapters[n];
        delete chapters[n];
      }
    }
    text[code === 'ESG' ? 'EST' : code === 'DAG' ? 'DAN' : code] = chapters;
  }
  if (Object.keys(text).length !== 39) throw Error(id + ' needs all 39 books');
  for (const book of otBooks) {
    const chapters = text[book.id];
    const n = Object.keys(chapters).length;
    if (n !== (id === 'engjps' ? book.chapters : book.id === 'JOL' ? 4 : book.id === 'MAL' ? 3 : book.chapters))
      throw Error(id + ' chapter count in ' + book.id + ': ' + n);
    for (const [ch, verses] of Object.entries(chapters)) {
      if (id === 'engjps' && (verses.length !== verseCount(book.n, +ch) || verses.some(([v], i) => +v !== i + 1)))
        throw Error('JPS numbering changed in ' + book.id + ' ' + ch);
      count += verses.length;
    }
  }
  console.log(info.file, count, 'verse labels');
  if (count !== total) throw Error('Unexpected verse total for ' + id);
  return text;
}
const syriac = source('peshitta', 23076);
const jps = source('engjps', 23145);
const hebrew = source('hbo', 23213);
const brenton = source('eng-brenton', 23249);
const greek = source('grcbrent', 23228);
const index = locations(readFileSync(join(root, 'ot-numbering.txt'), 'utf8'), hebrew, brenton);
const pack: OTTexts = { jps, hebrew, brenton, greek, syriac, locations: index };
const raw = Buffer.from(JSON.stringify(pack));
const data = gzipSync(raw, { level: 9 });
const id = 'ot-texts';
const target = join(library, id + '.json.gz');
const file = join(library, 'packs.json');
const manifest = JSON.parse(readFileSync(file, 'utf8'));
if (process.argv.includes('--verify')) {
  if (!data.equals(readFileSync(target)) || manifest.packs.find((p: { id: string }) => p.id === id)?.sha256 !== sha(data))
    throw Error('Rebuild the comparison library with pnpm data:ot');
} else {
  writeFileSync(target, data);
  manifest.packs = manifest.packs.filter((p: { id: string }) => p.id !== id);
  manifest.packs.push({ id, name: 'Old Testament comparisons', required: false,
    description: 'JPS 1917, Masoretic Hebrew, Syriac Peshitta and Brenton’s English and Greek Septuagint.',
    bytes: data.length, raw: raw.length, sha256: sha(data), license: 'Syriac text reformatted from ETCBC/peshitta (CC BY-NC 4.0, https://creativecommons.org/licenses/by-nc/4.0/). Other texts public domain. Numbering guide adapted from SIL Global (MIT).',
    credit: 'Jewish Publication Society, L. C. L. Brenton, eBible.org and ETCBC (van Peursen et al., 2018, https://doi.org/10.5281/zenodo.1464757)', url: 'https://ebible.org/Scriptures/' });
  writeFileSync(file, JSON.stringify(manifest, null, 2));
}
