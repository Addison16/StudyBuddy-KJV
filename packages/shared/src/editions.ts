// The Bibles a reader can switch between, and the Apocrypha books that only the AV 1611 prints.
// Everything else in the app (notes, highlights, studies, search, quotes and AI help) keeps using the
// default text, so a verse id means the same verse whichever Bible is on screen.
import type { Book } from './books';

export type EditionId = 'kjv' | 'kjv-cambridge' | 'av1611';

export interface Edition {
  id: EditionId;
  /** The pack that holds its text. */
  pack: string;
  name: string;
  /** A few letters for the reader bar. */
  short: string;
  year: string;
  description: string;
  /** Strong's numbers on its words, so the word tools work. */
  strongs: boolean;
  /** Supplied words marked, so they can be shown in italics. */
  italics: boolean;
  /** Words of Christ marked, so they can be shown in red. */
  redLetters: boolean;
  /** The translators' margin notes are marked in the text (†). */
  marginMarks: boolean;
  /** It prints the Apocrypha. */
  apocrypha: boolean;
}

export const EDITIONS: Edition[] = [
  {
    id: 'kjv', pack: 'kjv', name: 'King James Version', short: 'KJV', year: '1769',
    description: 'The standard Oxford text of 1769, checked word for word. Italics, red letters, margin notes and word meanings.',
    strongs: true, italics: true, redLetters: true, marginMarks: true, apocrypha: false,
  },
  {
    id: 'kjv-cambridge', pack: 'kjv-cambridge', name: 'KJV – Cambridge edition', short: 'Cambridge', year: 'c. 1920',
    description: 'The King James text as Cambridge University Press printed it around 1920. Italics, no word meanings.',
    strongs: false, italics: true, redLetters: false, marginMarks: false, apocrypha: false,
  },
  {
    id: 'av1611', pack: 'av1611', name: 'AV 1611', short: '1611', year: '1611',
    description: 'The first edition in its original spelling: “In the beginning God created the Heauen, and the Earth.” With the Apocrypha, marked.',
    strongs: false, italics: false, redLetters: false, marginMarks: false, apocrypha: true,
  },
];

export const DEFAULT_EDITION: EditionId = 'kjv';
export const editionById = (id: string | undefined): Edition => EDITIONS.find((e) => e.id === id) ?? EDITIONS[0];

/** An Apocrypha book. `n` continues after Revelation so it never collides with a Bible verse id. */
export interface ApocryphaBook extends Book {
  apocrypha: true;
  /** Why this book is not counted as Scripture, in a sentence or two. */
  caution: string;
  /** Set when the book is missing from the source, with the reason. It is listed but cannot be opened. */
  missing?: string;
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
  body: [
    'The 1611 King James Bible printed these books between the Old and New Testaments, under the heading “Apocrypha”, but its translators did not count them as Scripture.',
    'They were never part of the Hebrew Bible that Jesus and the apostles used, and no New Testament writer quotes them as Scripture. They contain mistakes of history and teachings that disagree with the rest of the Bible.',
    'The Church of England read them “for example of life and instruction of manners; but yet doth it not apply them to establish any doctrine” (Article VI, 1571). The Westminster Confession (1646) says they are “not being of divine inspiration” and “of no authority in the Church of God”. Most King James Bibles have been printed without them since the 1820s.',
    'Read them as old history and literature, not as the word of God, and test anything in them against Scripture.',
  ],
};

export const APOCRYPHA: ApocryphaBook[] = AROWS.map(([id, name, short, chapters, slug, caution], i) => ({
  n: 67 + i, id, name, short, slug, t: 'OT', chapters, group: 'Apocrypha', aliases: [], apocrypha: true, caution,
}));

/** The 1611 transcription the app uses has only the first chapter of the Rest of Esther, so the book is listed but closed. */
APOCRYPHA.find((b) => b.id === 'ESG')!.missing =
  'The public transcription of the 1611 that Study Buddy uses has lost chapters 11 to 16 of this book, so it is not shown rather than shown incomplete.';

export const APOCRYPHA_BY_ID: Record<string, ApocryphaBook> = Object.fromEntries(APOCRYPHA.map((b) => [b.id, b]));
export const isApocrypha = (b: Book | undefined): b is ApocryphaBook => !!b && (b as ApocryphaBook).apocrypha === true;
