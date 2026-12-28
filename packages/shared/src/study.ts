import { findRefs, formatPassage, parseRef, stepVerse, vVerse, type Passage } from './refs';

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
  corrected?: string[];
  matched: number;
  warnings: string[];
  reviewed: boolean;
};

type ReadVerse = (id: number) => string | undefined;
type Line = { id: number; text: string };
const maxInsertions = 12;
const maxVerses = 5;

function readLines(p: Passage, read: ReadVerse, limit: number) {
  const lines: Line[] = [];
  for (let id = p.start; id && lines.length < limit; id = stepVerse(id, 1)) {
    const text = read(id);
    if (!text) return;
    lines.push({ id, text });
    if (id === p.end) return lines;
  }
}

const word = /[\p{L}\p{N}]+(?:['’‘][\p{L}\p{N}]+)*/gu;
const normalize = (s: string) => s.replace(/[’‘]/g, "'").toLowerCase();

// Return the actual KJV span, preserving the reader's case and punctuation.
// A printed verse number can precede only the first word of its own verse.
function excerpt(quote: string, lines: Line[]) {
  if (/\S\s*(?:…|\.\.\.)\s*\S/.test(quote.trim())) return;
  const phrase = quote.match(word);
  if (!phrase) return;
  const source = lines.flatMap(({ id, text }, line) => [...text.matchAll(word)].map((m, i, words) => ({
    original: m[0], key: normalize(m[0]), number: id && !i ? String(vVerse(id)) : '',
    line, start: i === 0 ? 0 : m.index!, end: i === words.length - 1 ? text.length : m.index! + m[0].length,
  })));
  const wanted = phrase.map(normalize);
  let insensitive: string | undefined;
  candidate: for (let start = 0; start < source.length; start++) {
    let at = start, sameCase = true;
    for (let i = 0; i < wanted.length; i++) {
      const token = source[at++];
      if (!token) break candidate;
      if (token.number === wanted[i]) i++;
      if (token.key !== wanted[i]) continue candidate;
      if (token.original !== phrase[i]) sameCase = false;
    }
    const first = source[start], last = source[at - 1];
    const span = lines.slice(first.line, last.line + 1).map(({ text }, j, selected) =>
      text.slice(j === 0 ? first.start : 0, j === selected.length - 1 ? last.end : undefined)).join(' ');
    // Prefer the exact reading when e.g. both LORD and Lord occur.
    if (sameCase) return span;
    insensitive ??= span;
  }
  return insensitive;
}

export function matchesKjv(quote: string, scripture: string) {
  return !!excerpt(quote, [{ id: 0, text: scripture }]);
}

const marker = /\[\[KJV:[ \t]*([^\]\r\n]{1,100})\]\]/i;
const quoted = /["“]([^"“”]+)["”]|(?<![\p{L}\p{N}])['‘]([^\n]+?)['’](?![\p{L}\p{N}])/u;
// Let an explicit quote or marker inside a block speak for itself. Otherwise
// the entire line (including any explanation after it) would be replaced.
const blockquote = /^ {0,3}>(?![^\n]*(?:["“‘]|\[\[KJV:))[ \t]*([^\n]+)/;
const tokens = new RegExp([quoted, blockquote, marker].map(re => re.source).join('|'), 'gimu');
const printedNumber = /(?:^|\n) {0,3}>[ \t]*([*_(\[]*\d{1,3}[\].)*_]*[ \t]+)$/;
const gap = (s: string) => s.length < 36 && !/\n\s*\n/.test(s) &&
  /^(?:(?:KJV|says|reads|states|declares)\b|[\s>*_()[\]{}.,:;—–-])*$/i.test(s);
const same = (a: Passage | null, b: Passage | null) => !!a && !!b && a.start === b.start && a.end === b.end;
const explanation = /\b(?:paraphrase|in other words|commentary|explanation)\s*[:—–-][\s*_]*$/i;

// Markers and conventional quotations share one insertion budget. A marker's
// reference belongs to that marker only, never to a neighboring quotation.
function checkQuotes(text: string, read: ReadVerse, render: boolean) {
  const refs = findRefs(text.replace(new RegExp(marker, 'gi'), m => '#'.repeat(m.length)));
  const issues = new Set<string>();
  const corrected: string[] = [];
  let matched = 0, inserted = 0, cursor = 0, copied = 0, usedThrough = 0;
  const parts: string[] = [];
  const quotes = [...text.matchAll(tokens)];
  for (let n = 0; n < quotes.length; n++) {
    const q = quotes[n];
    let start = q.index!, end = start + q[0].length;
    const block = !!q[3];
    const replace = (value: string) => {
      parts.push(text.slice(copied, start), block ? '> ' : '', value);
      copied = end;
    };
    while (cursor < refs.length && refs[cursor].index < start) cursor++;
    const prev = refs[cursor - 1], next = refs[cursor];
    let quote = q[1] ?? q[2] ?? q[3] ?? q[0];
    // A number outside the quotation marks still needs to match the verse.
    const label = !block && !marker.test(quote) && printedNumber.exec(text.slice(Math.max(0, start - 30), start));
    if (label) {
      start -= label[1].length;
      quote = label[1] + quote;
    }
    // Join wrapped lines under a shared heading, stopping before a new citation.
    while (block && quotes[n + 1]?.[3]) {
      const line = quotes[n + 1];
      const lineEnd = line.index! + line[0].length;
      if ((next && next.index < lineEnd) || !/^\r?\n$/.test(text.slice(end, line.index))) break;
      quote += ' ' + line[3];
      end = lineEnd;
      n++;
    }
    const left = prev && text.slice(prev.index + prev.length, start);
    const right = next && text.slice(end, next.index);
    const before = prev && prev.index >= usedThrough && gap(left) && !/\.\s*\n/.test(left) ? prev : undefined;
    const following = quotes[n + 1];
    const trailing = next && text.slice(next.index + next.length, Math.min(following?.index ?? text.length, next.index + next.length + 36));
    // A reference that introduces the next quote or sentence belongs there.
    const heading = next && following && following.index! >= next.index + next.length && gap(trailing);
    const newSentence = next && right.includes('\n') && !gap(trailing.split('\n', 1)[0]);
    const after = next && next.index >= end && gap(right) && !(before && heading) && !newSentence ? next : undefined;
    const inside = next && next.index < end ? next : undefined;
    if (inside) {
      const prefix = text.slice(start + (block ? 0 : 1), inside.index).replace(/^\s*>\s*/, '');
      const suffix = text.slice(inside.index + inside.length, end - (block ? 0 : 1));
      if (!block && !/[:(—–-]\s*$/.test(prefix) && !/^\s*[:)—–-]/.test(suffix)) continue;
      if (gap(suffix)) quote = prefix;
      else if (gap(prefix)) quote = suffix;
      else {
        issues.add('Check this quotation and its reference in the reader.');
        continue;
      }
      if (gap(quote)) continue; // A citation on a line by itself.
    }
    // A same-line citation takes precedence over a neighboring line.
    const adjacent = inside ?? (before && !left.includes('\n') ? before : after ?? before);
    const conflict = before && (inside ? !same(before.passage, inside.passage) :
      after && left.includes('\n') === right.includes('\n') && !same(before.passage, after.passage));
    if (adjacent) usedThrough = adjacent.index + adjacent.length;
    const citation = inside ? ' (' + inside.text + ')' : '';
    const withheld = '[unverified quotation withheld]' + citation;
    const request = marker.exec(quote);
    if (!request && explanation.test(text.slice(Math.max(0, start - 50), start))) continue;
    if (request) {
      const p = parseRef(request[1].trim());
      const wrapper = quote.slice(0, request.index) + quote.slice(request.index + request[0].length);
      if (!render || !/^[\s*_`'"“”‘’.,]*$/.test(wrapper) || conflict || (p && adjacent && !same(p, adjacent.passage))) {
        issues.add('Check the quotation and its reference in the reader.');
        replace(withheld);
        continue;
      }
      const lines = p && inserted < maxInsertions && readLines(p, read, maxVerses);
      if (!p || !lines) {
        issues.add('A requested quotation was invalid, unavailable or too long.');
        replace('[quotation unavailable]' + citation);
        continue;
      }
      inserted++;
      const reference = adjacent ? citation : ' (' + formatPassage(p) + ')';
      replace('“' + lines.map(l => l.text).join(' ') + '”' + reference);
      continue;
    }
    if (!adjacent) {
      if (quote.trim().split(/\s+/).length >= 4) issues.add('Quotation without an adjacent reference. Check its source.');
      continue;
    }
    if (conflict) {
      issues.add('The references beside a quotation disagree. Check them in the reader.');
      replace(withheld);
      continue;
    }
    const p = adjacent.passage;
    const lines = p && readLines(p, read, 40);
    const phrase = lines && excerpt(quote, lines);
    if (phrase) {
      matched++;
      if (render) replace('“' + phrase + '”' + citation);
    } else if (render && p && lines && lines.length <= maxVerses && inserted < maxInsertions) {
      // An unambiguous short citation can supply the passage, never validate
      // the model's wording. Count it separately from a matched excerpt.
      inserted++;
      corrected.push(formatPassage(p));
      replace('“' + lines.map(l => l.text).join(' ') + '”' + citation);
    } else {
      if (p) issues.add(render
        ? 'Could not insert ' + formatPassage(p) + '. Check the passage in the reader.'
        : 'The quotation does not match ' + formatPassage(p) + '. Check the passage in the reader.');
      replace(withheld);
    }
  }
  for (const ref of refs) if (!ref.passage) issues.add(ref.text + ' was not found in the KJV.');
  parts.push(text.slice(copied));
  return { text: parts.join(''), inserted, matched, corrected, warnings: [...issues].slice(0, 8) };
}

// A pasted reply is evidence to check. Never silently repair it.
export function auditQuotes(text: string, read: ReadVerse) {
  return checkQuotes(text, read, false);
}

export function renderStudyReply(raw: string, read: ReadVerse) {
  return checkQuotes(raw, read, true);
}
