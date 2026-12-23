// Downloads the pinned source files into packages/bible-data/.cache and checks each against its pinned
// SHA-256. A mismatch stops the fetch: publishers do re-issue files, and a re-issued Bible text or
// notes file must be checked (pnpm data:verify) before its new checksum is written into sources.json.
//   pnpm data:fetch            the files the app is built from
//   pnpm data:fetch --verify   also the independent copies used only by the accuracy checks
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { get as httpGet } from 'node:http';
import { get as httpsGet } from 'node:https';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';
import { contentSha256 } from './content-sha';

const here = dirname(fileURLToPath(import.meta.url));
const cache = join(here, '.cache');
mkdirSync(cache, { recursive: true });
// local: a file kept with the code (a snapshot or a hand-made list), copied instead of downloaded.
// contentSha256: see content-sha.ts. A re-packed download with the same contents is accepted.
type Source = { id: string; file: string; url: string; sha256: string; local?: string; contentSha256?: string; dataPath?: string; contentMatch?: string };
const sources = JSON.parse(readFileSync(join(here, 'sources.json'), 'utf8')) as { files: Source[]; verify: Source[] };
const list = process.argv.includes('--verify') ? [...sources.files, ...sources.verify] : sources.files;

// Zenodo answers 403 to Node's default user agent ("node"), and the Docker build has no curl to fall back on.
const HEADERS = { 'user-agent': 'StudyBuddy-KJV-data-fetch', 'accept-encoding': 'identity' };

// A stalled mirror can keep an otherwise healthy build open indefinitely.
// Share one deadline across redirects and compressed-byte fallback per try.
const downloadSeconds = 180;
/** Read the original bytes even when the server adds Content-Encoding. */
function rawGet(url: string, signal: AbortSignal, hops = 5): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const get = url.startsWith('https:') ? httpsGet : httpGet;
    get(url, { headers: HEADERS, signal }, (res) => {
      if (res.statusCode && res.statusCode >= 300 && res.statusCode < 400 && res.headers.location && hops > 0) {
        res.resume();
        return resolve(rawGet(new URL(res.headers.location, url).toString(), signal, hops - 1));
      }
      if (res.statusCode !== 200) return reject(new Error(`HTTP ${res.statusCode}`));
      const parts: Buffer[] = [];
      res.on('data', (c: Buffer) => parts.push(c));
      res.on('end', () => resolve(Buffer.concat(parts)));
      res.on('error', reject);
    }).on('error', reject);
  });
}

/** Downloads with a few tries: a host can drop one connection (CrossWire did during a CI build), and the Docker build has no curl to fall back on. */
async function download(url: string): Promise<Buffer> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await downloadOnce(url);
    } catch (err) {
      if (attempt >= 4) throw err;
      console.warn(`  try ${attempt} failed (${(err as Error).message}), trying again`);
      await new Promise((r) => setTimeout(r, 2000 * attempt));
    }
  }
}

async function downloadOnce(url: string): Promise<Buffer> {
  try {
    const signal = AbortSignal.timeout(downloadSeconds * 1000);
    const res = await fetch(url, { headers: HEADERS, signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    // Some servers label a .gz file "Content-Encoding: gzip", and fetch then hands back the unpacked
    // bytes, which can never match the pinned checksum. curl keeps the bytes exactly as sent.
    const enc = res.headers.get('content-encoding');
    if (enc && enc !== 'identity') {
      await res.body?.cancel();
      return await rawGet(url, signal);
    }
    return Buffer.from(await res.arrayBuffer());
  } catch (err) {
    // Some networks only allow traffic through a proxy that curl honours and Node's fetch does not.
    console.warn(`  fetch failed (${(err as Error).message}), trying curl`);
    try {
      return execFileSync('curl', ['-sSfL', '--max-time', String(downloadSeconds), url], { maxBuffer: 128 * 1024 * 1024 });
    } catch (e) {
      // No curl (as in the Docker build): report the download's own error.
      if ((e as NodeJS.ErrnoException).code === 'ENOENT') throw err;
      throw e;
    }
  }
}

const sha = (b: Buffer) => createHash('sha256').update(b).digest('hex');
const bad: string[] = [];
for (const s of list) {
  const target = join(cache, s.file);
  if (s.local) {
    const kept = readFileSync(join(here, s.local));
    // A plain text file may be kept gzipped; the checksum is of the text itself.
    const bytes = s.local.endsWith('.gz') && !s.file.endsWith('.gz') ? gunzipSync(kept) : kept;
    if (sha(bytes) !== s.sha256) bad.push(`${s.local}: checksum ${sha(bytes)} differs from the pinned ${s.sha256}. It is kept with the code, so it was changed here: check it, then update its sha256.`);
    else {
      writeFileSync(target, bytes);
      console.log(`  ${s.file} ok (kept with the code)`);
    }
    continue;
  }
  // A copy kept from an earlier run (or restored from CI's cache) that no longer matches the pin is
  // left over from before a re-issue was checked and accepted: drop it and download the file again.
  // The new download is checked against the pin like any other.
  if (existsSync(target)) {
    const kept = readFileSync(target);
    if (sha(kept) !== s.sha256 && !(s.contentSha256 && contentSha256(s.file, kept, s.dataPath, s.contentMatch) === s.contentSha256)) {
      console.log(`  ${s.file}: the copy kept from an earlier run is not the pinned one. Downloading it again.`);
      unlinkSync(target);
    }
  }
  if (!existsSync(target)) {
    console.log(`Downloading ${s.id} from ${s.url}`);
    const bytes = await download(s.url);
    if (sha(bytes) !== s.sha256 && s.contentSha256 && contentSha256(s.file, bytes, s.dataPath, s.contentMatch) === s.contentSha256) {
      console.log(`  ${s.file}: the publisher re-packed the file (new checksum ${sha(bytes)}), but every file inside is the same as the checked copy. Accepted.`);
      writeFileSync(`${target}.part`, bytes);
      renameSync(`${target}.part`, target);
      continue;
    }
    if (sha(bytes) !== s.sha256) {
      // Keep the new file beside the cache for review, but never where the build will read it.
      writeFileSync(`${target}.unverified`, bytes);
      bad.push(`${s.file}: downloaded checksum ${sha(bytes)} differs from the pinned ${s.sha256}. Saved as ${s.file}.unverified for review.`);
      continue;
    }
    writeFileSync(`${target}.part`, bytes);
    renameSync(`${target}.part`, target);
  }
  const have = readFileSync(target);
  const sum = sha(have);
  if (sum !== s.sha256 && s.contentSha256 && contentSha256(s.file, have, s.dataPath, s.contentMatch) === s.contentSha256) console.log(`  ${s.file} ok (re-packed, same contents)`);
  else if (sum !== s.sha256) bad.push(`${s.file}: checksum ${sum} differs from the pinned ${s.sha256}.`);
  else console.log(`  ${s.file} ok`);
}
if (bad.length) {
  console.error('\nFETCH FAILED: a source file is not the one that was checked.');
  for (const b of bad) console.error(`  ${b}`);
  console.error('\nIf the publisher has re-issued the file, run the accuracy checks on it (pnpm data:verify) and only then update its sha256 in packages/bible-data/sources.json.');
  process.exit(1);
}
