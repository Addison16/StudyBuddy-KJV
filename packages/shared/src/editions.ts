// The reader offers the 66 books in every edition. Other writings live only in Studies.
// Everything else in the app (notes, highlights, studies, search, quotes and AI help) keeps using the
// default text, so a verse id means the same verse whichever Bible is on screen.

export type OnlineId = 'nasb1995' | 'nasb2020' | 'lsb' | 'nkjv' | 'nrsvue' | 'net';
export type EditionId = 'kjv' | 'kjv-cambridge' | 'av1611' | 'geneva' | 'webster' | 'ylt' | 'darby' | 'dra' | 'asv' | 'web' | 'bsb' | OnlineId;

export type EditionGroup = 'King James' | 'Older English Bibles' | 'Modern English' | 'Online and personal copies';

export interface Edition {
  id: EditionId;
  /** The pack that holds its text. Online editions never go through the shared pack loader. */
  pack: string;
  gateway?: string;
  name: string;
  /** A few letters for the reader bar. */
  short: string;
  year: string;
  group: EditionGroup;
  description: string;
  /** What it was translated from, in a sentence: the reader can see why it reads differently from the KJV. */
  basis?: string;
  /** The King James text itself, in some edition: recordings of the KJV can be played with it. */
  kjvText: boolean;
  /** Strong's numbers on its words, so the word tools work. */
  strongs: boolean;
  /** Supplied words marked, so they can be shown in italics. */
  italics: boolean;
  /** Words of Christ marked, so they can be shown in red. */
  redLetters: boolean;
  /** The translators' margin notes are marked in the text (†). */
  marginMarks: boolean;
  /** The translators' own footnotes are marked in the text (†). */
  footnotes?: boolean;
  /** The historical source includes additional writings, separate from the Bible reader. */
  apocrypha: boolean;
  /** The Apocrypha books it has, when it prints the Apocrypha. */
  apocryphaBooks?: string[];
  /** The language tag for its text: old British spelling reads better to a screen reader as en-GB. */
  lang: string;
}

