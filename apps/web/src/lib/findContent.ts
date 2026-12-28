// Finds studies and answers by what they say, not only by their titles.
import type { Content } from './library';

export interface Found { id: string; to: string; title: string; line: string }
interface Entry extends Found { title: string; head: string; body: string }

const indexes = new WeakMap<Content, Entry[]>();

// Phones and keyboards use different apostrophes, and many searches omit them.
export function librarySearchText(text: string) {
  return text.trim().toLowerCase().replace(/['’]/g, '');
}

/** All the prose inside a study or an answer, leaving out ids, links and block types. */
function words(x: unknown): string {
  if (typeof x === 'string') return x;
  if (Array.isArray(x)) return x.map(words).join(' ');
  if (x && typeof x === 'object')
    return Object.entries(x).filter(([k]) => !['id', 'type', 'url', 'href', 'status', 'video', 'handout'].includes(k)).map(([, v]) => words(v)).join(' ');
  return '';
}

function indexOf(content: Content): Entry[] {
  let index = indexes.get(content);
  if (!index) {
    index = [
      ...content.studies.map((s) => ({
        id: s.id, to: `/studies/${s.id}`, title: s.title, line: s.promise,
        head: librarySearchText([s.title, s.promise, ...(s.tags ?? []), ...s.sessions.map((x) => x.title)].join(' ')),
        body: librarySearchText(words([s.summary, s.learn, s.sessions])),
      })),
      ...content.answers.map((a) => ({
        id: a.id, to: `/answers/${a.id}`, title: a.question, line: a.sentence,
        head: librarySearchText([a.group, a.question, a.sentence].join(' ')),
        body: librarySearchText(words([a.bible, a.thinking, a.evidence, a.pushbacks, a.differ, a.say])),
      })),
    ];
    indexes.set(content, index);
  }
  return index;
}

/** Studies and answers with every word of the search in them. Those that name it in a title or summary come first, then those that say it most. */
export function findContent(content: Content, query: string): Found[] {
  const terms = [...librarySearchText(query).matchAll(/"([^"]+)"|[a-z0-9-]+/g)].map((m) => (m[1] ?? m[0]).trim()).filter((t) => /[a-z0-9]/.test(t));
  if (!terms.length) return [];
  const res = terms.map((t) => new RegExp(`(?<![a-z0-9])${t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'g'));
  return indexOf(content)
    .map((e) => {
      const inHead = res.filter((r) => e.head.search(r) >= 0).length;
      const uses = res.map((r) => (e.head.match(r)?.length ?? 0) + (e.body.match(r)?.length ?? 0));
      return { e, score: uses.every(Boolean) ? inHead * 1000 + Math.min(...uses) : 0 };
    })
    .filter((x) => x.score)
    .sort((a, b) => b.score - a.score)
    .map(({ e }) => ({ id: e.id, to: e.to, title: e.title, line: e.line }));
}
