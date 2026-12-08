// The Bibles a reader can switch between, and the Apocrypha books that only the AV 1611 prints.
// Everything else in the app (notes, highlights, studies, search, quotes and AI help) keeps using the
// default text, so a verse id means the same verse whichever Bible is on screen.
import type { Book } from './books';

export type EditionId = 'kjv' | 'kjv-cambridge' | 'av1611' | 'geneva' | 'webster' | 'ylt' | 'darby' | 'dra' | 'asv' | 'web' | 'bsb';

export type EditionGroup = 'King James' | 'Older English Bibles' | 'Modern English';

export interface Edition {
  id: EditionId;
  /** The pack that holds its text. */
  pack: string;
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
  /** It prints the Apocrypha. */
  apocrypha: boolean;
  /** The Apocrypha books it has, when it prints the Apocrypha. */
  apocryphaBooks?: string[];
  /** How the Apocrypha's place in this Bible is described on the warning. */
  apocryphaNote?: string;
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
    description: 'The first edition in its original spelling: “In the beginning God created the Heauen, and the Earth.” With the Apocrypha, marked.',
    kjvText: true, strongs: false, italics: false, redLetters: false, marginMarks: false, apocrypha: true, lang: 'en-GB',
    apocryphaBooks: ['1ES', '2ES', 'TOB', 'JDT', 'ESG', 'WIS', 'SIR', 'BAR', 'S3Y', 'SUS', 'BEL', 'MAN', '1MA', '2MA'],
    apocryphaNote: 'The 1611 King James Bible printed these books between the Old and New Testaments, under the heading “Apocrypha”, but its translators did not count them as Scripture.',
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
    basis: 'Translated from the Latin Vulgate, not from the Hebrew and Greek. It places the Apocrypha among the books of the Old Testament.',
    kjvText: false, strongs: false, italics: false, redLetters: false, marginMarks: false, apocrypha: true, lang: 'en',
    apocryphaBooks: ['TOB', 'JDT', 'ESG', 'WIS', 'SIR', 'BAR', 'S3Y', 'SUS', 'BEL', '1MA', '2MA'],
    apocryphaNote: 'The Douay-Rheims, a Roman Catholic Bible, prints these books and additions among the books of the Old Testament, and the Roman Catholic Church counts them as Scripture. Protestant Bibles do not.',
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

export const EDITION_GROUPS: EditionGroup[] = ['King James', 'Older English Bibles', 'Modern English'];

export const DEFAULT_EDITION: EditionId = 'kjv';
export const editionById = (id: string | undefined): Edition => EDITIONS.find((e) => e.id === id) ?? EDITIONS[0];

/** An Apocrypha book. `n` continues after Revelation so it never collides with a Bible verse id. */
export interface ApocryphaBook extends Book {
  apocrypha: true;
  /** Why this book is not counted as Scripture, in a sentence or two. */
  caution: string;
}

type ARow = [string, string, string, number, string, string];
const AROWS: ARow[] = [
  ['1ES', '1 Esdras', '1 Esd', 9, '1-esdras',
    'It retells parts of 2 Chronicles, Ezra and Nehemiah out of their order, and adds a contest of three young guards (chapters 3 and 4) that is found nowhere in the Hebrew Scriptures.'],
  ['2ES', '2 Esdras', '2 Esd', 16, '2-esdras',
    'A book of visions written long after Ezra, around AD 100, with later Christian chapters added at both ends. Even the Roman Catholic Council of Trent left it out of its Bible.'],
  ['TOB', 'Tobit', 'Tob', 14, 'tobit',
    'A story with an angel who gives a false name (5:12) and a fish’s heart and liver burned to drive away a devil (6:7, 8:2). It teaches that giving alms “shall purge away all sinne” (12:9), against the Bible’s teaching that only Christ’s blood cleanses from sin (1 John 1:7).'],
  ['JDT', 'Judith', 'Jdt', 16, 'judith',
    'It makes Nebuchadnezzar king of the Assyrians, reigning in Nineveh (1:1, 1:7). He was king of Babylon, and Nineveh had already fallen before he came to the throne.'],
  ['ESG', 'Rest of Esther', 'Rest Esth', 7, 'rest-of-esther',
    'Additions in Greek to the book of Esther, which are not in the Hebrew Esther.'],
  ['WIS', 'Wisdom', 'Wisd', 19, 'wisdom',
    'It speaks as if Solomon wrote it, but it was written in Greek centuries after him. It teaches that a good soul existed before its body (8:19-20).'],
  ['SIR', 'Ecclesiasticus', 'Sir', 51, 'ecclesiasticus',
    'Written by Jesus the son of Sirach about 180 BC. Its own prologue asks pardon where the translation falls short, and it teaches that “almes maketh an attonement for sinnes” (3:30).'],
  ['BAR', 'Baruch', 'Bar', 6, 'baruch',
    'It claims to be written by Jeremiah’s scribe in Babylon (1:1), but the Bible says Baruch was taken to Egypt with Jeremiah (Jeremiah 43:6-7). Chapter 6 is the Epistle of Jeremy.'],
  ['S3Y', 'Song of the Three Children', 'Song Three', 1, 'song-of-the-three-children',
    'An addition in Greek to Daniel 3. It is not in the Hebrew and Aramaic book of Daniel.'],
  ['SUS', 'Susanna', 'Sus', 1, 'susanna',
    'An addition in Greek to the book of Daniel. It is not in the Hebrew and Aramaic book of Daniel.'],
  ['BEL', 'Bel and the Dragon', 'Bel', 1, 'bel-and-the-dragon',
    'An addition in Greek to the book of Daniel. It is not in the Hebrew and Aramaic book of Daniel.'],
  ['MAN', 'Prayer of Manasses', 'Pr Man', 1, 'prayer-of-manasses',
    'A prayer put in the mouth of King Manasseh (2 Chronicles 33:12-13). It is not in the Hebrew Scriptures, and even the Council of Trent left it out of its Bible.'],
  ['1MA', '1 Maccabees', '1 Macc', 16, '1-maccabees',
    'A useful history of the Jewish revolt (about 167 to 134 BC), but the book itself says there was no prophet among the people in those days (4:46, 9:27, 14:41).'],
  ['2MA', '2 Maccabees', '2 Macc', 15, '2-maccabees',
    'It teaches prayer and an offering for the sins of the dead (12:43-45), and its writer ends by saying that if he has written “slenderly, and meanly, it is that which I could attaine vnto” (15:38).'],
];

export const APOCRYPHA_CAUTION = {
  title: 'Apocrypha: not part of the Bible',
  /** The first paragraph comes from the Bible being read (Edition.apocryphaNote). */
  body: [
    'They were never part of the Hebrew Bible that Jesus and the apostles used, and no New Testament writer quotes them as Scripture. They contain mistakes of history and teachings that disagree with the rest of the Bible.',
    'The Church of England read them “for example of life and instruction of manners; but yet doth it not apply them to establish any doctrine” (Article VI, 1571). The Westminster Confession (1646) says they are “not being of divine inspiration” and “of no authority in the Church of God”. Most King James Bibles have been printed without them since the 1820s.',
    'Read them as old history and literature, not as the word of God, and test anything in them against Scripture.',
  ],
};

export const APOCRYPHA: ApocryphaBook[] = AROWS.map(([id, name, short, chapters, slug, caution], i) => ({
  n: 67 + i, id, name, short, slug, t: 'OT', chapters, group: 'Apocrypha', aliases: [], apocrypha: true, caution,
}));

/** Why an Apocrypha book cannot be opened in a Bible that prints the Apocrypha, or '' when it can. */
export function apocryphaMissing(book: ApocryphaBook, edition: Edition): string {
  // The 1611 transcription the app uses has only the first chapter of the Rest of Esther, so the book is listed but closed.
  if (edition.id === 'av1611' && book.id === 'ESG') return 'The public transcription of the 1611 that Study Buddy uses has lost chapters 11 to 16 of this book, so it is not shown rather than shown incomplete.';
  if (!edition.apocryphaBooks?.includes(book.id)) return `The ${edition.name} does not print this book.`;
  return '';
}
/** The Apocrypha books a Bible prints that can be opened, in the order the app lists them. */
export const apocryphaIn = (edition: Edition): ApocryphaBook[] => (edition.apocrypha ? APOCRYPHA.filter((b) => !apocryphaMissing(b, edition)) : []);
/** The first Bible that prints a book of the Apocrypha. */
export const editionWithBook = (bookId: string): Edition | undefined => EDITIONS.find((e) => e.apocryphaBooks?.includes(bookId) && !apocryphaMissing(APOCRYPHA_BY_ID[bookId], e));

export const APOCRYPHA_BY_ID: Record<string, ApocryphaBook> = Object.fromEntries(APOCRYPHA.map((b) => [b.id, b]));
export const isApocrypha = (b: Book | undefined): b is ApocryphaBook => !!b && (b as ApocryphaBook).apocrypha === true;
