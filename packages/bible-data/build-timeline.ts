// Builds the Bible timeline from Archbishop James Ussher's Annals of the World (1650; English, 1658).
//
// The events and their titles are listed by hand in timeline-events.json. Each one gives the year heading
// under which the Annals tell it. This script reads the Annals (pinned in sources.json) and checks every
// event: its chapter must be cited in the Annals under that very year heading, or the build stops. The
// Anno Mundi year (years from creation) is read from the same heading, never typed by hand. Only Ussher's
// dates are used; none of the Annals' wording is shipped.
//   pnpm data:timeline            build apps/server/library/timeline.json
//   REPORT=1 pnpm data:timeline   also print the opening of the Annals paragraph that dates each event
// Output: apps/server/library/timeline.json
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseRef, vBook, vChapter } from '../shared/src/refs';
import { BOOKS } from '../shared/src/books';
import type { Timeline } from '../shared/src/timeline';
import { AGES } from '../shared/src/timeline';

const here = dirname(fileURLToPath(import.meta.url));

/** The Annals' book abbreviations (OCR sometimes reads a leading 1 as I). */
const ABBR: Record<string, string> = {
  Ge: 'GEN', Ex: 'EXO', Le: 'LEV', Lev: 'LEV', Nu: 'NUM', De: 'DEU', Jos: 'JOS', Jud: 'JDG', Ru: 'RUT', '1Sa': '1SA', '2Sa': '2SA', '1Sam': '1SA',
  '1Ki': '1KI', '2Ki': '2KI', '1Ch': '1CH', '2Ch': '2CH', Ezr: 'EZR', Ne: 'NEH', Neh: 'NEH', Es: 'EST', Est: 'EST', Job: 'JOB', Ps: 'PSA', Pr: 'PRO',
  Ec: 'ECC', So: 'SNG', Isa: 'ISA', Jer: 'JER', La: 'LAM', Eze: 'EZK', Da: 'DAN', Ho: 'HOS', Joe: 'JOL', Am: 'AMO', Ob: 'OBA', Jon: 'JON', Mic: 'MIC',
  Na: 'NAM', Hab: 'HAB', Zep: 'ZEP', Hag: 'HAG', Zec: 'ZEC', Zee: 'ZEC', Mal: 'MAL', Mai: 'MAL', Mt: 'MAT', Mr: 'MRK', Lu: 'LUK', Joh: 'JHN', Ac: 'ACT',
  Ro: 'ROM', '1Co': '1CO', '2Co': '2CO', Ga: 'GAL', Eph: 'EPH', Php: 'PHP', Col: 'COL', '1Th': '1TH', '2Th': '2TH', '1Ti': '1TI', '2Ti': '2TI', Tit: 'TIT',
  Phm: 'PHM', Heb: 'HEB', Jas: 'JAS', '1Pe': '1PE', '2Pe': '2PE', '1Jo': '1JN', '2Jo': '2JN', '3Jo': '3JN', Jude: 'JUD', Re: 'REV',
};

export interface Section { at: number; am: number; year: number }
export interface Cite { book: string; ch: number; at: number }

/** The year headings, such as "2513b AM, 3223 JP, 1491 BC", in the body of the Annals. */
export function sections(text: string): Section[] {
  const out: Section[] = [];
  for (const m of text.matchAll(/([\dlI]+)[a-d]?\s*AM,\s*[\d ]+?\s*JP,\s*(\d+)\s*(BC|AD)/g)) {
    const am = Number(m[1].replace(/[lI]/g, '1'));
    if (!Number.isFinite(am)) continue;
    // Between 4036a (AD 32) and 4037a (AD 33) the digitized heading has
    // "4046b". The spring of AD 33 is still 4036, before the autumn rollover.
    if (m[0] === '4046b AM, 4746 JP, 33 AD') {
      out.push({ at: m.index!, am: 4036, year: 33 });
      continue;
    }
    out.push({ at: m.index!, am, year: Number(m[2]) * (m[3] === 'BC' ? -1 : 1) });
  }
  return out;
}

