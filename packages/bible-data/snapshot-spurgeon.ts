// Takes a snapshot of where C. H. Spurgeon's sermons can be read: for each sermon in the Christian Classics
// Ethereal Library's 63 volumes (New Park Street Pulpit and Metropolitan Tabernacle Pulpit, 1855-1917),
// its number, title, text (the verse it preaches on, as CCEL marks it), when it was preached, and its page.
// The sermons themselves are public domain but far too large to ship (about 120 MB), so the app lists each
// one on its text and links to CCEL to read it. The snapshot is kept with the code (snapshots/), so a
// build never depends on CCEL being up.
//   tsx packages/bible-data/snapshot-spurgeon.ts   (then update notes-spurgeon's sha256 in sources.json)
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { decode } from './notes-lib';

export interface SpurgeonSermon {
  /** Volume, 1-63. */
  vol: number;
  /** CCEL's section id within the volume ("i", "xii"). */
  id: string;
  /** Sermon number, as printed ("No. 1"). */
  n: number;
  title: string;
  /** Each text the sermon is on, as CCEL marks it: [as printed, OSIS reference]. */
  texts: [string, string][];
  /** "Delivered on Sabbath Morning, January 7th, 1855, by the REV. C.H. SPURGEON At New Park Street Chapel, Southwark." */
  delivered: string;
  /** The words of the text as printed above the sermon. */
  quote: string;
}
export interface SpurgeonSnapshot {
  source: string;
  license: string;
  taken: string;
  sermons: SpurgeonSermon[];
}

export const VOLUMES = 63;
export const volumeUrl = (vol: number) => `https://ccel.org/ccel/s/spurgeon/sermons${String(vol).padStart(2, '0')}.xml`;
export const sermonUrl = (s: Pick<SpurgeonSermon, 'vol' | 'id'>) => {
  const v = `sermons${String(s.vol).padStart(2, '0')}`;
  return `https://ccel.org/ccel/spurgeon/${v}/${v}.${s.id}.html`;
};

/**
 * True when the words printed above a sermon are the words of the verse(s) given. CCEL's later volumes
 * modernise the words ("you" for "ye", "glories" for "glorieth"), so those forms are folded together, and
 * two thirds of the printed words must be in the verse.
 */
const FOLD: Record<string, string> = { ye: 'you', thee: 'you', thou: 'you', thy: 'your', thine: 'your', hath: 'has', doth: 'does', unto: 'to', shalt: 'shall', wilt: 'will', art: 'are' };
const fold = (w: string) => FOLD[w] ?? w.replace(/(eth|est|es|ed|s)$/, '');
const wordsIn = (t: string) => t.toLowerCase().replace(/[’']/g, '').split(/[^a-z]+/).filter((w) => w.length > 2).map(fold);
export function textMatches(quote: string, verses: string): boolean {
  const q = wordsIn(quote);
  const v = new Set(wordsIn(verses));
  return q.length > 0 && q.filter((w) => v.has(w)).length >= (2 / 3) * q.length;
}
/** A printed text that is a quotation (not a heading such as "Exposition:"), which can be checked. */
export const isQuotation = (quote: string) => /^["“‘']/.test(quote.trim());

const plain = (html: string) => decode(html.replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();

/** The sermons of one volume's ThML. */
export function sermonsOf(vol: number, xml: string): SpurgeonSermon[] {
  const out: SpurgeonSermon[] = [];
  const divs = [...xml.matchAll(/<div1\b([^>]*)>/g)];
  divs.forEach((m, i) => {
    const attrs = Object.fromEntries([...m[1].matchAll(/(\w+)="([^"]*)"/g)].map((a) => [a[1], decode(a[2])]));
    const body = xml.slice(m.index!, divs[i + 1]?.index ?? xml.length);
    const t = (attrs.title ?? '').match(/^Sermon\s+(\d+)\.?\s*(.*)$/);
    if (!t) return; // indexes and the volume's front matter
    const texts = [...body.matchAll(/<scripCom\b[^>]*passage="([^"]*)"[^>]*osisRef="([^"]*)"/g)].map((c) => [decode(c[1]).replace(/\.$/, '').trim(), c[2].replace(/^Bible:/, '')] as [string, string]);
    const paras = [...body.matchAll(/<p\b[^>]*>(.*?)<\/p>/gs)].map((p) => p[1]);
    const delivered = paras.map(plain).filter((p, j, all) => /^Delivered\b/i.test(p) || (j > 0 && /^Delivered\b/i.test(all[j - 1]) && /SPURGEON/.test(p)) || (j > 1 && /^Delivered\b/i.test(all[j - 2]) && /^(At|In)\b/.test(p))).join(' ');
    const quoteP = paras.find((p) => /<scripRef\b/.test(p));
    const quote = quoteP ? plain(quoteP.replace(/<scripRef\b.*$/s, '')).replace(/[—–-]+\s*$/, '').trim() : '';
    // A few sermons have no text marked as the sermon's: then the reference printed under the text is used.
    if (!texts.length && quoteP) for (const r of quoteP.matchAll(/<scripRef\b[^>]*passage="([^"]*)"[^>]*osisRef="([^"]*)"/g)) texts.push([decode(r[1]).replace(/\.$/, '').trim(), r[2].replace(/^Bible:/, '')]);
    out.push({ vol, id: attrs.id, n: Number(t[1]), title: decode(t[2]).trim(), texts, delivered, quote });
  });
  return out;
}

async function text(url: string): Promise<string> {
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(url, { headers: { 'user-agent': 'StudyBuddy-KJV-snapshot' } });
      if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
      return await res.text();
    } catch (err) {
      // A volume that cannot be read stops the snapshot: a short snapshot must never replace a full one.
      if (attempt >= 4) throw err;
      await new Promise((r) => setTimeout(r, 1000 * 2 ** attempt));
    }
  }
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  const sermons: SpurgeonSermon[] = [];
  for (let vol = 1; vol <= VOLUMES; vol++) {
    const list = sermonsOf(vol, await text(volumeUrl(vol)));
    if (!list.length) throw new Error(`volume ${vol} has no sermons: CCEL's format may have changed`);
    sermons.push(...list);
    process.stdout.write(`${vol}:${list.length} `);
  }
  const snap: SpurgeonSnapshot = {
    source: 'https://ccel.org/ccel/spurgeon',
    license: "Public domain (C. H. Spurgeon died 1892). The list of sermons, texts and pages is taken from the Christian Classics Ethereal Library's volumes; only titles, texts and links are kept.",
    taken: new Date().toISOString().slice(0, 10),
    sermons,
  };
  const out = join(dirname(fileURLToPath(import.meta.url)), 'snapshots', 'spurgeon-sermons.json.gz');
  writeFileSync(out, gzipSync(Buffer.from(JSON.stringify(snap)), { level: 9 }));
  console.log(`\n${sermons.length} sermons, ${sermons.filter((s) => !s.texts.length).length} without a marked text. Wrote ${out}`);
}
