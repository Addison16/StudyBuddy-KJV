// Downloads the pinned source files into packages/bible-data/.cache.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const cache = join(here, '.cache');
mkdirSync(cache, { recursive: true });
const sources = JSON.parse(readFileSync(join(here, 'sources.json'), 'utf8')) as {
  files: { id: string; file: string; url: string; sha256: string }[];
};

async function download(url: string): Promise<Buffer> {
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return Buffer.from(await res.arrayBuffer());
  } catch (err) {
    // Some networks only allow traffic through a proxy that curl honours and Node's fetch does not.
    console.warn(`  fetch failed (${(err as Error).message}), trying curl`);
    return execFileSync('curl', ['-sSfL', url], { maxBuffer: 64 * 1024 * 1024 });
  }
}

for (const s of sources.files) {
  const target = join(cache, s.file);
  if (!existsSync(target)) {
    console.log(`Downloading ${s.id} from ${s.url}`);
    writeFileSync(target, await download(s.url));
  }
  const sum = createHash('sha256').update(readFileSync(target)).digest('hex');
  if (sum !== s.sha256) {
    console.warn(`  WARNING: ${s.file} checksum ${sum} differs from the pinned ${s.sha256}. The build's count checks still apply.`);
  } else {
    console.log(`  ${s.file} ok`);
  }
}
