// Writes a .br and .gz beside every text file in dist, which the server sends in place of the full file.
// Runs after vite build, so the service worker's list of files to keep offline does not include them.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { brotliCompressSync, gzipSync } from 'node:zlib';

const dist = new URL('./dist/', import.meta.url).pathname;
let before = 0, after = 0;
for (const name of readdirSync(dist, { recursive: true })) {
  if (!/\.(m?js|css|html|svg|json|webmanifest)$/.test(name)) continue;
  const file = join(dist, name);
  const bytes = readFileSync(file);
  if (bytes.length < 1024) continue;
  const br = brotliCompressSync(bytes);
  writeFileSync(`${file}.br`, br);
  writeFileSync(`${file}.gz`, gzipSync(bytes, { level: 9 }));
  before += bytes.length;
  after += br.length;
}
console.log(`Compressed the web app: ${Math.round(before / 1024)} KB to ${Math.round(after / 1024)} KB.`);
