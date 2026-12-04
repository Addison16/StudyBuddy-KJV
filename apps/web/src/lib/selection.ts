// Turns the browser's text selection in the reader into ranges of verse text, for highlights on part of a verse.
import { useEffect, useState } from 'react';
import { rawText, snapToWords, type Chapter } from '@sb/shared';

export interface TextRange { v: number; from: number; to: number; text: string }

// Things drawn inside a verse that are not its words.
const NOT_TEXT = '.vnum, .chapter-num, .marks, .fn, .sr-only, .part-lost';

/** How many characters of the verse's words come before a point in it. */
function offsetIn(verse: HTMLElement, node: Node, offset: number): number {
  const r = document.createRange();
  r.selectNodeContents(verse);
  try {
    r.setEnd(node, offset);
  } catch {
    return 0;
  }
  const frag = r.cloneContents();
  frag.querySelectorAll(NOT_TEXT).forEach((e) => e.remove());
  return frag.textContent?.length ?? 0;
}

/** The parts of each verse a selection covers, widened to whole words. */
export function rangesFromSelection(sel: Selection | null, root: HTMLElement, chapter: Chapter, base: number): TextRange[] {
  if (!sel || sel.isCollapsed || !sel.rangeCount) return [];
  const range = sel.getRangeAt(0);
  if (!root.contains(range.commonAncestorContainer)) return [];
  const out: TextRange[] = [];
  root.querySelectorAll<HTMLElement>('.verse[data-v]').forEach((el) => {
    if (!range.intersectsNode(el)) return;
    const n = Number(el.dataset.v);
    const verse = chapter.v[n - 1];
    if (!verse) return;
    const text = rawText(verse.t);
    const from = el.contains(range.startContainer) ? offsetIn(el, range.startContainer, range.startOffset) : 0;
    const to = el.contains(range.endContainer) ? offsetIn(el, range.endContainer, range.endOffset) : text.length;
    const [a, b] = snapToWords(text, from, Math.min(to, text.length));
    if (b > a) out.push({ v: base + n, from: a, to: b, text: text.slice(a, b) });
  });
  return out;
}

/** Follows the selection inside article.scripture. Clearing it also clears the browser's selection. */
export function useTextSelection(chapter: Chapter | undefined, base: number) {
  const [ranges, setRanges] = useState<TextRange[] | null>(null);
  useEffect(() => {
    if (!chapter) return;
    let t: ReturnType<typeof setTimeout> | undefined;
    const read = () => {
      clearTimeout(t);
      // Wait for the drag to settle, so the bar does not flicker while the handles move.
      t = setTimeout(() => {
        const root = document.querySelector<HTMLElement>('article.scripture');
        const r = root ? rangesFromSelection(window.getSelection(), root, chapter, base) : [];
        setRanges(r.length ? r : null);
      }, 180);
    };
    document.addEventListener('selectionchange', read);
    return () => {
      clearTimeout(t);
      document.removeEventListener('selectionchange', read);
    };
  }, [chapter, base]);
  return {
    ranges,
    clear: () => {
      window.getSelection()?.removeAllRanges();
      setRanges(null);
    },
  };
}
