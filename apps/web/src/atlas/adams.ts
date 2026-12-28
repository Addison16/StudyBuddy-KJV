import { fmtYear } from '@sb/shared';
import { guide } from './adams-guide';
import sheet from './adams-sheet.json';
import print from './adams-words.json?raw';

export const tiles = '/assets/' + sheet.directory + '/';
export type Target = {
  id: string; title: string; group: string; x: number; y: number; width: number;
  reference?: string; highlight?: [number, number, number, number];
};
// Measured century marks on the central ruler of this edition, in quarter-scale pixels.
// Paper folds and a join near 1600 make one linear proportion inaccurate.
const ruler = [
  95,293,491,687,886,1083,1280,1477,1675,1874,2073,2271,2467,2665,2864,3059,3255,3453,3650,3845,
  4039,4241,4440,4638,4832,5030,5226,5423,5615,5812,6004,6201,6401,6599,6798,6997,7193,7388,7587,7784,
  7983,8180,8377,8576,8776,8972,9169,9365,9561,9758,9954,10153,10352,10549,10748,10947,11144,11340,11539,11698,
];
export function yearTarget(year: number): Target | undefined {
  if (!Number.isInteger(year) || !year || year < -4004 || year > 1881) return;
  const i = Math.max(0, Math.floor(year / 100) + 40);
  const fraction = (year - (i - 40) * 100) / (i === 58 ? 81 : 100);
  const x = Math.round(4 * (ruler[i] + fraction * (ruler[i+1] - ruler[i])));
  return { id: 'year-' + year, title: fmtYear(year), group: 'Approximate position on the printed scale',
    x, y: 1668, width: 1080, highlight: [x-6, 1495, 12, 95] };
}

const words = JSON.parse(print) as [string, number, number, number, number][];
function wordTarget(i: number): Target | undefined {
  if (!words[i]) return;
  const [word, left, top, w, h] = words[i];
  return { id: 'word-' + i, title: word, group: 'Scan match · check the original lettering',
    x: left + w/2, y: top + h/2, width: Math.max(440, w*2.25), highlight: [left-7, top-6, w+14, h+12] };
}

export function locate(id: string): Target | undefined {
  if (/^year--?\d+$/.test(id)) return yearTarget(Number(id.slice(5)));
  if (/^word-\d+$/.test(id)) return wordTarget(Number(id.slice(5)));
  return guide.find(g => g.id === id);
}

function normalize(value: string) {
  return value.toLowerCase().replace(/['’.]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
}
const index = guide.map(g => normalize([g.title, g.reference, g.keywords].join(' ')));
export function searchChart(query: string): Target[] {
  const needle = normalize(query);
  if (!needle) return [];
  const terms = needle.split(' ');
  const found: Target[] = guide.filter((_, i) => terms.every(t => index[i].includes(t)));
  const date = needle.match(/^(ad|bc|bce|ce)?\s*(\d{1,4})\s*(ad|bc|bce|ce)?$/);
  if (date && !(date[1] && date[3])) {
    const era = date[1] || date[3] || (query.trim().startsWith('-') ? 'bc' : '');
    const year = Number(date[2]);
    const choices = era ? [era.startsWith('bc') ? -year : year] : [-year, year];
    return [...choices.map(yearTarget).filter((v): v is Target => !!v), ...found];
  }
  // Keep OCR locations out of the historical record. Only offer matches for
  // the word being searched, never guesses about what an adjacent date means.
  if (/^[a-z]{3,}$/.test(needle)) {
    for (const [i, [word]] of words.entries()) if (word === needle) found.push(wordTarget(i)!);
  }
  return found;
}
