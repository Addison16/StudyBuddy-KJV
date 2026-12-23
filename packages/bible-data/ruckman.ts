// Only our notes, bibliographic details and deep links belong in this file's input.
// Never fetch the articles, audio or captions when building or using the offline library.
import { formatPassage, parseRef } from '../shared/src/refs';
import type { NoteBody, NoteOrigin, NoteRun, NotesSource } from '../shared/src/types';

type Reading = { refs: string[]; note: string };
export interface RuckmanData {
  articles: { title: string; issue: string; url: string; readings: (Reading & { page: number })[] }[];
  videos: (Reading & { title: string; video: string; channel: string; time: string })[];
}

export function compileRuckman(data: RuckmanData) {
  const entries: { s: number; e: number; kind: 'made'; raw: string; made: NoteBody; a: NoteOrigin }[] = [];
  const readingIndex: NonNullable<NotesSource['readingIndex']> = [];
  const seen = new Set<string>();

  function source(title: string, kind: 'article' | 'video', url: string) {
    if (!title.trim() || seen.has(url)) throw new Error(`ruckman: missing title or duplicate source ${url}`);
    seen.add(url);
    const ranges: [number, number][] = [];
    readingIndex.push({ title, kind, ranges });
    return ({ note, refs }: Reading, link: string, at: string) => {
      if (!note.trim() || !refs.length) throw new Error(`ruckman: empty guide in ${title}`);
      const passages = refs.map(ref => {
        const p = parseRef(ref);
        if (!p || !ref.includes(':') || Math.floor(p.start / 1000) !== Math.floor(p.end / 1000))
          throw new Error(`ruckman: invalid single-chapter reference "${ref}" in ${title}`);
        if (ranges.some(([s, e]) => s <= p.end && e >= p.start))
          throw new Error(`ruckman: overlapping references in ${title} at ${ref}`);
        ranges.push([p.start, p.end]);
        return p;
      });
      for (const p of passages) {
        const made: NoteBody = [[note]];
        const related: NoteRun[] = [];
        for (const other of passages) {
          if (other === p) continue;
          related.push(related.length ? ' · ' : 'Compare ', [3, formatPassage(other), other.start, other.end]);
        }
        if (related.length) made.push(related);
        entries.push({ s: p.start, e: p.end, raw: '', kind: 'made', made,
          a: { t: title, u: link, p: formatPassage(p), guide: { kind, at } } });
      }
    };
  }

  for (const article of data.articles) {
    if (!/^https:\/\/cdn\.shopify\.com\/s\/files\/1\/0702\/9286\/5187\/files\/[\w-]+\.pdf\?v=\d+$/.test(article.url)
      || !article.issue.trim() || !article.readings.length) throw new Error(`ruckman: invalid issue for ${article.title}`);
    const add = source(article.title, 'article', article.url);
    for (const r of article.readings) {
      if (!Number.isInteger(r.page) || r.page < 1) throw new Error(`ruckman: invalid page for ${article.title}`);
      add(r, `${article.url}#page=${r.page}`, `Bible Believers’ Bulletin · ${article.issue} · p. ${r.page}`);
    }
  }
  for (const v of data.videos) {
    if (!/^[\w-]{11}$/.test(v.video) || !/^\d{1,3}:[0-5]\d$/.test(v.time) || !v.channel.trim())
      throw new Error(`ruckman: invalid video citation for ${v.title}`);
    const [m, s] = v.time.split(':').map(Number);
    const url = `https://www.youtube.com/watch?v=${v.video}`;
    source(v.title, 'video', url)(v, `${url}&t=${m * 60 + s}s`, `${v.channel} · ${v.time}`);
  }
  readingIndex.sort((a, b) => a.title.localeCompare(b.title, 'en'));
  return { entries, readingIndex };
}
