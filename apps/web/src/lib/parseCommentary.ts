import { BOOK_BY_ID, parseRef, type Passage, vBook } from '@sb/shared';

export const MAX_BYTES = 24 * 1024 * 1024;
const MAX_ROWS = 50000;
export type Excerpt = Passage & { text: string; heading?: string; author?: string };
export type Preview = { notes: Excerpt[]; title: string; author: string; skipped: number; problems: string[] };

// Logia publishes one work per CSV as well as mixed-author book files.
export const WORKS = [
  ['calvin', 'John Calvin', 'John'], ['calvin-romans', 'John Calvin', 'Romans'],
  ['spurgeon-psalms', 'C. H. Spurgeon', 'Psalms'], ['luther-galatians', 'Martin Luther', 'Galatians'],
  ['hodge-romans', 'Charles Hodge', 'Romans'], ['bridges-proverbs', 'Charles Bridges', 'Proverbs'],
  ['keil-genesis', 'C. F. Keil', 'Genesis'], ['bengel', 'J. A. Bengel', 'John'],
  ['henry', 'Matthew Henry', 'John'], ['wesley', 'John Wesley', 'John'],
  ['ryle', 'J. C. Ryle', 'John'], ['jfb-genesis', 'Robert Jamieson', 'Genesis'],
];

function* rows(input: string, delimiter: string) {
  let row: string[] = [], field = '', quoted = false, closed = false;
  for (let i = 0; i <= input.length; i++) {
    const ch = input[i] ?? '\n';
    if (quoted) {
      if (ch !== '"') field += ch;
      else if (input[i + 1] === '"') { field += '"'; i++; }
      else { quoted = false; closed = true; }
    } else if (ch === delimiter || ch === '\n' || ch === '\r') {
      row.push(field.trim());
      if (row.length > 100) throw new Error('Too many columns. Check the delimiter or quote fields containing commas.');
      field = '';
      closed = false;
      if (ch !== delimiter) {
        if (row.some(Boolean)) yield row;
        row = [];
        if (ch === '\r' && input[i + 1] === '\n') i++;
      }
    } else if (closed) {
      if (!/\s/.test(ch)) throw new Error('Unexpected text after a quoted field. Check the CSV.');
    } else if (ch === '"' && !field) quoted = true;
    else field += ch;
    if (field.length > 100000) throw new Error('One field exceeds 100,000 characters. Split long notes into more rows.');
  }
  if (quoted) throw new Error('An opening double quote has no closing quote.');
}

const str = (v: unknown) => typeof v === 'string' ? v.trim() : '';
// Work-specific numbering in Logia's CSVs. A superscription occupies one or two
// numbered verses in some Hebrew Psalms. Psalm 68 in this file already uses KJV.
// Compared against Open Scriptures Hebrew Bible, VerseMap.xml (CC BY 4.0).
const psalmTitles = new Set([3,4,5,6,7,8,9,12,13,18,19,20,21,22,30,31,34,36,38,39,40,41,42,44,45,46,47,48,49,
  53,55,56,57,58,59,61,62,63,64,65,67,69,70,75,76,77,80,81,83,84,85,88,89,92,102,108,140,142]);
function reference(value: string, work?: unknown): Passage | null {
  if (value.length > 100) return null;
  const code = /^([1-3A-Z]{3})\.(\d{1,3})\.(\d{1,3})$/i.exec(value);
  if (code) {
    const b = BOOK_BY_ID[code[1].toUpperCase()];
    const ch = Number(code[2]), v = Number(code[3]);
    if (b?.id === 'PSA' && work === 'spurgeon-psalms') {
      if (ch === 13 && v === 6) return parseRef('Psalm 13:5-6');
      const offset = [51, 52, 54, 60].includes(ch) ? 2 : psalmTitles.has(ch) ? 1 : 0;
      return parseRef(`Psalm ${ch}:${v - offset}`);
    }
    if (b?.id === 'GEN' && work === 'keil-genesis' && ch === 32)
      return parseRef(v === 1 ? 'Genesis 31:55' : `Genesis 32:${v - 1}`);
    return b ? parseRef(`${b.name} ${ch}:${v}`) : null;
  }
  // Require a verse, so a misspelled header cannot accidentally cover an entire book.
  return /\d\s*:\s*\d/.test(value) ? parseRef(value) : null;
}

