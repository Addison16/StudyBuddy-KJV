import { findRefs, formatPassage, parseRef, stepVerse, type Passage } from './refs';

export const STUDY_DEPTHS = { standard: 'Standard', deep: 'Deep Study', research: 'Research' } as const;
export const LENSES = {
  scripture: 'Scripture first', dispensational: 'Dispensational', compare: 'Compare views',
} as const;
export const COMMENTARIES = {
  genekim: 'Dr. Gene Kim', scofield: 'C. I. Scofield', mhcc: 'Matthew Henry (concise)', gill: 'John Gill',
} as const;
export type StudySettings = {
  depth: keyof typeof STUDY_DEPTHS;
  lens: keyof typeof LENSES;
  sources: (keyof typeof COMMENTARIES)[];
};
export const defaultStudy: StudySettings = { depth: 'standard', lens: 'scripture', sources: [] };
export type StudyExcerpt = { title: string; location: string; text: string };
export type StudyReport = StudySettings & {
  passages: number[];
  sourcesRead: string[];
  inserted: number;
  matched: number;
  warnings: string[];
  reviewed: boolean;
};

function words(value: string) {
  return value.replace(/[’‘]/g, "'").match(/[\p{L}\p{N}]+(?:'[\p{L}\p{N}]+)*/gu)?.join(' ') ?? '';
}

// Compare a contiguous sequence of whole words. Never treat a paraphrase, a
// substring of a word, or a quotation split around an omission as an exact match.
export function matchesKjv(quote: string, scripture: string) {
  const phrase = words(quote);
  return !!phrase && !/\S\s*(?:…|\.\.\.)\s*\S/.test(quote.trim()) &&
    (' ' + words(scripture) + ' ').includes(' ' + phrase + ' ');
}

type ReadVerse = (id: number) => string | undefined;
function exact(p: Passage, read: ReadVerse, limit: number) {
  const lines: string[] = [];
  for (let id = p.start; id && lines.length < limit; id = stepVerse(id, 1)) {
    const value = read(id);
    if (!value) return;
    lines.push(value);
    if (id === p.end) return lines.join(' ');
  }
}

// Find conventional quotations next to references in either order. The same
// check is available offline for replies pasted from another chat.
export function auditQuotes(text: string, read: ReadVerse) {
  const refs = findRefs(text);
  const issues = new Set<string>();
  let matched = 0;
  const edits: { start: number; end: number; replacement: string }[] = [];
  const gap = /^[\s*_()[\]{}.,:;—–-]*(?:(?:KJV|says|reads|states|declares)[\s*_()[\]{}.,:;—–-]*)?$/i;
  let cursor = 0;
  for (const q of text.matchAll(/["“]([^"“”]+)["”]|(?<![\p{L}\p{N}])['‘]([^\n]+?)['’](?![\p{L}\p{N}])|(?:^|\n)>[ \t]*([^\n]+)/gu)) {
    const start = q.index!;
    const end = start + q[0].length;
    while (cursor < refs.length && refs[cursor].index < start) cursor++;
    const before = refs[cursor - 1], after = refs[cursor];
    // A Markdown blockquote often includes the citation on its own line
    // after the words. Keep the citation available when withholding the text.
    const inside = q[3] && after && after.index < end && !q[3].includes('[[KJV:') ? after : undefined;
    const adjacent = inside ?? (after && after.index >= end && after.index - end < 36 && gap.test(text.slice(end, after.index))
      ? after : before && start - before.index - before.length < 36 && gap.test(text.slice(before.index + before.length, start)) ? before : undefined);
    let quote = q[1] ?? q[2] ?? q[3];
    if (inside) {
      const prefix = text.slice(start, inside.index).replace(/^\s*>\s*/, '');
      const suffix = text.slice(inside.index + inside.length, end);
      if (gap.test(suffix)) quote = prefix;
      else if (gap.test(prefix)) quote = suffix;
      else {
        issues.add('Check this block quotation and its reference in the reader.');
        continue;
      }
    }
    if (!adjacent) {
      if (quote.trim().split(/\s+/).length >= 4) issues.add('Quotation without an adjacent reference. Check its source.');
      continue;
    }
    const passage = adjacent.passage && exact(adjacent.passage, read, 40);
    if (passage && matchesKjv(quote, passage)) matched++;
    else {
      issues.add(`Could not verify the wording at ${adjacent.text}. Check the passage in the reader.`);
      edits.push({ start, end, replacement: (q[3] ? '\n' : '') + '[unverified quotation withheld]' + (inside ? ' (' + inside.text + ')' : '') });
    }
  }
  for (const ref of refs) if (!ref.passage) issues.add(`${ref.text} was not found in the KJV.`);
  for (const edit of edits.reverse()) text = text.slice(0, edit.start) + edit.replacement + text.slice(edit.end);
  return { text, matched, warnings: [...issues].slice(0, 8) };
}

export function renderStudyReply(raw: string, read: ReadVerse) {
  const audit = auditQuotes(raw, read);
  let inserted = 0;
  // Keep a malicious or confused response from expanding to an entire Bible.
  const text = audit.text.replace(/\[\[KJV:\s*([^\]\n]{1,100})\]\]/gi, (_, ref: string) => {
    const p = parseRef(ref.trim());
    const scripture = p && inserted < 12 && exact(p, read, 5);
    if (!p || !scripture) {
      audit.warnings.push('A requested quotation was invalid, unavailable or too long.');
      return '[quotation unavailable]';
    }
    inserted++;
    return `“${scripture}” (${formatPassage(p)})`;
  });
  return { text, inserted, matched: audit.matched, warnings: [...new Set(audit.warnings)].slice(0, 8) };
}
