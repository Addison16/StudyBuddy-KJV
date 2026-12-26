// The words of the game: stage names and verses, the 202 seals, and the point values.
// Everything a reader sees is here, so any name can change without touching the rules in game.ts.
// The content build checks every quotation in this file against the KJV text, as it does for studies.
import { BOOKS } from './books';

// ---------------------------------------------------------------- points

/**
 * Point values, each row in force from its start time (ms). A later change adds a row with a new date,
 * so a record keeps the value that applied when it was made. Points already earned never change.
 */
export const POINT_TABLE = [
  {
    from: 0,
    verse: 1, // each verse of a chapter read or heard, once a chapter a day
    session: [25, 50, 75, 100], // a study session, by depth 1 to 4
    review: 5, // a memory verse reviewed, once a verse a day
    heart: 50, // a verse learned by heart, once a verse
    answer: 30, // one of the built-in answers practiced, once an answer
    word: 2, // an old word met in the word helper, once a word
    goal: 10, // the daily goal met, once a day
    right: 2, // a right answer in a practice round
    round: 10, // most a practice round can earn
    rounds: 3, // practice rounds a day that earn points
  },
] as const;
export type PointRow = (typeof POINT_TABLE)[number];

// ---------------------------------------------------------------- stages

export interface StageDef {
  id: string;
  name: string;
  from: number;
  verse: string;
  ref: string;
}

/** Seven stages name where the tree is. A stage names the tree, never the person. */
export const STAGES: StageDef[] = [
  { id: 'seed', name: 'Seed', from: 1, verse: 'The seed is the word of God.', ref: 'Luke 8:11' },
  { id: 'sprout', name: 'Sprout', from: 5, verse: 'first the blade, then the ear, after that the full corn in the ear', ref: 'Mark 4:28' },
  { id: 'sapling', name: 'Sapling', from: 10, verse: 'desire the sincere milk of the word, that ye may grow thereby', ref: '1 Peter 2:2' },
  { id: 'young', name: 'Young tree', from: 20, verse: 'he shall be like a tree planted by the rivers of water', ref: 'Psalm 1:3' },
  { id: 'rooted', name: 'Rooted tree', from: 30, verse: 'that spreadeth out her roots by the river', ref: 'Jeremiah 17:8' },
  { id: 'fruitful', name: 'Fruitful tree', from: 40, verse: 'that bringeth forth his fruit in his season', ref: 'Psalm 1:3' },
  { id: 'flourishing', name: 'Flourishing tree', from: 50, verse: 'They shall still bring forth fruit in old age; they shall be fat and flourishing', ref: 'Psalm 92:14' },
];

/** The one quiet line under the tree on the Progress tab. */
export const INCREASE = { lead: 'Levels count what you have read.', verse: 'God that giveth the increase.', ref: '1 Corinthians 3:7' };

// ---------------------------------------------------------------- seals

export type FamilyId = 'first' | 'books' | 'chapters' | 'landmarks' | 'study' | 'memory' | 'words' | 'answers' | 'days' | 'plans' | 'practice' | 'together';

export const FAMILIES: { id: FamilyId; name: string; count: number }[] = [
  { id: 'first', name: 'First steps', count: 13 },
  { id: 'books', name: 'Books', count: 76 },
  { id: 'chapters', name: 'Chapters read', count: 6 },
  { id: 'landmarks', name: 'Landmarks', count: 31 },
  { id: 'study', name: 'Study', count: 30 },
  { id: 'memory', name: 'Memory', count: 11 },
  { id: 'words', name: 'Words', count: 5 },
  { id: 'answers', name: 'Answers', count: 3 },
  { id: 'days', name: 'Days', count: 17 },
  { id: 'plans', name: 'Plans', count: 6 },
  { id: 'practice', name: 'Practice', count: 3 },
  { id: 'together', name: 'Together', count: 1 },
];

export interface SealDef {
  id: string;
  fam: FamilyId;
  name: string;
  /** The short word or number set in the middle of the seal. */
  mark: string;
  /** One line on how it is earned. */
  how: string;
  /** A sub-heading inside the family, such as "Collections". */
  group: string;
  /** 1 and up for a seal in a row of tiers, such as 10, 50 and 100 chapters. Drawn as notches on the rim. */
  tier: number;
  /** Hidden seals show only a question mark until they are earned. */
  hidden: boolean;
  /** Books family: the USFM id of the book. */
  book?: string;
  /** The number a tiered seal needs. */
  need?: number;
}

