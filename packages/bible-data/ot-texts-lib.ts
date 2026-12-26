import { BOOKS } from '../shared/src/books';
import { verseCount, vid } from '../shared/src/refs';
import type { OTSource, OTTexts, SourceBook } from '../shared/src/ot-texts';

export const otBooks = BOOKS.filter(b => b.t === 'OT');

// Text only, keeping the publishers' own verse labels and the words inside italics.
// A paragraph break or a psalm heading can occur *inside* a verse.
export function readSource(usfm: string): SourceBook {
  const chapters: SourceBook = {};
  const body = usfm.replace(/\\(f|x|vp)\s[\s\S]*?\\\1\*/g, '')
    .replace(/\\(?:add|it|sc)(?:\*|[ \t])/g, '')
    .replace(/\\(?:nb|m|d|p|b)(?=\s|$)/g, ' ');
  for (const section of body.split(/\\c\s+/).slice(1)) {
    const [head, ...parts] = section.split(/\\v\s+/);
    const [number, ...intro] = head.trim().split(/\s+/);
    const ch = Number(number);
    if (!Number.isInteger(ch) || ch < 1 || chapters[ch]) throw Error('Unexpected source chapter: ' + head.slice(0, 90));
    if (intro.length) {
      if (!usfm.startsWith('\\id LAM ') || ch !== 1) throw Error('Unplaced introductory material');
      parts.unshift('0 ' + intro.join(' ')); // Brenton’s preface, separate from the first verse
    }
    // Brenton’s Prov 30:1 is only a direction to ch. 24. The Greek has a blank chapter.
    if (ch === 30 && usfm.startsWith('\\id PRO ') && parts.length === 1 && parts[0].trim() === '1') parts.pop();
    const seen = new Set<string>();
    chapters[ch] = parts.map(part => {
      const row = /^(\d+[a-z]?)\s+(.+)$/.exec(part.replace(/\s+/g, ' ').trim());
      if (!row || seen.has(row[1]) || row[2].includes('\\'))
        throw Error('Unexpected source verse in ' + ch + ': ' + part.slice(0, 125));
      seen.add(row[1]);
      return [row[1], row[2]];
    });
  }
  return chapters;
}

// A verse-number concordance, never a guess based on English word similarity.
// Keep all native chapters intact, including unpaired material. Key lookups are
// suggestions only: Greek expansions, omissions and changes in order can go beyond SIL.
export function locations(rules: string, hebrew: OTSource, brenton: OTSource): OTTexts['locations'] {
  const eng = new Map<string, string>();
  const lxx = new Map<string, string>();
  let greek = false;
  for (const line of rules.split(/\r?\n/)) {
    if (!line || line.startsWith('#') || line === '[eng]') continue;
    if (line === '[lxx]') { greek = true; continue; }
    const m = /^(\w+) (\d+):(\d+)(?:-(\d+))? = \1 (\d+):(\d+)(?:-(\d+))?$/.exec(line);
    if (!m) throw Error('Invalid verse map ' + line);
    const [, id, c, a, b = a, d, x, y = x] = m;
    if (+b - +a !== +y - +x) throw Error('Uneven range ' + line);
    for (let i = 0; i <= +b - +a; i++) {
      const left = id + ' ' + c + ':' + (+a + i);
      const right = id + ' ' + d + ':' + (+x + i);
      if (greek) lxx.set(right, left);
      else eng.set(left, right);
    }
  }
  const out: OTTexts['locations'] = { hebrew: {}, brenton: {} };
  for (const book of otBooks) {
    const id = book.id;
    for (let ch = 1; ch <= book.chapters; ch++) {
      for (let v = 1; v <= verseCount(book.n, ch); v++) {
        const key = vid(book.n, ch, v);
        const here = id + ' ' + ch + ':' + v;
        const h = eng.get(here) ?? here;
        let g: string | null = lxx.get(h) ?? h;
        // The Brenton source combines Ezra–Nehemiah, has Greek Daniel and Esther,
        // and puts the sayings from Proverbs 30 and part of 31 within chapter 24.
        if (id === 'NEH') g = 'EZR ' + (+h.split(' ')[1].split(':')[0] + 10) + ':' + h.split(':')[1];
        if (id === 'EST') g = 'ESG ' + ch + ':' + (ch === 1 && v === 1 ? '1s' : v);
        if (id === 'DAN') g = 'DAG ' + (ch === 3 && v >= 24 ? '3:' + (v + 67) : ch === 4 ? '4:' + v : h.split(' ')[1]);
        if (id === 'PRO' && (ch === 30 || (ch === 31 && v < 10))) g = null;
        if (id === 'JER' && ch >= 25 && ch <= 51 && !(ch === 25 && v <= 13) && !lxx.has(h)) g = null;
        for (const [kind, pos, src] of [['hebrew', h, hebrew], ['brenton', g, brenton]] as const) {
          const [, label] = pos?.split(' ') ?? [];
          const [c, vs] = label?.split(':') ?? [];
          if (!pos || !src[id]?.[+c]?.some(([n]) => n === vs)) out[kind][key] = null;
          else if (label !== ch + ':' + v) out[kind][key] = label;
        }
      }
    }
  }
  return out;
}
