import { patriarchs } from '../lib/history';
import directory from './families.json';

// Elapsed years based on the KJV figures, with no claim to a modern civil date.
export const lives = [
  ...patriarchs,
  { name: 'Shem', start: 1558, years: 600, ref: 'Genesis 11:10-11' },
  { name: 'Arphaxad', start: 1658, years: 438, ref: 'Genesis 11:12-13' },
  { name: 'Salah', start: 1693, years: 433, ref: 'Genesis 11:14-15' },
  { name: 'Eber', start: 1723, years: 464, ref: 'Genesis 11:16-17' },
  { name: 'Peleg', start: 1757, years: 239, ref: 'Genesis 11:18-19' },
  { name: 'Reu', start: 1787, years: 239, ref: 'Genesis 11:20-21' },
  { name: 'Serug', start: 1819, years: 230, ref: 'Genesis 11:22-23' },
  { name: 'Nahor', start: 1849, years: 148, ref: 'Genesis 11:24-25' },
  { name: 'Terah', start: 1878, years: 205, ref: 'Genesis 11:26-32' },
  { name: 'Abraham', start: 2008, years: 175, ref: 'Genesis 25:7-8' },
  { name: 'Isaac', start: 2108, years: 180, ref: 'Genesis 35:28-29' },
  { name: 'Jacob', start: 2168, years: 147, ref: 'Genesis 47:28' },
  { name: 'Joseph', start: 2259, years: 110, ref: 'Genesis 50:26' },
];
type Life = typeof lives[number];
export const overlap = (a: Life, b: Life) =>
  Math.max(0, Math.min(a.start + a.years, b.start + b.years) - Math.max(a.start, b.start));
export const lifeEnd = Math.max(...lives.map(p => p.start + p.years));
export const flood = lives[9].start + 600;

// Spellings and order are local to the named passage. Do not harmonize names
// or infer a biological parent from a place in a genealogical list.
function line(chapter: string, verse: number, groups: string[]) {
  return groups.flatMap((names, i) => names.split(' ').map(name => ({ name, ref: chapter + ':' + (verse + i) })));
}
export const matthew = line('Matthew 1', 2, [
  'Abraham Isaac Jacob Judas', 'Phares Esrom Aram', 'Aminadab Naasson Salmon', 'Booz Obed Jesse',
  'David Solomon', 'Roboam Abia Asa', 'Josaphat Joram Ozias', 'Joatham Achaz Ezekias',
  'Manasses Amon Josias', 'Jechonias', 'Salathiel Zorobabel', 'Abiud Eliakim Azor', 'Sadoc Achim Eliud',
  'Eleazar Matthan Jacob', 'Joseph Jesus',
]);
export const luke = line('Luke 3', 23, [
  'Jesus Joseph Heli', 'Matthat Levi Melchi Janna Joseph', 'Mattathias Amos Naum Esli Nagge',
  'Maath Mattathias Semei Joseph Juda', 'Joanna Rhesa Zorobabel Salathiel Neri',
  'Melchi Addi Cosam Elmodam Er', 'Jose Eliezer Jorim Matthat Levi', 'Simeon Juda Joseph Jonan Eliakim',
  'Melea Menan Mattatha Nathan David', 'Jesse Obed Booz Salmon Naasson', 'Aminadab Aram Esrom Phares Juda',
  'Jacob Isaac Abraham Thara Nachor', 'Saruch Ragau Phalec Heber Sala', 'Cainan Arphaxad Sem Noe Lamech',
  'Mathusala Enoch Jared Maleleel Cainan', 'Enos Seth Adam',
]).reverse();

type Row = [number, string, string, number[], number[], number[], number[]];
const people = (directory as Row[]).map(([id, title, aliases, fathers, mothers, partners, refs]) => ({
  id, title, aliases, fathers, mothers, partners, refs, children: [] as number[],
}));
export const personById = new Map(people.map(p => [p.id, p]));
for (const p of people) {
  for (const id of new Set([...p.fathers, ...p.mothers])) personById.get(id)?.children.push(p.id);
}
export const byName = [...people].sort((a, b) => a.title.localeCompare(b.title));
export function peopleNamed(value: string) {
  const needle = value.trim().toLowerCase();
  const rows = byName.filter(p => (p.title + ',' + p.aliases).toLowerCase().includes(needle));
  const rank = (title: string) => title.toLowerCase() === needle ? 0 : title.toLowerCase().startsWith(needle) ? 1 : 2;
  return rows.sort((a, b) => rank(a.title) - rank(b.title));
}
