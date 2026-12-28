// Optional maintainer tool. Rebuild the checked-in word locations with Tesseract 5
// (English). This is only a way to locate print, never a source of event dates.
import { execFileSync } from 'node:child_process';
import { mkdtemp, rm, readFile, writeFile, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';

const scratch = await mkdtemp(join(tmpdir(), 'adams-'));
const size = 1700, overlap = 86;
const hits = new Map();
function add(tsv, col, row) {
  const origin = n => Math.max(0, n * size - overlap);
  for (const line of tsv.split('\n')) {
    const fields = line.split('\t');
    if (fields[0] !== '5') continue;
    const [left, top, w, h, confidence] = fields.slice(6, 11).map(Number);
    const word = fields[11].toLowerCase().replace(/^[^a-z]+|[^a-z]+$/g, '');
    if (confidence < 72 || !/^[a-z]{3,24}$/.test(word) || h < 10 || w < 20) continue;
    const x = origin(col) + left, y = origin(row) + top;
    const seen = hits.get(word) ?? [];
    if (!seen.some(([a,b]) => Math.abs(a - x) < 12 && Math.abs(b - y) < 9)) seen.push([x,y,w,h]);
    hits.set(word, seen);
  }
}

try {
  const path = name => new URL(name, import.meta.url);
  const sheet = JSON.parse(await readFile(path('../web/src/atlas/adams-sheet.json'), 'utf8'));
  const source = await readFile(path('../../packages/bible-data/.cache/adams-1881.jpg'));
  await sharp(source, { limitInputPixels: sheet.width * sheet.height }).greyscale().linear(1.3, -30)
    .png({ compressionLevel: 1 }).tile({ size, overlap, depth: 'one' }).toFile(join(scratch, 'ocr'));
  const folder = join(scratch, 'ocr_files', '0');
  const files = (await readdir(folder)).filter(name => name.endsWith('.png')).sort();
  for (const mode of ['11', '6']) {
    for (const name of files) {
      const [col, row] = name.split('.')[0].split('_').map(Number);
      const tsv = execFileSync('tesseract', [join(folder, name), 'stdout', '-l', 'eng', '--psm', mode, 'tsv'],
        { encoding: 'utf8', env: { ...process.env, OMP_THREAD_LIMIT: '1' } });
      add(tsv, col, row);
    }
  }
  const words = Array.from(hits.keys()).sort().flatMap(word => hits.get(word).sort(([x],[y]) => x-y).map(r => [word,...r]));
  await writeFile(path('../web/src/atlas/adams-words.json'), '[\n' + words.map(row => JSON.stringify(row)).join(',\n') + '\n]\n');
  console.log(words.length + ' word locations, ' + hits.size + ' distinct words');
} finally {
  await rm(scratch, { recursive: true, force: true });
}
