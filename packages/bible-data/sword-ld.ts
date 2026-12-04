// Reads SWORD dictionary modules (RawLD, RawLD4 and zLD) from CrossWire's raw zip packages: Easton's and
// Smith's Bible dictionaries, Nave's Topical Bible and Torrey's New Topical Textbook.
//
// RawLD: *.idx holds one entry per headword (4-byte offset, 2-byte size; RawLD4 has a 4-byte size) into
// *.dat, where each entry is the headword, a line break, then the article.
// zLD: *.idx holds (4-byte offset, 4-byte size) into *.dat, where each entry is the headword, a line break,
// then (4-byte block, 4-byte index in block). *.zdx holds (offset, size) of each zlib block in *.zdt; an
// unpacked block starts with its entry count, then (offset, size) per entry, then the articles.
import { inflateSync } from 'node:zlib';
import { unzipSync } from 'fflate';

export interface SwordArticle { key: string; text: string }

/** encoding: the module's Encoding (UTF-8), or windows-1252 for old modules that name none (Smith). */
export function readSwordDictZip(zipBytes: Uint8Array, dataPath: string, encoding: 'utf-8' | 'windows-1252' = 'utf-8'): SwordArticle[] {
  const dec = new TextDecoder(encoding);
  const files = unzipSync(zipBytes);
  const has = (name: string) => Object.keys(files).some((k) => k.toLowerCase() === `${dataPath}${name}`.toLowerCase());
  const get = (name: string) => {
    const key = Object.keys(files).find((k) => k.toLowerCase() === `${dataPath}${name}`.toLowerCase());
    if (!key) throw new Error(`${dataPath}${name} is not in the module zip`);
    return Buffer.from(files[key]);
  };
  const idx = get('.idx');
  const dat = get('.dat');
  const out: SwordArticle[] = [];
  const split = (b: Buffer) => {
    const nl = b.indexOf(10);
    if (nl < 0) throw new Error(`${dataPath}: an entry has no line break after its headword`);
    return { key: dec.decode(b.subarray(0, nl)).replace(/\r$/, ''), rest: b.subarray(nl + 1) };
  };

  if (has('.zdx')) {
    const zdx = get('.zdx');
    const zdt = get('.zdt');
    const blocks = new Map<number, Buffer>();
    const block = (n: number) => {
      let b = blocks.get(n);
      if (!b) {
        b = inflateSync(zdt.subarray(zdx.readUInt32LE(n * 8), zdx.readUInt32LE(n * 8) + zdx.readUInt32LE(n * 8 + 4)));
        blocks.set(n, b);
      }
      return b;
    };
    for (let i = 0; i + 8 <= idx.length; i += 8) {
      const { key, rest } = split(dat.subarray(idx.readUInt32LE(i), idx.readUInt32LE(i) + idx.readUInt32LE(i + 4)));
      if (rest.length < 8) throw new Error(`${dataPath}: "${key}" has no block address`);
      const b = block(rest.readUInt32LE(0));
      const e = rest.readUInt32LE(4);
      if (e >= b.readUInt32LE(0)) throw new Error(`${dataPath}: "${key}" points past its block`);
      const o = b.readUInt32LE(4 + e * 8), s = b.readUInt32LE(8 + e * 8);
      out.push({ key, text: dec.decode(b.subarray(o, o + s)).replace(/\0+$/, '') });
    }
    return out;
  }

  // RawLD (6-byte entries) or RawLD4 (8-byte entries): whichever width lands every entry on a headword.
  const fits = (w: number) => {
    if (idx.length % w) return false;
    for (let i = 0; i < idx.length; i += w) {
      const o = idx.readUInt32LE(i), s = w === 6 ? idx.readUInt16LE(i + 4) : idx.readUInt32LE(i + 4);
      if (o + s > dat.length || (i && o > 0 && dat[o - 1] !== 10 && dat[o - 1] !== 0)) return false;
    }
    return true;
  };
  const w = fits(6) ? 6 : fits(8) ? 8 : 0;
  if (!w) throw new Error(`${dataPath}.idx is neither RawLD nor RawLD4`);
  for (let i = 0; i < idx.length; i += w) {
    const o = idx.readUInt32LE(i), s = w === 6 ? idx.readUInt16LE(i + 4) : idx.readUInt32LE(i + 4);
    const { key, rest } = split(dat.subarray(o, o + s));
    out.push({ key, text: dec.decode(rest).replace(/\0+$/, '') });
  }
  return out;
}
