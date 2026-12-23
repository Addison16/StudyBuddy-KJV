// Turns an assistant's reply into pieces the chat can draw: paragraphs, lists, bold, links to pages of the app,
// and every Bible reference as a link, including the short forms that lean on the reference before them
// ("John 3:16, 18-19", "verse 17").
import { findRefs, parseRef, verseCount, vBook, vChapter, vVerse, type Passage } from './refs';

export type ChatPiece =
  | { type: 'text'; text: string }
  | { type: 'ref'; text: string; passage: Passage }
  | { type: 'link'; text: string; to: string }
  | { type: 'bold' | 'italic'; pieces: ChatPiece[] };
export type ChatBlock =
  | { type: 'p' | 'heading' | 'quote'; pieces: ChatPiece[] }
  | { type: 'list'; ordered: boolean; start: number; items: ChatPiece[][] };

/** The verse the last reference named, so a bare "verse 17" can be placed. */
type Place = { at?: number };

const inChapter = (at: number, a: string, b?: string): Passage | null => {
  const chapter = at - vVerse(at);
  const start = Number(a), end = Number(b ?? a);
  return start >= 1 && end >= start && end <= verseCount(vBook(at), vChapter(at)) ? { start: chapter + start, end: chapter + end } : null;
};

/** Every reference in the text, in order. `place` carries the last one on to the next piece of the same reply. */
export function chatRefs(text: string, place: Place = {}): { index: number; length: number; passage: Passage }[] {
  const out: { index: number; length: number; passage: Passage }[] = [];
  const full = findRefs(text);
  const short = /\b(?:verses?|vv?\.)\s*(\d{1,3})(?:\s*[-–]\s*(\d{1,3}))?(?![\d:])/gi;
  const bare = (from: number, to: number) => {
    short.lastIndex = from;
    for (let m = short.exec(text); m && m.index < to; m = short.exec(text)) {
      const passage = place.at && m.index + m[0].length <= to ? inChapter(place.at, m[1], m[2]) : null;
      if (passage) out.push({ index: m.index, length: m[0].length, passage });
    }
  };
  let at = 0;
  full.forEach((r, i) => {
    bare(at, r.index);
    at = r.index + r.length;
    if (!r.passage) {
      place.at = undefined;
      return;
    }
    out.push({ index: r.index, length: r.length, passage: r.passage });
    place.at = r.passage.start;
    if (!/:/.test(r.text)) return;
    // More verses after a comma, semicolon or "and": only a number that ends there, never "12 disciples".
    const next = full[i + 1]?.index ?? text.length;
    const more = /^(\s*(?:[,;]\s*(?:and\s+)?|and\s+|&\s*))(\d{1,3}(?::\d{1,3})?(?:\s*[-–]\s*\d{1,3}(?!:))?)(?=\s*(?:[,;.)\]!?”"*]|&|and\b|$))/;
    for (let m = more.exec(text.slice(at, next)); m; m = more.exec(text.slice(at, next))) {
      const spot: number = place.at!;
      const book = r.text.replace(/\s*\d+\s*:.*$/s, '');
      const [a, b] = m[2].split(/\s*[-–]\s*/);
      const passage = m[2].includes(':') ? parseRef(`${book} ${m[2]}`) : inChapter(spot, a, b);
      if (!passage) break;
      out.push({ index: at + m[1].length, length: m[2].length, passage });
      place.at = passage.start;
      at += m[0].length;
    }
  });
  bare(at, text.length);
  return out;
}

// Only addresses inside the app become links.
const LINK = /\[([^\]\n]{1,200})\]\((\/(?:read|studies|answers|dictionary|timeline|map|me)(?:\/[\w%.~-]*)*)\)/;
const MARK = /\*\*(?=\S)([^\n]+?)(?<=\S)\*\*|(?<![\w*])\*(?=[^\s*])([^*\n]+?)(?<=\S)\*(?![\w*])/;

function inline(text: string, place: Place): ChatPiece[] {
  const link = LINK.exec(text), mark = MARK.exec(text);
  const first = link && (!mark || link.index <= mark.index) ? link : mark;
  if (first) {
    const before = inline(text.slice(0, first.index), place);
    const piece: ChatPiece = first === link ? { type: 'link', text: first[1], to: first[2] }
      : { type: first[1] ? 'bold' : 'italic', pieces: inline(first[1] ?? first[2], place) };
    return [...before, piece, ...inline(text.slice(first.index + first[0].length), place)];
  }
  const out: ChatPiece[] = [];
  let at = 0;
  for (const r of chatRefs(text, place)) {
    if (r.index > at) out.push({ type: 'text', text: text.slice(at, r.index) });
    out.push({ type: 'ref', text: text.slice(r.index, r.index + r.length), passage: r.passage });
    at = r.index + r.length;
  }
  if (at < text.length) out.push({ type: 'text', text: text.slice(at) });
  return out;
}

/** `about` is the passage the question was asked on, for a reply that starts with "Verse 5". */
export function chatBlocks(text: string, about?: string): ChatBlock[] {
  const place: Place = { at: about ? parseRef(about)?.start : undefined };
  const out: ChatBlock[] = [];
  let para: string[] = [];
  const flush = () => {
    if (para.length) out.push({ type: 'p', pieces: inline(para.join('\n'), place) });
    para = [];
  };
  for (const line of text.replace(/\r/g, '').split('\n')) {
    const heading = /^#{1,6}\s+(.+)$/.exec(line);
    const quote = /^>\s?(.*)$/.exec(line);
    const item = /^\s*(?:[-*•]|(\d{1,2})[.)])\s+(.+)$/.exec(line);
    if (heading || quote || item || !line.trim()) flush();
    else {
      para.push(line);
      continue;
    }
    const last = out.at(-1);
    if (heading) out.push({ type: 'heading', pieces: inline(heading[1], place) });
    else if (quote) {
      if (quote[1].trim()) out.push({ type: 'quote', pieces: inline(quote[1], place) });
    } else if (item) {
      const pieces = inline(item[2], place);
      if (last?.type === 'list' && last.ordered === !!item[1]) last.items.push(pieces);
      else out.push({ type: 'list', ordered: !!item[1], start: Number(item[1] ?? 1), items: [pieces] });
    }
  }
  flush();
  return out;
}
