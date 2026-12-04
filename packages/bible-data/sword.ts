// Reads compressed SWORD modules (zText, zCom and zCom4, KJV versification) from CrossWire's raw zip packages.
// Layout: for each testament, *.bzv holds one entry per index slot (block, offset, size): 10 bytes with a
// 2-byte size (zText, zCom) or 12 bytes with a 4-byte size (zCom4, for notes longer than 64 KB),
// *.bzs holds one 12-byte entry per block (offset, size, unpacked size), and *.bzz the zlib blocks.
// Slots run: 0 module heading, 1 testament heading, then per book a book heading, and per chapter
// a chapter heading followed by its verses.
import { inflateSync } from 'node:zlib';
import { unzipSync } from 'fflate';
import { VERSE_COUNTS } from '../shared/src/versecounts';

/** Key: book (1-66) * 1_000_000 + chapter * 1_000 + verse. Chapter 0 is the book heading, verse 0 the chapter heading. */
export type SwordEntries = Map<number, string>;

/** testaments: which testaments the module must have; a module of one testament (CrossWire's Barnes) passes ['nt']. */
export function readSwordZip(zipBytes: Uint8Array, dataPath: string, testaments: ('ot' | 'nt')[] = ['ot', 'nt']): SwordEntries {
  const files = unzipSync(zipBytes);
  const get = (name: string) => {
    const key = Object.keys(files).find((k) => k.toLowerCase() === `${dataPath}${name}`.toLowerCase());
    if (!key) throw new Error(`${dataPath}${name} is not in the module zip`);
    return Buffer.from(files[key]);
  };
  const out: SwordEntries = new Map();
  for (const [test, first, last] of [['ot', 0, 38], ['nt', 39, 65]] as const) {
    if (!testaments.includes(test)) continue;
    const bzs = get(`${test}.bzs`);
    const bzv = get(`${test}.bzv`);
    const bzz = get(`${test}.bzz`);
    const blocks = new Map<number, Buffer>();
    let slots = 2;
    for (let b = first; b <= last; b++) slots += 1 + VERSE_COUNTS[b].reduce((n, v) => n + 1 + v, 0);
    const width = bzv.length === slots * 12 ? 12 : 10;
    const entry = (slot: number): string => {
      const block = bzv.readUInt32LE(slot * width);
      const offset = bzv.readUInt32LE(slot * width + 4);
      const size = width === 12 ? bzv.readUInt32LE(slot * width + 8) : bzv.readUInt16LE(slot * width + 8);
      if (!size) return '';
      let data = blocks.get(block);
      if (!data) {
        const o = bzs.readUInt32LE(block * 12);
        const s = bzs.readUInt32LE(block * 12 + 4);
        data = inflateSync(bzz.subarray(o, o + s));
        blocks.set(block, data);
      }
      return data.subarray(offset, offset + size).toString('utf8');
    };
    let slot = 2;
    for (let b = first; b <= last; b++) {
      out.set((b + 1) * 1_000_000, entry(slot++));
      VERSE_COUNTS[b].forEach((n, ci) => {
        out.set((b + 1) * 1_000_000 + (ci + 1) * 1_000, entry(slot++));
        for (let v = 1; v <= n; v++) out.set((b + 1) * 1_000_000 + (ci + 1) * 1_000 + v, entry(slot++));
      });
    }
    if (slot * width !== bzv.length) throw new Error(`${dataPath}${test}.bzv has ${bzv.length / width} slots, expected ${slot}: not KJV versification`);
  }
  return out;
}
