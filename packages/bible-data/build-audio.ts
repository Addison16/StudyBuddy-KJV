// Copies the index of human-voice recordings (audio-librivox.json, made by index-audio.ts) into the
// server's library as audio.json, after checking it covers every chapter in order.
// Output: apps/server/library/audio.json
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BOOKS } from '../shared/src/books';
import type { AudioIndex } from '../shared/src/audio';

const here = dirname(fileURLToPath(import.meta.url));
const src = JSON.parse(readFileSync(join(here, 'audio-librivox.json'), 'utf8')) as AudioIndex;
const fail = (m: string) => {
  console.error(`audio-librivox.json: ${m}`);
  process.exit(1);
};
let n = 0;
let approx = 0;
for (const b of BOOKS) {
  const list = src.chapters[b.id];
  if (!list || list.length !== b.chapters) fail(`${b.name} has ${list?.length ?? 0} of ${b.chapters} chapters`);
  list.forEach((e, i) => {
    if (!e?.u || !/^https:\/\/archive\.org\/download\//.test(e.u)) fail(`${b.name} ${i + 1} has no archive.org address`);
    if (e.s !== undefined && e.e !== undefined && e.e <= e.s) fail(`${b.name} ${i + 1} ends before it starts`);
    if (!src.projects[e.p]) fail(`${b.name} ${i + 1} names an unknown recording`);
    n++;
    if (e.approx) approx++;
  });
}
writeFileSync(join(here, '../../apps/server/library/audio.json'), JSON.stringify(src));
console.log(`Recordings ok: ${n} chapters from ${Object.keys(src.projects).length} LibriVox recordings (${approx} chapter starts approximate).`);
