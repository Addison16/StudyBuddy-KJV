// Highlights on part of a verse.
//
// A part is kept as character offsets into the verse's text as the app draws it (its tokens joined,
// nothing trimmed), together with the words themselves. Offsets are exact in the KJV. In another
// Bible the same words may sit elsewhere or be spelled differently (the 1611), so a part is placed
// by its offsets when the words still match there, then by finding the words, and otherwise the
// part shows as a light mark over the whole verse, so it is never lost and never lands on the wrong words.
import { tokenText, type Token } from './types';

/** One highlight on part of a verse. Records are kept in the 'highlights' collection with id `${v}:${from}-${to}`. */
export interface PartMark {
  v: number;
  from: number;
  to: number;
  /** The words marked, as they read in the Bible they were marked in. */
  text: string;
  color?: string | null;
  underline?: boolean;
  createdAt?: number;
}

/** The verse's text exactly as the reader draws it: its tokens joined. */
export function rawText(tokens: Token[]): string {
  return tokens.map(tokenText).join('');
}

export const partId = (m: { v: number; from: number; to: number }) => `${m.v}:${m.from}-${m.to}`;
export const isPart = (h: { from?: unknown }): h is PartMark => typeof h.from === 'number';

const isWord = (c: string | undefined) => !!c && /[\p{L}\p{N}'’-]/u.test(c);

/** Widens a range to whole words and trims spaces and punctuation from its ends, so a tap-and-drag that stops mid-word still marks the word. */
export function snapToWords(text: string, from: number, to: number): [number, number] {
  let a = Math.max(0, Math.min(from, to));
  let b = Math.min(text.length, Math.max(from, to));
  while (a < b && !isWord(text[a])) a++;
  while (b > a && !isWord(text[b - 1])) b--;
  while (a > 0 && isWord(text[a - 1])) a--;
  while (b < text.length && isWord(text[b])) b++;
  return [a, b];
}

/** Where a part sits in this verse's text, or null when its words are not there. */
export function placePart(text: string, m: Pick<PartMark, 'from' | 'to' | 'text'>): [number, number] | null {
  if (text.slice(m.from, m.to) === m.text) return [m.from, m.to];
  if (!m.text) return null;
  // The same words elsewhere, as whole words (so "Son" does not land inside "Sonne"): take the
  // match nearest the original place.
  const whole = (i: number) =>
    !(isWord(m.text[0]) && isWord(text[i - 1])) && !(isWord(m.text[m.text.length - 1]) && isWord(text[i + m.text.length]));
  let best = -1;
  for (let i = text.indexOf(m.text); i !== -1; i = text.indexOf(m.text, i + 1)) {
    if (!whole(i)) continue;
    if (best === -1 || Math.abs(i - m.from) < Math.abs(best - m.from)) best = i;
  }
  if (best !== -1) return [best, best + m.text.length];
  // The 1611 spells many words differently (loued, onely, Sonne): compare letters only, ignoring
  // case, u/v, i/j/y, every e, and doubled letters.
  const fold = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, '').replace(/v/g, 'u').replace(/[jy]/g, 'i').replace(/e/g, '').replace(/(\p{L})\1+/gu, '$1').replace(/\s+/g, ' ').trim();
  const want = fold(m.text);
  if (!want) return null;
  const words = [...text.matchAll(/[^\s]+/g)];
  const n = m.text.trim().split(/\s+/).length;
  let near: [number, number] | null = null;
  for (let i = 0; i + n <= words.length; i++) {
    const a = words[i].index!;
    const last = words[i + n - 1];
    const b = last.index! + last[0].length;
    if (fold(text.slice(a, b)) === want && (!near || Math.abs(a - m.from) < Math.abs(near[0] - m.from))) near = [a, b];
  }
  return near ? snapToWords(text, near[0], near[1]) : null;
}

export interface Segment { text: string; color?: string | null; underline?: boolean }

/**
 * Splits a verse's tokens at the edges of its parts. Returns, for each token, the pieces to draw:
 * plain text, or text with the marks of the parts covering it. Where parts overlap, the newest
 * colour wins and any underline shows. Also returns the parts that could not be placed.
 */
export function segmentTokens(tokens: Token[], parts: PartMark[]): { pieces: Segment[][]; unplaced: PartMark[] } {
  const text = rawText(tokens);
  const placed: { a: number; b: number; m: PartMark }[] = [];
  const unplaced: PartMark[] = [];
  for (const m of [...parts].sort((x, y) => (x.createdAt ?? 0) - (y.createdAt ?? 0))) {
    const at = placePart(text, m);
    if (at && at[1] > at[0]) placed.push({ a: at[0], b: at[1], m });
    else unplaced.push(m);
  }
  const pieces: Segment[][] = [];
  let pos = 0;
  for (const t of tokens) {
    const s = tokenText(t);
    const start = pos;
    const end = pos + s.length;
    pos = end;
    if (!placed.length) {
      pieces.push([{ text: s }]);
      continue;
    }
    const cuts = new Set([start, end]);
    for (const p of placed) {
      if (p.a > start && p.a < end) cuts.add(p.a);
      if (p.b > start && p.b < end) cuts.add(p.b);
    }
    const edges = [...cuts].sort((x, y) => x - y);
    const out: Segment[] = [];
    for (let i = 0; i + 1 < edges.length; i++) {
      const a = edges[i];
      const b = edges[i + 1];
      let color: string | null | undefined;
      let underline = false;
      for (const p of placed) {
        if (p.a <= a && p.b >= b) {
          if (p.m.color) color = p.m.color;
          if (p.m.underline) underline = true;
        }
      }
      const piece: Segment = { text: s.slice(a - start, b - start) };
      if (color) piece.color = color;
      if (underline) piece.underline = true;
      const prev = out[out.length - 1];
      if (prev && prev.color === piece.color && prev.underline === piece.underline) prev.text += piece.text;
      else out.push(piece);
    }
    pieces.push(out);
  }
  return { pieces, unplaced };
}

/** The parts of a verse that overlap a range of its text. */
export function partsOverlapping(text: string, parts: PartMark[], from: number, to: number): PartMark[] {
  return parts.filter((m) => {
    const at = placePart(text, m);
    return at ? at[0] < to && at[1] > from : false;
  });
}