export function parseCommentary(raw: string, filename = ''): Preview {
  if (raw.length > MAX_BYTES || new TextEncoder().encode(raw).length > MAX_BYTES)
    throw new Error('Choose one book or work at a time (up to 24 MB).');
  const input = raw.replace(/^\uFEFF/, '').trim();
  if (!input) throw new Error('Select a file or paste at least one reference and note.');
  if (/\0/.test(input) || /^(%PDF-|PK\x03|SQLite format)/.test(input))
    throw new Error('Choose a plain text export. PDF, EPUB and app databases cannot be imported.');
  const name = filename.replace(/\.[^.]+$/, '');
  const work = WORKS.find(([slug]) => name.toLowerCase() === slug);
  const out: Preview = { notes: [], title: work ? `${work[1]} · ${work[2]}` : name.slice(0, 100),
    author: work?.[1] ?? '', skipped: 0, problems: [] };
  let count = 0;
  function add(row: Record<string, unknown> | null, line: number) {
    if (++count > MAX_ROWS) throw new Error('Split this file into sets of 50,000 rows or fewer.');
    const label = str(row?.ref ?? row?.reference ?? row?.start);
    const p = reference(label, row?.work);
    const end = row?.end == null || row.end === '' ? p : reference(str(row.end), row.work);
    const text = str(row?.text ?? row?.note ?? row?.commentary);
    if (!p || !end || end.end < p.start || vBook(end.end) !== vBook(p.start) || !text || text.length > 100000) {
      out.skipped++;
      if (out.problems.length < 4) out.problems.push(`Row ${line} · ${!row ? 'check columns' : !text ? 'empty note' : text.length > 100000 ? 'note too long' : 'invalid KJV reference ' + label.slice(0, 60)}`);
      return;
    }
    out.notes.push({ start: p.start, end: end.end, text, heading: str(row?.heading).slice(0, 320),
      author: str(row?.author).slice(0, 100) });
  }
  if (filename.toLowerCase().endsWith('.json') || /^[\[{]/.test(input)) {
    let data;
    try { data = JSON.parse(input); } catch { throw new Error('Invalid JSON. Check your quotes, commas and brackets.'); }
    const list = Array.isArray(data) ? data : data?.notes ?? data?.excerpts;
    if (!Array.isArray(list)) throw new Error('JSON needs an array of notes with ref and text.');
    out.title = str(data.title).slice(0, 100) || out.title;
    out.author = str(data.author).slice(0, 100) || out.author;
    list.forEach((r, i) => add(r, i + 1));
  } else {
    const first = input.split(/[\r\n]/, 1)[0];
    const sep = /\.tsv$/i.test(filename) || first.includes('\t') ? '\t'
      : /\.csv$/i.test(filename) || !first.includes('|') ? ',' : '|';
    let headings: string[] | undefined;
    let line = 0;
    for (const row of rows(input, sep)) {
      line++;
      if (line === 1) {
        const names = row.map(h => h.toLowerCase());
        if (names.some(h => ['ref', 'reference', 'start'].includes(h))) {
          if (!names.some(h => ['text', 'note', 'commentary'].includes(h))) throw new Error('Add a text or note column.');
          headings = names;
          continue;
        }
      }
      if (headings) add(row.length === headings.length ? Object.fromEntries(headings.map((key, i) => [key, row[i]])) : null, line);
      else add(row.length === 2 ? { ref: row[0], text: row[1] } : null, line);
    }
  }
  if (!out.notes.length) throw new Error(`No matching notes. ${out.problems[0] ?? ''} Try John 3:16 | My note`);
  return out;
}