export const EDITIONS: Edition[] = [
  {
    id: 'kjv', pack: 'kjv', name: 'King James Version', short: 'KJV', year: '1769', group: 'King James',
    description: 'The standard Oxford text of 1769, checked word for word. Italics, red letters, margin notes and word meanings.',
    kjvText: true, strongs: true, italics: true, redLetters: true, marginMarks: true, apocrypha: false, lang: 'en',
  },
  {
    id: 'kjv-cambridge', pack: 'kjv-cambridge', name: 'KJV – Cambridge edition', short: 'Cambridge', year: 'c. 1920', group: 'King James',
    description: 'The King James text as Cambridge University Press printed it around 1920. Italics, no word meanings.',
    kjvText: true, strongs: false, italics: true, redLetters: false, marginMarks: false, apocrypha: false, lang: 'en',
  },
  {
    id: 'av1611', pack: 'av1611', name: 'AV 1611', short: '1611', year: '1611', group: 'King James',
    description: 'The first edition in its original spelling: “In the beginning God created the Heauen, and the Earth.” Its Apocrypha is in Studies.',
    kjvText: true, strongs: false, italics: false, redLetters: false, marginMarks: false, apocrypha: true, lang: 'en-GB',
    apocryphaBooks: ['1ES', '2ES', 'TOB', 'JDT', 'ESG', 'WIS', 'SIR', 'BAR', 'S3Y', 'SUS', 'BEL', 'MAN', '1MA', '2MA'],
  },
  {
    id: 'geneva', pack: 'geneva', name: 'Geneva Bible', short: 'Geneva', year: '1599', group: 'Older English Bibles',
    description: 'The Bible of the English Reformers and the Pilgrims, in its original spelling. The King James translators worked from it. Its famous margin notes are not included.',
    basis: 'Translated by English Protestant exiles in Geneva from the Hebrew and the Greek Received Text, the same texts as the KJV.',
    kjvText: false, strongs: false, italics: false, redLetters: false, marginMarks: false, apocrypha: false, lang: 'en-GB',
  },
  {
    id: 'webster', pack: 'webster', name: 'Webster Bible', short: 'Webster', year: '1833', group: 'Older English Bibles',
    description: 'The King James Bible with words that had changed their meaning or dropped out of use replaced by Noah Webster, the dictionary maker. Italics as in the KJV.',
    basis: 'A light revision of the KJV itself, from the same Hebrew and Greek Received Text.',
    kjvText: false, strongs: false, italics: true, redLetters: false, marginMarks: false, apocrypha: false, lang: 'en',
  },
  {
    id: 'ylt', pack: 'ylt', name: 'Young’s Literal Translation', short: 'YLT', year: '1898', group: 'Older English Bibles',
    description: 'Robert Young’s word-for-word translation, which keeps the Hebrew and Greek tenses and word order even where the English reads roughly. A study aid for seeing what the original says.',
    basis: 'From the Hebrew and the Greek Received Text, the same texts as the KJV.',
    kjvText: false, strongs: false, italics: false, redLetters: false, marginMarks: false, apocrypha: false, lang: 'en-GB',
  },
  {
    id: 'darby', pack: 'darby', name: 'Darby Translation', short: 'Darby', year: '1890', group: 'Older English Bibles',
    description: 'J. N. Darby’s careful literal translation, with his own notes. Words he supplied are in italics.',
    basis: 'From the Hebrew and a Greek text Darby weighed himself. It leaves out three verses the KJV prints (Matthew 23:14, Acts 8:37 and 15:34).',
    kjvText: false, strongs: false, italics: true, redLetters: false, marginMarks: false, footnotes: true, apocrypha: false, lang: 'en-GB',
  },
  {
    id: 'dra', pack: 'dra', name: 'Douay-Rheims Bible', short: 'Douay', year: '1899', group: 'Older English Bibles',
    description: 'The Roman Catholic English Bible, in Bishop Challoner’s revision as printed in America in 1899. It numbers the Psalms and some chapters its own way; verse numbers here follow the KJV, with its own numbers shown in grey.',
    basis: 'Translated from the Latin Vulgate. The reader includes the 66 books. Studies uses the 1611 English text for the Apocrypha.',
    kjvText: false, strongs: false, italics: false, redLetters: false, marginMarks: false, apocrypha: true, lang: 'en',
    apocryphaBooks: ['TOB', 'JDT', 'ESG', 'WIS', 'SIR', 'BAR', 'S3Y', 'SUS', 'BEL', '1MA', '2MA'],
  },
  {
    id: 'asv', pack: 'asv', name: 'American Standard Version', short: 'ASV', year: '1901', group: 'Modern English',
    description: 'The American edition of the Revised Version, a revision of the KJV. Known for its accuracy, and for “Jehovah” where the KJV has LORD. Italics as in the KJV.',
    basis: 'From the Hebrew and the Westcott and Hort Greek text, which differs from the Received Text behind the KJV. It leaves 16 verses the KJV prints out of its text, giving them in footnotes; each place says so.',
    kjvText: false, strongs: false, italics: true, redLetters: false, marginMarks: false, footnotes: true, apocrypha: false, lang: 'en',
  },
  {
    id: 'web', pack: 'web', name: 'World English Bible', short: 'WEB', year: '2020', group: 'Modern English',
    description: 'A modern English update of the ASV, made to be free for everyone. Red letters and the translators’ footnotes.',
    basis: 'From the Hebrew and the Majority Text of the Greek New Testament, which is close to the Received Text behind the KJV. It leaves out four verses the KJV prints (Luke 17:36, Acts 8:37, 15:34 and 24:7), giving them in footnotes.',
    kjvText: false, strongs: false, italics: false, redLetters: true, marginMarks: false, footnotes: true, apocrypha: false, lang: 'en',
  },
  {
    id: 'bsb', pack: 'bsb', name: 'Berean Standard Bible', short: 'BSB', year: '2022', group: 'Modern English',
    description: 'A clear, modern translation that reads easily aloud, with section headings and the translators’ footnotes. Given to the public domain in 2023.',
    basis: 'From the Hebrew and a modern critical Greek text. It leaves out 16 verses the KJV prints, such as Acts 8:37; each place says so.',
    kjvText: false, strongs: false, italics: false, redLetters: false, marginMarks: false, footnotes: true, apocrypha: false, lang: 'en',
  },
];

function online(id: OnlineId, gateway: string, short: string, name: string, year: string, description: string) {
  return {
    id, gateway, short, name, year, description, pack: '', group: 'Online and personal copies',
    kjvText: false, strongs: false, italics: false, redLetters: false, marginMarks: false, apocrypha: false, lang: 'en',
  } as const satisfies Edition;
}

