// Only an authenticated, reader-requested chapter can leave the server. No remote
// URLs, provider credentials or verse text go into the shared download library.
import { BOOKS, editionChapter, findBook, type Book, type OnlineChapter } from '@sb/shared';
import { HttpError, bad } from './util';

const providerIds = new Map([
  ['nasb1995', 'b8ee27bcd1cae43a-01'],
  ['nasb2020', 'a761ca71e0b3ddcf-01'],
  ['nkjv', '63097d2a0a2f7db3-01'],
]);

// The operator explicitly names the editions approved for this app in the provider dashboard.
export function enabledEditions() {
  if (!process.env.API_BIBLE_KEY?.trim()) return [];
  const enabled = (process.env.API_BIBLE_EDITIONS ?? '').toLowerCase().split(',').map(s => s.trim());
  return [...providerIds.keys()].filter(id => enabled.includes(id));
}

export function netChapter(data: unknown, book: Book, ch: number): OnlineChapter {
  if (!Array.isArray(data)) throw new Error('Expected verses');
  const lines = new Map<number, string>();
  for (const row of data) {
    const n = Number(row?.verse);
    if (typeof row?.bookname !== 'string' || findBook(row.bookname)?.id !== book.id || Number(row.chapter) !== ch ||
        typeof row.text !== 'string' || lines.has(n)) throw new Error('Unexpected NET passage');
    if (row.text.trim()) lines.set(n, row.text.trim());
  }
  return {
    chapter: editionChapter(book, ch, lines),
    credit: 'NET Bible® © Biblical Studies Press, L.L.C. Used by permission. All rights reserved.',
  };
}

interface Node {
  type: string; name?: string; text?: string; items?: Node[];
  attrs?: { verseId?: string; number?: string; style?: string };
}

export function apiChapter(response: unknown, book: Book, ch: number, bibleId: string): OnlineChapter {
  const { data, meta } = response as {
    data: { id: string; bibleId: string; content: Node[]; copyright: string };
    meta: { fumsToken: string };
  };
  const id = book.id + '.' + ch;
  if (data?.id !== id || data.bibleId !== bibleId || !data.copyright?.trim() || !meta?.fumsToken?.trim()) {
    throw new Error('Missing edition, credit or usage token');
  }
  const lines = new Map<number, string>();
  let current = 0;
  function read(nodes: Node[], depth: number) {
    if (!Array.isArray(nodes) || depth > 15) throw new Error('Invalid passage');
    for (const node of nodes) {
      if (node.name === 'note' || node.name === 'chapter') continue;
      if (node.name === 'verse') {
        current = Number(node.attrs?.number);
        if (!Number.isInteger(current) || current < 1) throw new Error('Verse range');
        continue; // Never append the printed number to Scripture.
      }
      if (node.type === 'text' && typeof node.text === 'string') {
        const tag = node.attrs?.verseId;
        if (tag && !tag.startsWith(id + '.')) throw new Error('Wrong passage');
        const n = tag ? Number(tag.slice(id.length + 1)) : current;
        if (!n && !tag) continue;
        lines.set(n, (lines.get(n) ?? '') + node.text);
      } else if (node.items) {
        if (node.name === 'para' && current && lines.has(current)) lines.set(current, lines.get(current) + ' ');
        read(node.items, depth + 1);
      }
    }
  }
  read(data.content, 0);
  for (const [n, text] of lines) {
    if (text.trim()) lines.set(n, text.trim());
    else lines.delete(n);
  }
  return { chapter: editionChapter(book, ch, lines), credit: data.copyright, fumsToken: meta.fumsToken };
}

export async function readOnlineChapter(id: string, code: string, ch: number): Promise<OnlineChapter> {
  const book = BOOKS.find(b => b.id === code);
  if (!book || !Number.isInteger(ch) || ch < 1 || ch > book.chapters) throw bad('Choose a Bible chapter.');
  const provider = providerIds.get(id);
  if (id !== 'net' && (!provider || !enabledEditions().includes(id))) {
    throw new HttpError(403, 'web_only', 'Use the web reader for this edition.');
  }
  const ref = book.chapters === 1 ? book.name : book.name + ' ' + ch;
  const url = provider
    ? 'https://rest.api.bible/v1/bibles/' + provider + '/chapters/' + book.id + '.' + ch +
      '?content-type=json&include-notes=false&include-titles=false&include-chapter-numbers=false&include-verse-numbers=true'
    : 'https://labs.bible.org/api/?passage=' + encodeURIComponent(ref) + '&type=json&formatting=plain';
  try {
    const res = await fetch(url, {
      redirect: 'error', signal: AbortSignal.timeout(12000),
      headers: provider ? { 'api-key': process.env.API_BIBLE_KEY!.trim() } : {},
    });
    if (!res.ok) throw new Error('Provider unavailable');
    const data: unknown = await res.json();
    return provider ? apiChapter(data, book, ch, provider) : netChapter(data, book, ch);
  } catch {
    throw new HttpError(502, 'edition_unavailable', 'This chapter could not be loaded. Try again or read it online with the publisher’s notes.');
  }
}
