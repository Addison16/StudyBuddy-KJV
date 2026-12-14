// "Export my study": a person's notes, highlights, bookmarks and prayers as one readable document,
// in Bible order with the words of each verse. The same model is written as Markdown (to keep or move
// to another app) and drawn as a page to print or save as a PDF.
import { noteReference, notePassages, type NoteRange, formatVerse } from './refs';
import { placePart } from './marks';

export interface ExportItem {
  /** Sorts the item in Bible order; prayers without a verse sort by date after. */
  key: number;
  title: string;
  /** The Bible's words, with marked words between ** when only part was highlighted. */
  quote?: string;
  body?: string;
  meta?: string;
}
export interface ExportSection {
  id: 'notes' | 'highlights' | 'bookmarks' | 'prayers';
  title: string;
  items: ExportItem[];
}
export interface StudyExport {
  title: string;
  made: string;
  sections: ExportSection[];
}

export interface ExportInput {
  name: string;
  notes: (NoteRange & { text: string; tags?: string[]; createdAt: number })[];
  highlights: { v: number; color?: string | null; underline?: boolean; from?: number; to?: number; text?: string }[];
  bookmarks: { v: number; createdAt?: number }[];
  prayers: { text: string; ref?: string; createdAt: number; answeredAt?: number | null; answer?: string }[];
  /** The words of one verse, or of a passage. */
  verse: (start: number, end?: number) => string;
  /** A verse's text exactly as the reader draws it, which marked-word offsets count into. Defaults to `verse`. */
  raw?: (v: number) => string;
  /** Turns a typed reference ("John 14:13", "Psalm 23") into the passage it names, if it is one. */
  parse?: (ref: string) => { start: number; end: number } | null;
  /** Formats a date for this reader. */
  date: (t: number) => string;
  now?: number;
}

const COLORS: Record<string, string> = { sun: 'yellow', leaf: 'green', sky: 'blue', rose: 'pink', plum: 'purple', clay: 'orange' };

/**
 * Wraps the marked words in **: placed by their saved offsets, then by finding the words nearest
 * there, as the reader does. Overlapping marks are joined, so every marked word is kept.
 */
export function markWords(text: string, marks: { from?: number; to?: number; text?: string }[]): string {
  const spans: [number, number][] = [];
  for (const m of marks) {
    const from = m.from ?? 0;
    const to = m.to ?? from;
    const at = m.text ? placePart(text, { from, to, text: m.text }) : to > from && to <= text.length ? ([from, to] as [number, number]) : null;
    if (at && at[1] > at[0]) spans.push(at);
  }
  spans.sort((a, b) => a[0] - b[0]);
  const joined: [number, number][] = [];
  for (const sp of spans) {
    const last = joined[joined.length - 1];
    if (last && sp[0] <= last[1]) last[1] = Math.max(last[1], sp[1]);
    else joined.push([...sp]);
  }
  let out = '';
  let pos = 0;
  for (const [a, b] of joined) {
    const words = text.slice(a, b);
    const lead = words.length - words.trimStart().length;
    const core = words.trim();
    out += `${text.slice(pos, a + lead)}**${core}**${words.slice(lead + core.length)}`;
    pos = b;
  }
  return (out + text.slice(pos)).replace(/\s+/g, ' ').trim();
}

export function buildExport(input: ExportInput): StudyExport {
  const notes: ExportItem[] = input.notes
    .filter((n) => n.text.trim())
    .map((n) => ({
      key: n.v,
      title: noteReference(n),
      quote: notePassages(n).map(p => input.verse(p.start, p.end)).join(' … '),
      body: n.text.trim(),
      meta: [input.date(n.createdAt), n.tags?.length ? n.tags.map((t) => `#${t}`).join(' ') : ''].filter(Boolean).join(' · '),
    }));

  // Whole verses and marked words are shown together, one entry per verse.
  const byVerse = new Map<number, ExportInput['highlights']>();
  for (const h of input.highlights) {
    if (!h.color && !h.underline) continue;
    byVerse.set(h.v, [...(byVerse.get(h.v) ?? []), h]);
  }
  const highlights: ExportItem[] = [...byVerse].map(([v, hs]) => {
    const whole = hs.find((h) => h.from === undefined);
    const parts = hs.filter((h) => h.from !== undefined);
    const kinds = (list: typeof hs) => [...new Set(list.map((h) => (h.color ? COLORS[h.color] ?? h.color : 'underlined')))].join(', ');
    const meta = [whole ? kinds([whole]) : '', parts.length ? `marked words, ${kinds(parts)}` : ''].filter(Boolean).join('; ');
    return { key: v, title: formatVerse(v), quote: parts.length ? markWords((input.raw ?? input.verse)(v), parts) : input.verse(v), meta };
  });

  const bookmarks: ExportItem[] = input.bookmarks.map((b) => ({ key: b.v, title: formatVerse(b.v), quote: input.verse(b.v) }));

  const prayers: ExportItem[] = input.prayers.map((p) => {
    const at = p.ref ? input.parse?.(p.ref) ?? null : null;
    return {
      key: (p.answeredAt ? 2e12 : 1e12) + p.createdAt,
      title: p.text.trim(),
      quote: at ? input.verse(at.start, at.end) : undefined,
      body: p.answeredAt && p.answer ? `Answered: ${p.answer.trim()}` : undefined,
      meta: [p.ref, `Prayed from ${input.date(p.createdAt)}`, p.answeredAt ? `answered ${input.date(p.answeredAt)}` : ''].filter(Boolean).join(' · '),
    };
  });

  const order = (a: ExportItem, b: ExportItem) => a.key - b.key;
  return {
    title: `${input.name}'s Bible study`,
    made: input.date(input.now ?? Date.now()),
    sections: [
      { id: 'notes' as const, title: 'Notes', items: notes.sort(order) },
      { id: 'highlights' as const, title: 'Highlights', items: highlights.sort(order) },
      { id: 'bookmarks' as const, title: 'Bookmarks', items: bookmarks.sort(order) },
      { id: 'prayers' as const, title: 'Prayers', items: prayers.sort(order) },
    ].filter((s) => s.items.length),
  };
}

const quoteLines = (s: string) => s.split('\n').map((l) => `> ${l}`).join('\n');

export function exportMarkdown(e: StudyExport): string {
  const out = [`# ${e.title}`, '', `Exported from Study Buddy on ${e.made}. Scripture is from the King James Version.`, ''];
  for (const s of e.sections) {
    out.push(`## ${s.title}`, '');
    for (const it of s.items) {
      out.push(`### ${it.title}`, '');
      if (it.quote) out.push(quoteLines(it.quote), '');
      if (it.body) out.push(it.body, '');
      if (it.meta) out.push(`_${it.meta}_`, '');
    }
  }
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trimEnd() + '\n';
}
