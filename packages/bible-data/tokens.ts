// Small helpers for editing a verse's tokens by position in its plain text.
// Used by the KJV corrections and by the placement of the translators' margin marks.
import type { Token } from '../shared/src/types';

export const tokText = (t: Token) => (typeof t === 'string' ? t : t[0]);
export const plainOf = (toks: Token[]) => toks.map(tokText).join('');

const withText = (t: Token, s: string): Token => (typeof t === 'string' ? s : [s, t[1], t[2]]);

/** Splits the token that straddles a plain-text offset, and returns the index of the first token at or after it. */
export function splitAt(toks: Token[], offset: number): number {
  let pos = 0;
  for (let i = 0; i < toks.length; i++) {
    const s = tokText(toks[i]);
    if (offset === pos) return i;
    if (offset < pos + s.length) {
      const cut = offset - pos;
      toks.splice(i, 1, withText(toks[i], s.slice(0, cut)), withText(toks[i], s.slice(cut)));
      return i + 1;
    }
    pos += s.length;
  }
  if (offset === pos) return toks.length;
  throw new Error(`offset ${offset} is past the end of the verse`);
}

/**
 * Finds the one place a pattern like "give {it} unto" occurs in the verse text and returns the
 * plain-text span of the braced part. Throws when the pattern is missing or occurs more than once.
 */
export function locate(plain: string, pattern: string): { start: number; end: number } {
  const m = pattern.match(/^(.*)\{(.*)\}(.*)$/s);
  if (!m) throw new Error(`pattern "${pattern}" has no {braced} part`);
  const [, before, target, after] = m;
  const whole = before + target + after;
  const first = plain.indexOf(whole);
  if (first < 0) throw new Error(`"${whole}" is not in the verse`);
  if (plain.indexOf(whole, first + 1) >= 0) throw new Error(`"${whole}" occurs more than once in the verse`);
  const start = first + before.length;
  return { start, end: start + target.length };
}

/** Sets or clears a flag bit on every character in [start, end). Plain strings become untagged tokens. */
export function setFlag(toks: Token[], start: number, end: number, bit: number, on: boolean) {
  const a = splitAt(toks, start);
  const b = splitAt(toks, end);
  for (let i = a; i < b; i++) {
    const t = toks[i];
    if (typeof t === 'string') {
      if (on) toks[i] = [t, '', bit];
    } else {
      t[2] = on ? t[2] | bit : t[2] & ~bit;
    }
  }
}

/**
 * Replaces the text in [start, end). Only the characters that actually change are touched, so the
 * Strong's tags and flags of the words around a fix are kept (joining "can not" only removes the space).
 */
export function replaceText(toks: Token[], start: number, end: number, next: string) {
  const old = plainOf(toks).slice(start, end);
  let p = 0;
  while (p < old.length && p < next.length && old[p] === next[p]) p++;
  let s = 0;
  while (s < old.length - p && s < next.length - p && old[old.length - 1 - s] === next[next.length - 1 - s]) s++;
  const a = splitAt(toks, start + p);
  const b = splitAt(toks, end - s);
  const insert = next.slice(p, next.length - s);
  const removed = toks.splice(a, b - a);
  if (insert) {
    const model = removed[0] ?? toks[a - 1];
    toks.splice(a, 0, model === undefined ? insert : withText(model, insert));
  }
  for (let i = toks.length - 1; i >= 0; i--) if (tokText(toks[i]) === '') toks.splice(i, 1);
}