const SEAL_LIST: SealDef[] = [];
function seal(fam: FamilyId, id: string, name: string, mark: string, how: string, opt: Partial<SealDef> = {}) {
  SEAL_LIST.push({ id, fam, name, mark, how, group: '', tier: 0, hidden: false, ...opt });
}
const fmt = (n: number) => n.toLocaleString('en-US');
function tiers(fam: FamilyId, prefix: string, list: number[], group: string, name: (n: number) => string, how: (n: number) => string, mark: (n: number) => string = String) {
  list.forEach((n, i) => seal(fam, `${prefix}${n}`, name(n), mark(n), how(n), { group, tier: i + 1, need: n }));
}

// First steps: each marks the first use of a part of the app.
seal('first', 'first-chapter', 'First chapter', 'Read', 'Read your first chapter.');
seal('first', 'first-highlight', 'First highlight', 'Mark', 'Highlight a verse.');
seal('first', 'first-note', 'First note', 'Note', 'Write a note on a verse.');
seal('first', 'place-kept', 'A place kept', 'Kept', 'Bookmark a verse.');
seal('first', 'old-words', 'Old words made plain', 'Word', 'Open the word helper on a word.');
seal('first', 'line-upon-line', 'Line upon line', 'Line', 'Follow a related verse.');
seal('first', 'hearing', 'Faith cometh by hearing', 'Hear', 'Listen to a chapter read aloud.');
seal('first', 'for-later', 'For later', 'Later', 'Park a question with Later.');
seal('first', 'came-back', 'Came back to it', 'Back', 'Mark a follow-up done.');
seal('first', 'first-session', 'First session', 'Study', 'Finish a study session.');
seal('first', 'verse-to-keep', 'A verse to keep', 'Keep', 'Add a memory verse.');
seal('first', 'reason-of-hope', 'A reason of the hope', 'Hope', 'Practice one of the built-in answers.');
seal('first', 'plan-to-follow', 'A plan to follow', 'Plan', 'Start a reading plan.');

// Books: one for each of the 66, and ten collections.
for (const b of BOOKS) seal('books', `book-${b.id}`, b.name, b.short, `Read every chapter of ${b.name}.`, { book: b.id });
/** Collections: [id, name, mark, how, the books in it as USFM ids]. */
export const COLLECTIONS_OF_BOOKS: [string, string, string, string, string[]][] = (() => {
  const span = (from: string, to: string) => {
    const a = BOOKS.findIndex((b) => b.id === from), z = BOOKS.findIndex((b) => b.id === to);
    return BOOKS.slice(a, z + 1).map((b) => b.id);
  };
  return [
    ['col-law', 'The Law', 'Law', 'Finish the five books from Genesis to Deuteronomy.', span('GEN', 'DEU')],
    ['col-history', 'The History', 'Hist', 'Finish the twelve books from Joshua to Esther.', span('JOS', 'EST')],
    ['col-poetry', 'The Poetry', 'Poet', 'Finish the five books from Job to Song of Solomon.', span('JOB', 'SNG')],
    ['col-prophets', 'The Prophets', 'Proph', 'Finish the seventeen books from Isaiah to Malachi.', span('ISA', 'MAL')],
    ['col-gospels', 'The Four Gospels', 'Gosp', 'Finish Matthew, Mark, Luke and John.', span('MAT', 'JHN')],
    ['col-letters', 'The Letters', 'Lett', 'Finish the twenty-one letters from Romans to Jude.', span('ROM', 'JUD')],
    ['col-small', 'Five small books', 'Five', 'Finish Obadiah, Philemon, 2 John, 3 John and Jude. Each is one chapter.', ['OBA', 'PHM', '2JN', '3JN', 'JUD']],
    ['col-ot', 'Old Testament', 'OT', 'Finish all 39 books of the Old Testament.', span('GEN', 'MAL')],
    ['col-nt', 'New Testament', 'NT', 'Finish all 27 books of the New Testament.', span('MAT', 'REV')],
    ['col-bible', 'The whole Bible', 'All', 'Finish all 66 books. This seal also counts each time through.', span('GEN', 'REV')],
  ];
})();
for (const [id, name, mark, how] of COLLECTIONS_OF_BOOKS) seal('books', id, name, mark, how, { group: 'Collections' });

tiers('chapters', 'chapters-', [10, 50, 100, 250, 500, 1000], '', (n) => `${fmt(n)} chapters`, (n) => `Read ${fmt(n)} different chapters in the app.`);

