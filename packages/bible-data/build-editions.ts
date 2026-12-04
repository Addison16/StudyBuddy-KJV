// Builds the two extra Bibles a reader can switch to: the KJV as Cambridge printed it about 1920, and
// the AV 1611 in its original spelling. Run after build-bible.ts: it reads the default KJV pack to borrow
// paragraph breaks and to check against, and adds its packs to packs.json.
// Output: apps/server/library/{kjv-cambridge,av1611}.json.gz and their entries in packs.json.
// Every check that matters for accuracy is in verify-editions.ts; this file stops only on things that
// mean the source is not the file that was checked.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync, gzipSync } from 'node:zlib';
import { strFromU8, unzipSync } from 'fflate';
import { editionById } from '../shared/src/editions';
import type { BiblePack } from '../shared/src/types';
import { parseCambridge, parse1611, type Src1611 } from './editions-lib';

const here = dirname(fileURLToPath(import.meta.url));
const cache = join(here, '.cache');
const out = join(here, '../../apps/server/library');
type Source = { id: string; file: string; license: string; credit: string; innerFile?: string; innerSha256?: string; dataPath?: string };
const sources = JSON.parse(readFileSync(join(here, 'sources.json'), 'utf8')).files as Source[];
const src = (id: string) => sources.find((s) => s.id === id)!;
const sha = (b: Uint8Array) => createHash('sha256').update(b).digest('hex');

function fail(msg: string): never {
  console.error(`BUILD FAILED: ${msg}`);
  process.exit(1);
}

const base = JSON.parse(gunzipSync(readFileSync(join(out, 'kjv.json.gz'))).toString('utf8')) as BiblePack;

// ---------------------------------------------------------------- KJV, Cambridge edition
console.log('KJV – Cambridge edition');
const cam = src('kjv-cambridge');
const camZip = unzipSync(readFileSync(join(cache, cam.file)));
const csv = camZip[cam.innerFile!];
if (!csv) fail(`${cam.file} has no ${cam.innerFile}`);
if (sha(csv) !== cam.innerSha256) fail(`${cam.innerFile} checksum ${sha(csv)} is not the checked ${cam.innerSha256}`);
const camText = parseCambridge(strFromU8(csv), base);
console.log(`  ${camText.stats.verses} verses, ${camText.stats.italic} italic runs, ${camText.stats.titles} psalm titles, ${camText.stats.subscriptions} subscriptions, ${camText.stats.letters} Psalm 119 letters`);

// ---------------------------------------------------------------- AV 1611
console.log('AV 1611');
const av = src('av1611');
const avZip = unzipSync(readFileSync(join(cache, av.file)));
const files: Src1611 = {};
for (const [name, bytes] of Object.entries(avZip)) {
  const i = name.indexOf(av.dataPath!);
  if (i >= 0 && name.endsWith('.xml')) files[name.slice(i + av.dataPath!.length)] = strFromU8(bytes);
}
const master = Object.entries(avZip).find(([n]) => n.endsWith('/KJV_1611.xml'));
if (!master) fail('the 1611 archive has no KJV_1611.xml');
const fixes = JSON.parse(readFileSync(join(here, 'edition-variants.json'), 'utf8')).av1611.corrections;
const avText = parse1611(strFromU8(master[1]), files, base, fixes);
console.log(`  ${avText.stats.books} books (${avText.stats.apocrypha} of the Apocrypha), ${avText.stats.verses} verses, ${avText.stats.titles} psalm titles, ${avText.stats.summaries} chapter contents lines, ${avText.stats.subscriptions} subscriptions`);
console.log(`  transcription errors corrected (each checked against a scan): ${avText.stats.corrected}`);
console.log(`  divine names put back in capitals where the 1769 text prints them so: ${avText.stats.ndRestored}`);

// ---------------------------------------------------------------- write
function writePack(id: string, pack: BiblePack) {
  const gz = gzipSync(Buffer.from(JSON.stringify(pack)), { level: 9 });
  writeFileSync(join(out, `${id}.json.gz`), gz);
  return { bytes: gz.length, raw: JSON.stringify(pack).length, sha256: createHash('sha256').update(gz).digest('hex') };
}
const camPack: BiblePack = { format: 1, source: cam.credit, edition: 'kjv-cambridge', text: camText.text };
const avPack: BiblePack = { format: 1, source: av.credit, edition: 'av1611', text: avText.text };
const manifestPath = join(out, 'packs.json');
const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as { packs: { id: string }[] };
manifest.packs = manifest.packs.filter((p) => p.id !== 'kjv-cambridge' && p.id !== 'av1611');
for (const [pack, s] of [[camPack, cam], [avPack, av]] as const) {
  const e = editionById(pack.edition);
  const w = writePack(e.pack, pack);
  manifest.packs.push({ id: e.pack, name: e.name, required: false, edition: e.id, description: e.description, ...w, license: s.license, credit: s.credit } as { id: string });
  console.log(`  ${e.pack}.json.gz ${(w.bytes / 1024 / 1024).toFixed(2)} MB`);
}
writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));
console.log('Done.');
