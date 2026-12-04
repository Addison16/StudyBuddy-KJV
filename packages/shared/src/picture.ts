// Laying out a verse on a picture: the largest text size at which the words fit the space, wrapped into
// lines. The measuring is passed in (a canvas's measureText in the app), so this can be tested anywhere.

export interface FitResult {
  size: number;
  lines: string[];
  /** Line height in pixels. */
  lead: number;
}

/** Wraps words into lines no wider than `width` at one text size. */
export function wrapWords(words: string[], width: number, measure: (s: string) => number): string[] {
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    const next = cur ? `${cur} ${w}` : w;
    if (cur && measure(next) > width) {
      lines.push(cur);
      cur = w;
    } else cur = next;
  }
  if (cur) lines.push(cur);
  return lines;
}

/**
 * The largest size from `max` down to `min` at which the text fits a box; at `min` it is cut short with
 * an ellipsis. `measure(text, size)` gives a width in pixels.
 */
export function fitText(text: string, box: { w: number; h: number }, measure: (s: string, size: number) => number, opts: { max: number; min: number; leading: number }): FitResult {
  const words = text.split(/\s+/).filter(Boolean);
  for (let size = opts.max; size >= opts.min; size -= Math.max(1, Math.round(size * 0.04))) {
    const lead = size * opts.leading;
    const lines = wrapWords(words, box.w, (s) => measure(s, size));
    const widest = Math.max(0, ...words.map((w) => measure(w, size)));
    if (lines.length * lead <= box.h && widest <= box.w) return { size, lines, lead };
  }
  const size = opts.min;
  const lead = size * opts.leading;
  const room = Math.max(1, Math.floor(box.h / lead));
  const lines = wrapWords(words, box.w, (s) => measure(s, size));
  if (lines.length <= room) return { size, lines, lead };
  const kept = lines.slice(0, room);
  kept[room - 1] = `${kept[room - 1].replace(/[\s,;:.]+$/, '')}…`;
  return { size, lines: kept, lead };
}