/** Thirty landmarks, hidden until read. Any one of the listed ranges finds it: [USFM id, first chapter, last chapter]. */
export const LANDMARKS: { id: string; name: string; passage: string; mark: string; ranges: [string, number, number][] }[] = [
  { id: 'lm-creation', name: 'The creation', passage: 'Genesis 1', mark: 'Gen 1', ranges: [['GEN', 1, 1]] },
  { id: 'lm-fall', name: 'The fall, and the first promise', passage: 'Genesis 3', mark: 'Gen 3', ranges: [['GEN', 3, 3]] },
  { id: 'lm-red-sea', name: 'The Red Sea', passage: 'Exodus 14', mark: 'Exod 14', ranges: [['EXO', 14, 14]] },
  { id: 'lm-commandments', name: 'The Ten Commandments', passage: 'Exodus 20', mark: 'Exod 20', ranges: [['EXO', 20, 20]] },
  { id: 'lm-goliath', name: 'David and Goliath', passage: '1 Samuel 17', mark: '1 Sam 17', ranges: [['1SA', 17, 17]] },
  { id: 'lm-tree', name: 'The tree by the rivers', passage: 'Psalm 1', mark: 'Ps 1', ranges: [['PSA', 1, 1]] },
  { id: 'lm-shepherd', name: 'The shepherd psalm', passage: 'Psalm 23', mark: 'Ps 23', ranges: [['PSA', 23, 23]] },
  { id: 'lm-shortest', name: 'The shortest chapter', passage: 'Psalm 117', mark: 'Ps 117', ranges: [['PSA', 117, 117]] },
  { id: 'lm-longest', name: 'The longest chapter', passage: 'Psalm 119', mark: 'Ps 119', ranges: [['PSA', 119, 119]] },
  { id: 'lm-degrees', name: 'The Songs of degrees', passage: 'Psalms 120 to 134', mark: 'Ps 120', ranges: [['PSA', 120, 134]] },
  { id: 'lm-servant', name: 'The suffering servant', passage: 'Isaiah 53', mark: 'Isa 53', ranges: [['ISA', 53, 53]] },
  { id: 'lm-dry-bones', name: 'The valley of dry bones', passage: 'Ezekiel 37', mark: 'Ezek 37', ranges: [['EZK', 37, 37]] },
  { id: 'lm-river', name: 'The river', passage: 'Ezekiel 47', mark: 'Ezek 47', ranges: [['EZK', 47, 47]] },
  { id: 'lm-furnace', name: 'The fiery furnace', passage: 'Daniel 3', mark: 'Dan 3', ranges: [['DAN', 3, 3]] },
  { id: 'lm-lions', name: "The lions' den", passage: 'Daniel 6', mark: 'Dan 6', ranges: [['DAN', 6, 6]] },
  { id: 'lm-sermon', name: 'The Sermon on the Mount', passage: 'Matthew 5 to 7', mark: 'Matt 5', ranges: [['MAT', 5, 7]] },
  { id: 'lm-birth', name: 'The birth of Jesus', passage: 'Luke 2', mark: 'Luke 2', ranges: [['LUK', 2, 2]] },
  { id: 'lm-lost', name: 'The lost sheep, the lost coin and the lost son', passage: 'Luke 15', mark: 'Luke 15', ranges: [['LUK', 15, 15]] },
  { id: 'lm-born-again', name: 'Ye must be born again', passage: 'John 3', mark: 'John 3', ranges: [['JHN', 3, 3]] },
  { id: 'lm-lazarus', name: 'Lazarus raised', passage: 'John 11', mark: 'John 11', ranges: [['JHN', 11, 11]] },
  { id: 'lm-cross', name: 'The cross', passage: 'Matthew 27, Mark 15, Luke 23 or John 19', mark: 'Cross', ranges: [['MAT', 27, 27], ['MRK', 15, 15], ['LUK', 23, 23], ['JHN', 19, 19]] },
  { id: 'lm-tomb', name: 'The empty tomb', passage: 'Matthew 28, Mark 16, Luke 24 or John 20', mark: 'Tomb', ranges: [['MAT', 28, 28], ['MRK', 16, 16], ['LUK', 24, 24], ['JHN', 20, 20]] },
  { id: 'lm-pentecost', name: 'Pentecost', passage: 'Acts 2', mark: 'Acts 2', ranges: [['ACT', 2, 2]] },
  { id: 'lm-damascus', name: 'The road to Damascus', passage: 'Acts 9', mark: 'Acts 9', ranges: [['ACT', 9, 9]] },
  { id: 'lm-no-condemnation', name: 'No condemnation, and no separation', passage: 'Romans 8', mark: 'Rom 8', ranges: [['ROM', 8, 8]] },
  { id: 'lm-charity', name: 'The charity chapter', passage: '1 Corinthians 13', mark: '1 Cor 13', ranges: [['1CO', 13, 13]] },
  { id: 'lm-resurrection', name: 'The resurrection chapter', passage: '1 Corinthians 15', mark: '1 Cor 15', ranges: [['1CO', 15, 15]] },
  { id: 'lm-armour', name: 'The whole armour of God', passage: 'Ephesians 6', mark: 'Eph 6', ranges: [['EPH', 6, 6]] },
  { id: 'lm-faith', name: 'The faith chapter', passage: 'Hebrews 11', mark: 'Heb 11', ranges: [['HEB', 11, 11]] },
  { id: 'lm-new-earth', name: 'The new heaven and the new earth', passage: 'Revelation 21 to 22', mark: 'Rev 21', ranges: [['REV', 21, 22]] },
];
for (const lm of LANDMARKS) seal('landmarks', lm.id, lm.name, lm.mark, `Read ${lm.passage}.`, { hidden: true });
seal('landmarks', 'hid-treasures', 'Hid treasures', '30', 'Find all thirty landmarks. The name is from Proverbs 2:4.');

