// The 66 books of the KJV, in canonical order. `id` is the USFM book code used by the source text.
export interface Book {
  n: number; // 1..66
  id: string; // USFM code, e.g. "JHN"
  name: string; // "John"
  short: string; // "Jn"
  slug: string; // "john"
  t: 'OT' | 'NT';
  chapters: number;
  group: string;
  aliases: string[];
}

type Row = [string, string, string, number, string, string[]];

const ROWS: Row[] = [
  ['GEN', 'Genesis', 'Gen', 50, 'Law', ['ge', 'gn', 'gen']],
  ['EXO', 'Exodus', 'Exod', 40, 'Law', ['ex', 'exo', 'exod']],
  ['LEV', 'Leviticus', 'Lev', 27, 'Law', ['le', 'lv', 'lev']],
  ['NUM', 'Numbers', 'Num', 36, 'Law', ['nu', 'nm', 'nb', 'num']],
  ['DEU', 'Deuteronomy', 'Deut', 34, 'Law', ['de', 'dt', 'deu', 'deut']],
  ['JOS', 'Joshua', 'Josh', 24, 'History', ['jos', 'jsh', 'josh']],
  ['JDG', 'Judges', 'Judg', 21, 'History', ['jdg', 'jg', 'jdgs', 'judg']],
  ['RUT', 'Ruth', 'Ruth', 4, 'History', ['ru', 'rth', 'rut']],
  ['1SA', '1 Samuel', '1 Sam', 31, 'History', ['1sa', '1sm', '1sam', '1s']],
  ['2SA', '2 Samuel', '2 Sam', 24, 'History', ['2sa', '2sm', '2sam', '2s']],
  ['1KI', '1 Kings', '1 Kgs', 22, 'History', ['1ki', '1kgs', '1kg', '1k', '1kin']],
  ['2KI', '2 Kings', '2 Kgs', 25, 'History', ['2ki', '2kgs', '2kg', '2k', '2kin']],
  ['1CH', '1 Chronicles', '1 Chr', 29, 'History', ['1ch', '1chr', '1chron']],
  ['2CH', '2 Chronicles', '2 Chr', 36, 'History', ['2ch', '2chr', '2chron']],
  ['EZR', 'Ezra', 'Ezra', 10, 'History', ['ezr']],
  ['NEH', 'Nehemiah', 'Neh', 13, 'History', ['ne', 'neh']],
  ['EST', 'Esther', 'Esth', 10, 'History', ['es', 'est', 'esth']],
  ['JOB', 'Job', 'Job', 42, 'Poetry', ['jb']],
  ['PSA', 'Psalms', 'Ps', 150, 'Poetry', ['ps', 'psa', 'psalm', 'pss', 'psm']],
  ['PRO', 'Proverbs', 'Prov', 31, 'Poetry', ['pr', 'prv', 'pro', 'prov']],
  ['ECC', 'Ecclesiastes', 'Eccl', 12, 'Poetry', ['ec', 'ecc', 'eccl', 'qoh']],
  ['SNG', 'Song of Solomon', 'Song', 8, 'Poetry', ['song', 'sos', 'so', 'sng', 'songofsongs', 'canticles', 'cant']],
  ['ISA', 'Isaiah', 'Isa', 66, 'Prophets', ['is', 'isa']],
  ['JER', 'Jeremiah', 'Jer', 52, 'Prophets', ['je', 'jr', 'jer']],
  ['LAM', 'Lamentations', 'Lam', 5, 'Prophets', ['la', 'lam']],
  ['EZK', 'Ezekiel', 'Ezek', 48, 'Prophets', ['eze', 'ezk', 'ezek']],
  ['DAN', 'Daniel', 'Dan', 12, 'Prophets', ['da', 'dn', 'dan']],
  ['HOS', 'Hosea', 'Hos', 14, 'Prophets', ['ho', 'hos']],
  ['JOL', 'Joel', 'Joel', 3, 'Prophets', ['jl', 'joe', 'jol']],
  ['AMO', 'Amos', 'Amos', 9, 'Prophets', ['am', 'amo']],
  ['OBA', 'Obadiah', 'Obad', 1, 'Prophets', ['ob', 'oba', 'obad']],
  ['JON', 'Jonah', 'Jonah', 4, 'Prophets', ['jnh', 'jon']],
  ['MIC', 'Micah', 'Mic', 7, 'Prophets', ['mi', 'mc', 'mic']],
  ['NAM', 'Nahum', 'Nah', 3, 'Prophets', ['na', 'nah', 'nam']],
  ['HAB', 'Habakkuk', 'Hab', 3, 'Prophets', ['hb', 'hab']],
  ['ZEP', 'Zephaniah', 'Zeph', 3, 'Prophets', ['zp', 'zep', 'zeph']],
  ['HAG', 'Haggai', 'Hag', 2, 'Prophets', ['hg', 'hag']],
  ['ZEC', 'Zechariah', 'Zech', 14, 'Prophets', ['zc', 'zec', 'zech']],
  ['MAL', 'Malachi', 'Mal', 4, 'Prophets', ['ml', 'mal']],
  ['MAT', 'Matthew', 'Matt', 28, 'Gospels', ['mt', 'mat', 'matt']],
  ['MRK', 'Mark', 'Mark', 16, 'Gospels', ['mk', 'mr', 'mrk', 'mar']],
  ['LUK', 'Luke', 'Luke', 24, 'Gospels', ['lk', 'lu', 'luk']],
  ['JHN', 'John', 'John', 21, 'Gospels', ['jn', 'jhn', 'joh']],
  ['ACT', 'Acts', 'Acts', 28, 'History', ['ac', 'act']],
  ['ROM', 'Romans', 'Rom', 16, 'Letters', ['ro', 'rm', 'rom']],
  ['1CO', '1 Corinthians', '1 Cor', 16, 'Letters', ['1co', '1cor']],
  ['2CO', '2 Corinthians', '2 Cor', 13, 'Letters', ['2co', '2cor']],
  ['GAL', 'Galatians', 'Gal', 6, 'Letters', ['ga', 'gal']],
  ['EPH', 'Ephesians', 'Eph', 6, 'Letters', ['ep', 'eph', 'ephes']],
  ['PHP', 'Philippians', 'Phil', 4, 'Letters', ['php', 'phil', 'pp', 'philip']],
  ['COL', 'Colossians', 'Col', 4, 'Letters', ['col']],
  ['1TH', '1 Thessalonians', '1 Thess', 5, 'Letters', ['1th', '1thes', '1thess']],
  ['2TH', '2 Thessalonians', '2 Thess', 3, 'Letters', ['2th', '2thes', '2thess']],
  ['1TI', '1 Timothy', '1 Tim', 6, 'Letters', ['1ti', '1tim', '1tm']],
  ['2TI', '2 Timothy', '2 Tim', 4, 'Letters', ['2ti', '2tim', '2tm']],
  ['TIT', 'Titus', 'Titus', 3, 'Letters', ['ti', 'tit']],
  ['PHM', 'Philemon', 'Phlm', 1, 'Letters', ['phm', 'phlm', 'philem', 'pm']],
  ['HEB', 'Hebrews', 'Heb', 13, 'Letters', ['he', 'heb']],
  ['JAS', 'James', 'Jas', 5, 'Letters', ['jas', 'jm', 'jam']],
  ['1PE', '1 Peter', '1 Pet', 5, 'Letters', ['1pe', '1pet', '1pt', '1p']],
  ['2PE', '2 Peter', '2 Pet', 3, 'Letters', ['2pe', '2pet', '2pt', '2p']],
  ['1JN', '1 John', '1 John', 5, 'Letters', ['1jn', '1jo', '1joh', '1jhn']],
  ['2JN', '2 John', '2 John', 1, 'Letters', ['2jn', '2jo', '2joh', '2jhn']],
  ['3JN', '3 John', '3 John', 1, 'Letters', ['3jn', '3jo', '3joh', '3jhn']],
  ['JUD', 'Jude', 'Jude', 1, 'Letters', ['jud', 'jd']],
  ['REV', 'Revelation', 'Rev', 22, 'Prophecy', ['re', 'rv', 'rev', 'revelations', 'apocalypse']],
];