// These are catalogue entries only. Never build or distribute a Bible pack for one of these IDs.
export const ONLINE_EDITIONS = [
  online('nasb1995', 'NASB1995', 'NASB 95', 'New American Standard Bible 1995', '1995', 'The earlier NASB update, with traditional phrasing and close attention to word order.'),
  online('nasb2020', 'NASB', 'NASB 20', 'New American Standard Bible 2020', '2020', 'The later NASB revision, with updated vocabulary and sentence structure.'),
  online('lsb', 'LSB', 'LSB', 'Legacy Standard Bible', '2021', 'A revision of the NASB 1995 that uses Yahweh for the divine name.'),
  online('nkjv', 'NKJV', 'NKJV', 'New King James Version', '1982', 'Modern English in the King James tradition, with variant readings in the notes.'),
  online('nrsvue', 'NRSVUE', 'NRSVue', 'New Revised Standard Version Updated Edition', '2021', 'A revision of the NRSV that draws on recent manuscript and language research.'),
  online('net', 'NET', 'NET', 'New English Translation', '2019', 'Open the web edition to read the translators’ explanations of manuscript differences.'),
];
export type OnlineEdition = typeof ONLINE_EDITIONS[number];
export const onlineEdition = (id: string) => ONLINE_EDITIONS.find(e => e.id === id);
export const EDITION_GROUPS: EditionGroup[] = ['King James', 'Older English Bibles', 'Modern English', 'Online and personal copies'];

export const DEFAULT_EDITION: EditionId = 'kjv';
export const editionById = (id: string | undefined): Edition => EDITIONS.find((e) => e.id === id) ?? onlineEdition(id ?? '') ?? EDITIONS[0];

// These deliberately have no Bible book number or testament. They cannot produce Bible verse IDs.
export interface StudyWriting {
  id: string;
  name: string;
  slug: string;
  chapters: number;
  first: number;
  source: '1611' | 'other';
  /** Printed chapter labels when sections do not run in a single numeric sequence. */
  sections?: string[];
}

export const APOCRYPHA: StudyWriting[] = [
  { id: '1ES', name: '1 Esdras', slug: '1-esdras', chapters: 9, first: 1, source: '1611' },
  { id: '2ES', name: '2 Esdras', slug: '2-esdras', chapters: 16, first: 1, source: '1611' },
  { id: 'TOB', name: 'Tobit', slug: 'tobit', chapters: 14, first: 1, source: '1611' },
  { id: 'JDT', name: 'Judith', slug: 'judith', chapters: 16, first: 1, source: '1611' },
  { id: 'ESG', name: 'Rest of Esther', slug: 'rest-of-esther', chapters: 7, first: 10, source: '1611' },
  { id: 'WIS', name: 'Wisdom', slug: 'wisdom', chapters: 19, first: 1, source: '1611' },
  { id: 'SIR', name: 'Ecclesiasticus', slug: 'ecclesiasticus', chapters: 51, first: 1, source: '1611' },
  { id: 'BAR', name: 'Baruch', slug: 'baruch', chapters: 6, first: 1, source: '1611' },
  { id: 'S3Y', name: 'Song of the Three Children', slug: 'song-of-the-three-children', chapters: 1, first: 1, source: '1611' },
  { id: 'SUS', name: 'Susanna', slug: 'susanna', chapters: 1, first: 1, source: '1611' },
  { id: 'BEL', name: 'Bel and the Dragon', slug: 'bel-and-the-dragon', chapters: 1, first: 1, source: '1611' },
  { id: 'MAN', name: 'Prayer of Manasses', slug: 'prayer-of-manasses', chapters: 1, first: 1, source: '1611' },
  { id: '1MA', name: '1 Maccabees', slug: '1-maccabees', chapters: 16, first: 1, source: '1611' },
  { id: '2MA', name: '2 Maccabees', slug: '2-maccabees', chapters: 15, first: 1, source: '1611' },
];

const odebergSections = Array.from({ length: 48 }, (_, i) => String(i + 1)).flatMap(n => {
  if (n === '15') return ['15', '15B'];
  if (n === '22') return ['22A', '22B', '22C'];
  if (n === '48') return ['48A', '48B', '48C', '48D'];
  return [n];
});

export const WRITINGS: StudyWriting[] = [...APOCRYPHA,
  { id: 'ENO', name: '1 Enoch', slug: '1-enoch', chapters: 108, first: 1, source: 'other' },
  { id: '2EN', name: '2 Enoch', slug: '2-enoch', chapters: 68, first: 1, source: 'other' },
  { id: '3EN', name: '3 Enoch', slug: '3-enoch', chapters: odebergSections.length, first: 1, source: 'other', sections: odebergSections },
  { id: 'JUB', name: 'Jubilees', slug: 'jubilees', chapters: 50, first: 1, source: 'other' },
  { id: 'JSH', name: 'Book of Jasher', slug: 'jasher', chapters: 91, first: 1, source: 'other' },
];

export const firstWritingsVerse = (book: StudyWriting, chapter: number) => book.id === 'ESG' && chapter === 10 ? 4 : 1;
export const WRITINGS_PACK = 'study-writings';
export type WritingsPack = Record<string, string[][]>;