tiers('study', 'sessions-', [10, 25, 50, 100, 250], 'Sessions', (n) => `${n} sessions`, (n) => `Finish ${n} study sessions.`);
/** The built-in studies: [study id, title, mark]. */
export const BUILTIN_STUDIES: [string, string, string][] = [
  ['meet-jesus', 'Meet Jesus', 'Jesus'],
  ['sure-of-salvation', 'Sure of Your Salvation', 'Sure'],
  ['learning-to-pray', 'Learning to Pray', 'Pray'],
  ['how-to-read-your-bible', 'How to Read Your Bible', 'Read'],
  ['life-in-the-church', 'Life in the Church', 'Church'],
  ['romans', 'Romans', 'Rom'],
  ['sermon-on-the-mount', 'The Sermon on the Mount', 'Mount'],
  ['holy-spirit', 'The Holy Spirit and His Fruit', 'Spirit'],
  ['genesis', 'Genesis', 'Gen'],
  ['sharing-your-faith', 'Sharing Your Faith', 'Share'],
  ['hebrews', 'Hebrews', 'Heb'],
  ['christ-in-the-ot', 'Christ in the Old Testament', 'Christ'],
  ['covenants', 'The Covenants', 'Cov'],
  ['knowing-god', 'Knowing God', 'God'],
  ['daniel-revelation', 'Daniel and Revelation', 'Dan'],
  ['jehovah-and-yhwh', 'Jehovah and the desert-god claim', 'YHWH'],
  ['is-jesus-god', 'How do we know Jesus is God?', 'Lord'],
];
for (const [id, title, mark] of BUILTIN_STUDIES) seal('study', `study-${id}`, title, mark, `Finish every session of ${title}${title.endsWith('?') ? '' : '.'}`, { group: 'Studies' });
/** Shelves: [shelf id as in SHELVES, name, mark]. */
export const SHELF_SEALS: [string, string, string][] = [
  ['first-steps', 'First Steps', 'Steps'],
  ['growing', 'Growing', 'Grow'],
  ['deep-waters', 'Deep Waters', 'Deep'],
];
for (const [id, name, mark] of SHELF_SEALS) seal('study', `shelf-${id}`, name, mark, `Finish every built-in study on the ${name} shelf.`, { group: 'Shelves' });
const DEPTH_SEALS: [string, string][] = [['Ankle deep', 'Ankle'], ['Knee deep', 'Knee'], ['Waist deep', 'Waist'], ['Waters to swim in', 'Swim']];
DEPTH_SEALS.forEach(([name, mark], i) => seal('study', `depth-${i + 1}`, name, mark, 'Finish a whole study at this depth.', { group: 'Depths', need: i + 1 }));
seal('study', 'own-study', 'A study of your own', 'Own', 'Write a study of your own and publish it.', { group: 'Yours' });

tiers('memory', 'heart-', [1, 5, 10, 25, 50, 100], 'By heart', (n) => `${n} ${n === 1 ? 'verse' : 'verses'} by heart`,
  (n) => `Learn ${n} ${n === 1 ? 'verse' : 'verses'} by heart. A verse is by heart after five right reviews in a row.`);