export const BOOKS: Book[] = ROWS.map(([id, name, short, chapters, group, aliases], i) => ({
  n: i + 1,
  id,
  name,
  short,
  slug: name.toLowerCase().replace(/\s+/g, '-'),
  t: i < 39 ? 'OT' : 'NT',
  chapters,
  group,
  aliases,
}));

export const BOOK_BY_ID: Record<string, Book> = Object.fromEntries(BOOKS.map((b) => [b.id, b]));

export function bookByNumber(n: number): Book | undefined {
  return BOOKS[n - 1];
}

/** Normalise a book name for lookups: lower case, no dots or spaces, roman numerals to digits. */
export function normBookName(s: string): string {
  return s
    .toLowerCase()
    .replace(/\./g, '')
    .replace(/^(iii|3rd|third)\s*/, '3')
    .replace(/^(ii|2nd|second)\s*/, '2')
    .replace(/^(i|1st|first)\s+/, '1')
    .replace(/\s+/g, '')
    .replace(/^st/, '');
}

const ALIAS = new Map<string, Book>();
for (const b of BOOKS) {
  ALIAS.set(normBookName(b.name), b);
  ALIAS.set(b.id.toLowerCase(), b);
  ALIAS.set(normBookName(b.short), b);
  ALIAS.set(b.slug.replace(/-/g, ''), b);
  for (const a of b.aliases) ALIAS.set(a, b);
}
ALIAS.set('psalms', BOOK_BY_ID.PSA);
ALIAS.set('songofsolomon', BOOK_BY_ID.SNG);

/** Find a book by any common name, abbreviation, slug or USFM code. Falls back to a unique prefix match. */
export function findBook(input: string): Book | undefined {
  const k = normBookName(input.trim());
  if (!k) return undefined;
  const exact = ALIAS.get(k);
  if (exact) return exact;
  const candidates = BOOKS.filter((b) => normBookName(b.name).startsWith(k));
  if (candidates.length >= 1 && k.length >= 2) return candidates[0];
  return undefined;
}