/** Bible references such as "Ex 3-4:1,18", "IKi 6:1" or "Ex 4:18,31 18:1,6", as book and chapter. */
export function cites(text: string): Cite[] {
  const out: Cite[] = [];
  const re = /(?<![A-Za-z])([123I] ?)?([A-Z][a-z]{1,3})\.? ?(\d{1,3}(?:-\d{1,3})?(?: ?: ?\d{1,3}[\d,-]*)?(?:\s+\d{1,3}(?:-\d{1,3})? ?: ?\d{1,3}[\d,-]*)*)/g;
  for (const m of text.matchAll(re)) {
    const key = (m[1] ?? '').replace(/ /g, '').replace('I', '1') + m[2];
    const book = ABBR[key];
    if (!book) continue;
    const max = BOOKS.find((b) => b.id === book)!.chapters;
    for (const part of m[3].trim().split(/\s+(?=\d{1,3}(?:-\d{1,3})? ?:)/)) {
      const g = /^(\d{1,3})(?:-(\d{1,3}))?(\s*:)?/.exec(part);
      if (!g) continue;
      const a = Number(g[1]);
      // "3-4:1" is chapters 3 to 4; "4:18-31" is verses, so only chapter 4.
      const b = g[2] && g[3] ? Number(g[2]) : a;
      for (let c = a; c <= Math.min(b, a + 20); c++) if (c >= 1 && c <= max) out.push({ book, ch: c, at: m.index! });
    }
  }
  return out;
}

function main() {
  const raw = readFileSync(join(here, '.cache', 'ussher-annals.txt'), 'utf8');
  const start = raw.indexOf('The First Age of the World');
  if (start < 0) throw new Error('The Annals text has changed: its first age heading is missing.');
  const text = raw.slice(start);
  const secs = sections(text);
  const all = cites(text);
  const events = (JSON.parse(readFileSync(join(here, 'timeline-events.json'), 'utf8')) as { events: { ref: string; year: number; title: string; anchor?: string }[] }).events;
  const bad: string[] = [];
  const out: Timeline['events'] = [];
  for (const e of events) {
    const p = parseRef(e.ref);
    if (!p) {
      bad.push(`${e.ref}: not a reference`);
      continue;
    }
    const book = BOOKS[vBook(p.start) - 1].id;
    const ch = vChapter(p.start);
    // The Annals paragraphs that cite this chapter under a heading for this year.
    const found = all
      .filter((c) => c.book === book && c.ch === ch)
      .map((c) => ({ c, s: secs.filter((s) => s.at <= c.at).at(-1) }))
      .filter((x) => x.s?.year === e.year && (!e.anchor || text.startsWith(e.anchor, x.c.at)));
    if (!found.length) {
      bad.push(`${e.ref} (${e.title}): the Annals do not cite ${book} ${ch} under ${Math.abs(e.year)} ${e.year < 0 ? 'BC' : 'AD'}`);
      continue;
    }
    const { c, s } = found[0];
    if (process.env.REPORT) {
      const para = text.slice(text.lastIndexOf('\n', text.lastIndexOf('. ', c.at - 1) - 4) + 1, c.at).replace(/\s+/g, ' ').slice(-160);
      console.log(`${String(e.year).padStart(6)} AM ${s!.am}  ${e.ref.padEnd(18)} ${e.title}\n         …${para}`);
    }
    const am = s!.am;
    const offset = am - e.year;
    if (e.year === 0 || !(e.year < 0 ? [4004, 4005] : [4003, 4004]).includes(offset)) {
      bad.push(`${e.ref}: review AM ${am} for year ${e.year}`);
    }
    out.push({ v: p.start, ref: e.ref, year: e.year, am, title: e.title });
  }
  if (bad.length) {
    console.error('TIMELINE CHECK FAILED:\n  ' + bad.join('\n  '));
    process.exit(1);
  }
  for (let i = 1; i < out.length; i++) if (out[i].am < out[i - 1].am) bad.push(`${out[i].ref} is listed after ${out[i - 1].ref} but comes before it`);
  if (bad.length) {
    console.error('TIMELINE ORDER FAILED:\n  ' + bad.join('\n  '));
    process.exit(1);
  }
  const timeline: Timeline = {
    credit: "Dates from Archbishop James Ussher's Annals of the World (1650; English edition 1658), public domain. Each date is the year heading under which the Annals tell the event.",
    ages: AGES,
    events: out,
  };
  writeFileSync(join(here, '../../apps/server/library/timeline.json'), JSON.stringify(timeline));
  console.log(`Timeline: ${out.length} events, each checked against the Annals (${secs.length} year headings, ${all.length} Bible citations read).`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