/** The memory sets: [set id, name, mark]. */
export const MEMORY_SET_SEALS: [string, string, string][] = [
  ['first-five', 'First five', 'Five'],
  ['romans-road', 'The Romans Road', 'Road'],
  ['promises', 'Promises to hold', 'Hold'],
  ['psalm-23', 'Psalm 23', 'Ps 23'],
  ['ten-commandments', 'The Ten Commandments', 'Ten'],
];
for (const [id, name, mark] of MEMORY_SET_SEALS) seal('memory', `set-${id}`, name, mark, `Learn every verse of ${name} by heart.`, { group: 'Sets' });

tiers('words', 'words-', [10, 50, 100, 250], '', (n) => `${n} words`, (n) => `Meet ${n} old words in the word helper.`);
seal('words', 'words-all', 'Every word', 'All', 'Meet every word in the word helper.', { tier: 5 });

tiers('answers', 'answers-', [5, 10], '', (n) => `${n} answers`, (n) => `Practice ${n} of the built-in answers.`);
seal('answers', 'answers-20', 'Ready always', 'All', 'Practice every built-in answer. The name is from 1 Peter 3:15.', { tier: 3, need: 20 });

tiers('days', 'days-', [7, 30, 100, 365, 1000], 'Days in the Word', (n) => `${fmt(n)} days in the Word`, (n) => `Read on ${fmt(n)} days. The days do not have to be in a row.`);
tiers('days', 'weeks-', [2, 4, 12, 26, 52], 'Weeks kept in a row', (n) => `${n} weeks kept`, (n) => `Keep ${n} weeks in a row. A week is kept with five days out of seven.`);
tiers('days', 'goals-', [1, 7, 30, 100, 365], 'Daily goals met', (n) => (n === 1 ? 'First daily goal' : `${n} daily goals`), (n) => (n === 1 ? 'Meet your daily goal once.' : `Meet your daily goal ${n} times.`));
seal('days', 'early', 'Early will I seek thee', 'Early', 'Read before 7 AM on seven days. Psalm 63:1.', { hidden: true, group: 'Hidden' });
seal('days', 'night', 'In the night watches', 'Night', 'Read after 9 PM on seven days. Psalm 63:6.', { hidden: true, group: 'Hidden' });

/** The six reading plans: [plan id, name, mark]. */
export const PLAN_SEALS: [string, string, string][] = [
  ['start-here', 'Start here', 'Start'],
  ['gospels', 'The four Gospels', 'Gosp'],
  ['psalms-proverbs', 'Psalms and Proverbs', 'Ps Pr'],
  ['new-testament', 'The New Testament', 'NT'],
  ['bible-year', 'The whole Bible in a year', '1 yr'],
  ['bible-two-years', 'The whole Bible in two years', '2 yr'],
];
for (const [id, name, mark] of PLAN_SEALS) seal('plans', `plan-${id}`, name, mark, `Finish the reading plan ${name}.`);

seal('practice', 'practice-first', 'First round', 'Round', 'Play your first practice round.');
seal('practice', 'practice-four', 'All four games', 'Four', 'Play each of the four practice games.');
seal('practice', 'practice-ten', 'Ten rounds right', 'Ten', 'Finish ten practice rounds with every answer right.');
seal('together', 'one-accord', 'With one accord', 'One', 'Reach a shared goal with your group. Acts 2:46.');

export const SEALS: readonly SealDef[] = SEAL_LIST;
export const SEAL: Readonly<Record<string, SealDef>> = Object.fromEntries(SEAL_LIST.map((z) => [z.id, z]));

// ---------------------------------------------------------------- first uses

/** Tools whose first use is logged once as t:<tool>. Each one earns a First steps seal. */
export const FIRST_TOOLS = {
  highlight: 'first-highlight',
  note: 'first-note',
  bookmark: 'place-kept',
  related: 'line-upon-line',
  listen: 'hearing',
  later: 'for-later',
  'followup-done': 'came-back',
  'memory-add': 'verse-to-keep',
  plan: 'plan-to-follow',
  'own-study': 'own-study',
} as const;
export type FirstTool = keyof typeof FIRST_TOOLS;

// ---------------------------------------------------------------- practice games

export const PRACTICE_GAMES = [
  { id: 'words', name: 'Word match', blurb: 'Match an old word to its plain meaning.' },
  { id: 'order', name: 'Books in order', blurb: 'Put a handful of books in Bible order.' },
  { id: 'finish', name: 'Finish the verse', blurb: 'Choose the missing words of a verse.' },
  { id: 'where', name: 'Where is it found', blurb: 'Choose the reference for a well-known verse.' },
] as const;
export type PracticeGame = (typeof PRACTICE_GAMES)[number]['id'];
export const ROUND_QUESTIONS = 5;
