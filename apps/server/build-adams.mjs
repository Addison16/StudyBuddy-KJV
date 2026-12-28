// Make the full sheet readable on a phone without decoding a 268-megapixel JPEG.
// Run at build time only. No scan requests go to Wikimedia from the reader.
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { mkdir, readFile, readdir, rm, rename } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const path = relative => fileURLToPath(new URL(relative, import.meta.url));
const json = async relative => JSON.parse(await readFile(path(relative), 'utf8'));
const sheet = await json('../web/src/atlas/adams-sheet.json');
const source = (await json('../../packages/bible-data/sources.json')).files.find(s => s.id === 'adams-1881');
const file = path('../../packages/bible-data/.cache/' + source.file);
const hash = createHash('sha256');
for await (const chunk of createReadStream(file)) hash.update(chunk);
if (hash.digest('hex') !== source.sha256 || sheet.directory !== 'adams-' + source.sha256.slice(0, 8))
  throw new Error('Adams scan or cache version does not match the pinned source.');

const dest = path('../web/public/assets/' + sheet.directory);
const scratch = dest + '-building';
const { width, height, size, overlap } = sheet;
sharp.concurrency(Math.min(4, sharp.concurrency()));
const plate = sharp(file, { limitInputPixels: width * height });
const info = await plate.metadata();
if (info.width !== width || info.height !== height) throw new Error('Unexpected chart dimensions.');
await rm(scratch, { recursive: true, force: true });
await mkdir(scratch, { recursive: true });
await plate.jpeg({ quality: 84 }).tile({ size, overlap, depth: 'onepixel' }).toFile(scratch + '/chart');
const base = scratch + '/chart_files';
const top = Math.ceil(Math.log2(Math.max(width, height)));
let count = 0;
for (let level = 0; level <= top; level++) {
  const span = size * 2 ** (top - level);
  const files = new Set(await readdir(base + '/' + level));
  for (let y = 0; y < Math.ceil(height / span); y++) {
    for (let x = 0; x < Math.ceil(width / span); x++) {
      if (!files.has(x + '_' + y + '.jpeg')) throw new Error('Missing chart tile at ' + [level, x, y]);
      count++;
    }
  }
}
// Only publish tiles. The viewer builds its descriptor from the shared dimensions.
await rm(base + '/vips-properties.xml', { force: true });
await rm(dest, { recursive: true, force: true });
await rename(base, dest);
await rm(scratch, { recursive: true, force: true });
console.log('Adams 1881 · ' + count + ' tiles verified across ' + (top + 1) + ' zoom levels.');
