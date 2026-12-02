// Prints the KJV text of one or more references, for writers checking a quotation:  pnpm verse "John 3:16" "Romans 8:28-39"
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { BOOKS, parseRefList, vid, verseText, type BiblePack } from '../shared/src/index';
const pack: BiblePack = JSON.parse(gunzipSync(readFileSync('apps/server/library/kjv.json.gz')).toString('utf8'));
const plain = new Map<number, [string, string]>();
for (const b of BOOKS) pack.text[b.id].forEach((c, ci) => c.v.forEach((v, vi) => plain.set(vid(b.n, ci + 1, vi + 1), [`${b.name} ${ci + 1}:${vi + 1}`, verseText(v)])));
for (const ref of process.argv.slice(2)) for (const p of parseRefList(ref)) for (const [id, [r, t]] of plain) if (id >= p.start && id <= p.end) console.log(`${r} ${t}`);
