// Takes a snapshot of Dr. Gene Kim's verse-by-verse commentary from realbiblebelievers.com, the site of
// his ministry (Real Bible Believers, Bible Baptist Church, San Jose), and writes it to
// packages/bible-data/snapshots/genekim-commentary.json.gz.
//
// Why a snapshot: the site's articles change from time to time, and every source the app is built from
// must be a fixed file with a pinned checksum. The snapshot is committed with the code, its checksum is
// pinned in sources.json, and the build reads only the snapshot. To refresh it:
//   pnpm tsx packages/bible-data/snapshot-genekim.ts
// then rebuild and check the notes (pnpm data:notes && pnpm data:verify), read the changes, and only
// then write the new checksum into sources.json.
//
// Licence: the site's copyright page (https://realbiblebelievers.com/copyright-statements) says that,
// unless otherwise stated, its articles and videos are licensed under the Creative Commons
// Attribution-ShareAlike licence. The snapshot keeps every post's title, link, date, writer and video so
// the app can credit each note, and the notes built from it are shared under the same licence.
//
// Each post is a written-up sermon with its video embedded. The video's own title and channel are read
// from YouTube (oEmbed) and kept, so the check can confirm each post is Dr. Kim's teaching.
import { mkdirSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const here = dirname(fileURLToPath(import.meta.url));
const API = 'https://het.realbiblebelievers.com/wp-json/wp/v2';
const COMMENTARY_CATEGORY = 14; // "commentary": the verse-by-verse series

export interface GeneKimPost {
  id: number;
  link: string;
  title: string;
  date: string;
  modified: string;
  writer: string;
  /** The site's categories for the post ("revelation-12", "commentary"). */
  categories: string[];
  html: string;
  video: { id: string; title: string; channel: string; channelUrl: string } | null;
}
export interface GeneKimSnapshot {
  source: string;
  license: string;
  licenseUrl: string;
  taken: string;
  posts: GeneKimPost[];
}

async function json<T>(url: string): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(url, { headers: { accept: 'application/json' } });
      if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
      return (await res.json()) as T;
    } catch (err) {
      if (attempt >= 4) throw err;
      await new Promise((r) => setTimeout(r, 1000 * 2 ** attempt));
    }
  }
}

const decode = (s: string) => s.replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n))).replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#039;/g, "'");

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  type WpPost = { id: number; link: string; date_gmt: string; modified_gmt: string; author: number; categories: number[]; title: { rendered: string }; content: { rendered: string } };
  const posts: WpPost[] = [];
  for (let page = 1; ; page++) {
    const batch = await json<WpPost[]>(`${API}/posts?categories=${COMMENTARY_CATEGORY}&per_page=100&page=${page}&orderby=id&order=asc&_fields=id,link,date_gmt,modified_gmt,author,categories,title,content`).catch((err: Error) => {
      // WordPress answers 400 for a page past the last one (when the post count is a multiple of 100).
      // Any other failure stops the refresh, so a bad network never overwrites the snapshot with fewer posts.
      if (page > 1 && /HTTP 400 /.test(err.message)) return [] as WpPost[];
      throw err;
    });
    posts.push(...batch);
    if (batch.length < 100) break;
  }
  const cats = new Map((await json<{ id: number; slug: string }[]>(`${API}/categories?per_page=100`)).map((c) => [c.id, c.slug]));
  const writers = new Map<number, string>();
  for (const id of new Set(posts.map((p) => p.author))) writers.set(id, (await json<{ name: string }>(`${API}/users/${id}`)).name);
  const out: GeneKimPost[] = [];
  for (const p of posts) {
    const vid = p.content.rendered.match(/youtube(?:-nocookie)?\.com\/embed\/([\w-]{11})/)?.[1];
    let video: GeneKimPost['video'] = null;
    if (vid) {
      const o = await json<{ title: string; author_name: string; author_url: string }>(`https://www.youtube.com/oembed?format=json&url=https://www.youtube.com/watch?v=${vid}`).catch(() => null);
      video = { id: vid, title: o?.title ?? '', channel: o?.author_name ?? '', channelUrl: o?.author_url ?? '' };
    }
    out.push({ id: p.id, link: p.link, title: decode(p.title.rendered).trim(), date: p.date_gmt, modified: p.modified_gmt, writer: writers.get(p.author) ?? '', categories: p.categories.map((c) => cats.get(c) ?? String(c)).sort(), html: p.content.rendered, video });
    process.stdout.write('.');
  }
  const snap: GeneKimSnapshot = {
    source: 'https://realbiblebelievers.com (verse-by-verse commentary)',
    license: 'Creative Commons Attribution-ShareAlike',
    licenseUrl: 'https://realbiblebelievers.com/copyright-statements',
    taken: new Date().toISOString().slice(0, 10),
    posts: out.sort((a, b) => a.id - b.id),
  };
  const gz = gzipSync(Buffer.from(JSON.stringify(snap, null, 1)), { level: 9 });
  mkdirSync(join(here, 'snapshots'), { recursive: true });
  writeFileSync(join(here, 'snapshots', 'genekim-commentary.json.gz'), gz);
  console.log(`\n${out.length} posts, ${out.filter((p) => p.video).length} with a video. sha256 ${createHash('sha256').update(gz).digest('hex')}`);
}
