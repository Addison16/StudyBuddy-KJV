// The checksum of what is inside a download, for publishers that re-pack files without changing them.
// CrossWire re-zipped its Matthew Henry module on 2026-12-03 with the same notes inside, which changed
// the zip's checksum and stopped every build. For sources with a contentSha256 in sources.json, a new zip
// (or .gz) whose contents are byte-for-byte the same as the checked ones is accepted; anything else is not.
//   zip: SHA-256 over "name sha256\n" for every file under dataPath (or every file), sorted by name;
//        with contentMatch, only the files whose names match it (eBible rebuilds its zips every night
//        with a freshly dated copyright page beside the unchanged USFM)
//   gz:  SHA-256 of the unpacked bytes
import { createHash } from 'node:crypto';
import { gunzipSync } from 'node:zlib';
import { unzipSync } from 'fflate';

const sha = (b: Uint8Array) => createHash('sha256').update(b).digest('hex');

export function contentSha256(file: string, bytes: Uint8Array, dataPath?: string, contentMatch?: string): string {
  if (/\.gz$/i.test(file)) return sha(gunzipSync(bytes));
  if (/\.zip$/i.test(file)) {
    const files = unzipSync(bytes);
    const names = Object.keys(files).filter((n) => !n.endsWith('/') && (!dataPath || n.toLowerCase().startsWith(dataPath.toLowerCase())) && (!contentMatch || new RegExp(contentMatch).test(n))).sort();
    return sha(Buffer.from(names.map((n) => `${n} ${sha(files[n])}\n`).join('')));
  }
  return sha(bytes);
}
