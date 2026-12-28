import { editionById, firstWritingsVerse, WRITINGS, type StudyWriting } from '@sb/shared';

export const room = '/studies/apocrypha';
const ccc = 'https://www.vatican.va/content/catechism/en/';
const usccb = 'https://bible.usccb.org/bible/';
export const sources = {
  articles: 'https://www.churchofengland.org/liturgy/book-of-common-prayer/articles-religion',
  catholic: ccc + 'part_one/section_one/chapter_two/article_3/iv_the_canon_of_scripture.html',
  grace: ccc + 'part_three/section_one/chapter_three/article_2/iii_merit.html',
  prayer: ccc + 'part_one/section_two/chapter_three/article_12/iii_the_final_purification%2C_or_purgatory.html',
  ethiopia: 'https://academic.oup.com/book/57955/chapter-abstract/475817665',
  av: 'https://doi.org/10.5281/zenodo.1285692',
  esther: 'https://en.wikisource.org/w/index.php?oldid=12366815',
  enoch: 'https://sacred-texts.com/book/the-book-of-enoch',
  enoch2: 'https://en.wikisource.org/w/index.php?oldid=15868530',
  enoch3: 'https://archive.org/details/3enochorhebrewbo00unse',
  jubilees: 'https://ccel.org/ccel/c/charles/otpseudepig/files/jubilee/index.htm',
  jasher: 'https://www.ccel.org/ccel/anonymous/jasher/home.html',
};

export interface Guide {
  topic: 'Salvation' | 'Authority' | 'History' | 'Reading in context';
  question: string;
  aliases?: string;
  // Use the same chapter offsets as the reader. Labels for lettered sections come from the edition.
  passage: [chapter: number, start?: number, end?: number];
  observation: string;
  reading: string;
  answer: string;
  refs: string[];
  discuss: string;
  further?: [label: string, url: string];
}

export const guides: Record<string, Guide> = {
  TOB: {
    topic: 'Salvation', aliases: 'Tobias giving charity forgiveness alms',
    question: 'Can giving to the poor cleanse sin?', passage: [12, 8, 10],
    observation: 'Raphael commends prayer, fasting and generosity. Verse 9 says alms “shall purge away all sinne.”',
    reading: 'A Catholic reader may see giving as the fruit of grace and repentance. The Catholic catechism says no one can earn the initial grace of forgiveness.',
    answer: 'I believe the blood of Jesus Christ cleanses us from all sin. Paul places good works after salvation by grace through faith. I want to give generously, but I cannot make my gift a payment for sin.',
    refs: ['1 John 1:7', 'Ephesians 2:8-10', '2 Corinthians 9:7'],
    discuss: 'In Ephesians 2, what is the gift of God and what are we created to do afterward?',
    further: ['Catholic teaching on merit, `2010', sources.grace],
  },
  '2MA': {
    topic: 'Salvation', aliases: 'prayers for the dead purgatory sacrifice Judas Maccabeus resurrection',
    question: 'Should we pray for the sins of the dead?', passage: [12, 43, 45],
    observation: 'Judas sends money for a sin offering for fallen soldiers. The writer commends the act and connects prayer for the dead to hope in the resurrection.',
    reading: 'Catholic teaching cites this account in support of prayer for those who die in God’s grace and still need purification. It does not teach that money can buy a place in heaven.',
    answer: 'I share the hope of resurrection. Hebrews says Christ made one offering for sins for ever and places judgment after death. I find no instruction here for Christians to seek forgiveness for someone after death.',
    refs: ['Hebrews 10:10-14', 'Hebrews 9:27-28', '1 Corinthians 15:20-22'],
    discuss: 'Which part of Judas’s hope do we share? Which part of his practice would need a further command?',
    further: ['Catholic teaching on prayer for the dead, ``1030–1032', sources.prayer],
  },
  ENO: {
    topic: 'Authority', aliases: 'Book of Enoch Ethiopic Enoch Jude Watchers giants Nephilim',
    question: 'Does Jude make all of Enoch Scripture?', passage: [1, 9],
    observation: 'In 1 Enoch 1:9 the Lord comes with holy ones to judge the ungodly. Jude 14–15 names Enoch and gives a closely parallel prophecy.',
    reading: 'The close wording deserves attention. Ethiopian Orthodox Christians receive 1 Enoch in their Old Testament. The Roman Catholic canon and the 1611 Apocrypha both omit it.',
    answer: 'I accept the prophecy Jude records. Paul also quotes poets in Acts. Using a true statement from a source does not settle the authority of every line in that source. I would test claims about the Watchers in chapters 6–8 separately.',
    refs: ['Jude 1:14-15', 'Acts 17:28', 'Genesis 6:1-4'],
    discuss: 'What does Jude actually attribute to Enoch? What details about the angels would you be adding from elsewhere?',
    further: ['1 Enoch and Jubilees in the Ethiopian tradition', sources.ethiopia],
  },
  '2EN': {
    topic: 'Reading in context', aliases: 'Michael heavens garments anointing ascent',
    question: 'What happened when God took Enoch?', passage: [22, 8, 9],
    observation: 'In 2 Enoch, God tells Michael to remove Enoch’s earthly garments. Michael anoints him and dresses him in garments of glory.',
    reading: 'A reader might see the change of clothing as a picture of Enoch entering heaven. That gives a vivid setting to the short account in Genesis.',
    answer: 'Genesis says Enoch walked with God and God took him. Hebrews says he pleased God and was translated by faith without seeing death. I can affirm those details from the KJV. Neither passage describes Michael changing his clothes.',
    refs: ['Genesis 5:21-24', 'Hebrews 11:5-6'],
    discuss: 'Which details about Enoch can you show from Genesis? What does Hebrews add, and which details come only from this story?',
  },
  '3EN': {
    topic: 'Authority', aliases: 'Metatron Rabbi Ishmael heavenly halls',
    question: 'Does the Bible call Enoch Metatron?', passage: [4, 1, 3],
    observation: 'Rabbi Ishmael asks Metatron why he is called Youth. In his reply Metatron identifies himself as Enoch, the son of Jared.',
    reading: 'Someone familiar with Genesis may recognize the family name and read this vision as an account of Enoch’s life after God took him.',
    answer: 'Genesis identifies Enoch as Jared’s son, Hebrews describes his faith, and Jude records his prophecy. None of these passages calls him Metatron. I would keep that identification with the tradition that makes it.',
    refs: ['Genesis 5:18-24', 'Hebrews 11:5', 'Jude 1:14-15'],
    discuss: 'What does the name of Enoch’s father establish? What would we need to establish that Enoch received another name?',
  },
  SIR: {
    topic: 'Salvation', aliases: 'Sirach Ben Sira Jesus son of Sirach alms giving charity',
    question: 'What does “attonement” mean here?', passage: [3, 29, 31],
    observation: 'Ecclesiasticus compares water putting out fire with giving alms making atonement for sins. This is Sirach, a different book from Ecclesiastes.',
    reading: 'A reader may hear a call to turn from sin by showing mercy. Compare the Catholic reading of this verse and ask what the person means by atonement.',
    answer: 'The KJV calls us to show mercy to people in need. When the question is what redeems a sinner before God, Peter points to Christ’s precious blood and Titus to God’s mercy. Giving cannot take Christ’s place.',
    refs: ['1 Peter 1:18-19', 'Titus 3:5', '1 John 3:17-18'],
    discuss: 'How would you explain the difference between helping a neighbour and redeeming a soul?',
    further: ['Sirach 3 in a Catholic edition', usccb + 'sirach/3'],
  },
  JSH: {
    topic: 'History', aliases: 'Sefer haYashar Jasher Jashar Joshua sun stood still',
    question: 'Is this the book named in Joshua?', passage: [88, 63, 64],
    observation: 'This Jasher retells the day the sun stood still. It even specifies a duration in moments. Joshua mentions a work bearing the same name.',
    reading: 'The matching title and episode can make this seem like a recovered biblical source. This English edition translates a later Hebrew retelling, Sefer haYashar. The title alone cannot authenticate it as Joshua’s source.',
    answer: 'I believe the account in Joshua. Second Samuel refers to Jasher too, in connection with David’s lament. Neither passage authenticates this later text or requires us to adopt its extra details.',
    refs: ['Joshua 10:12-14', '2 Samuel 1:17-19'],
    discuss: 'What evidence would distinguish an ancient source from a retelling that used the same name?',
    further: ['Background on the later Jasher', 'https://www.apocrypha.com/jasher-aka-sefer-hayashar'],
  },
  JUB: {
    topic: 'Authority', aliases: 'Little Genesis calendar 364 days feasts',
    question: 'Must a believer keep a 364-day calendar?', passage: [6, 32, 35],
    observation: 'Jubilees insists on a 364-day reckoning and warns that a different count will shift the appointed days.',
    reading: 'A fixed calendar keeps festivals on the same weekdays each year. Ethiopian Orthodox Christians include Jubilees in their canon.',
    answer: 'Genesis gives the lights in the heavens a role in marking time. It does not specify this number of days. Paul warns against letting someone judge believers over a holy day, so I would not make this calendar a test of faith.',
    refs: ['Genesis 1:14', 'Colossians 2:16-17', 'Romans 14:5-6'],
    discuss: 'How does a useful way to arrange a year become an obligation? Where would you look for that command?',
    further: ['The 364-day calendar in context', 'https://www.thetorah.com/article/what-is-the-bibles-calendar'],
  },
  '1ES': {
    topic: 'Authority', aliases: 'Greek Ezra truth Zerubbabel',
    question: 'Does a true saying settle who spoke for God?', passage: [4, 38, 41],
    observation: 'At the end of a court contest the people acclaim the strength of truth. Compare the setting with the return from exile in Ezra.',
    reading: 'The speech can teach courage and integrity. A reader may also see a useful retelling of events surrounding the return.',
    answer: 'I can agree with the praise of truth. Jesus identifies God’s word as truth. The crowd’s applause cannot establish that God inspired the whole account or that every episode belongs in Ezra.',
    refs: ['John 17:17', 'Ezra 1:1-4', '1 Thessalonians 5:21'],
    discuss: 'Which claim can we affirm from the KJV, and which details depend on this story alone?',
  },
  '2ES': {
    topic: 'Authority', aliases: '4 Ezra secret books hidden lost seventy',
    question: 'Were seventy books kept secret?', passage: [14, 44, 47],
    observation: 'In a vision, some writings are to be published openly and seventy reserved for the wise.',
    reading: 'Some readers see a clue to lost books. Others read the vision as a way of contrasting public teaching with hidden wisdom.',
    answer: 'I would ask which books the passage identifies. It gives no list by which to authenticate a modern title. Moses tells Israel what to do with the things God has revealed, and Paul directs Timothy to the Scriptures he knew.',
    refs: ['Deuteronomy 29:29', '2 Timothy 3:15-17'],
    discuss: 'Does a count of hidden writings identify even one book on a shelf today?',
  },
  JDT: {
    topic: 'History', aliases: 'Nebuchadnezzar Babylon Nineveh Assyria',
    question: 'Where did Nebuchadnezzar reign?', passage: [1, 1, 7],
    observation: 'Verse 1 places Nabuchodonosor in Nineveh. Verse 7 calls him king of the Assyrians. The KJV calls Nebuchadnezzar king of Babylon.',
    reading: 'The Catholic introduction to Judith recognizes the mixed historical setting. A reader can understand the story as a lesson in courage using a deliberately composite enemy.',
    answer: 'For the history of the siege of Jerusalem I follow Kings and Daniel. If someone treats Judith as a teaching story, we can discuss its lesson without treating this setting as a correction to Kings.',
    refs: ['2 Kings 24:10-12', 'Daniel 1:1', 'Nahum 3:7'],
    discuss: 'Are we discussing a historical claim or the point of a story? How does that affect the objection?',
    further: ['Catholic introduction to Judith', usccb + 'judith/0'],
  },
  ESG: {
    topic: 'Reading in context', aliases: 'Esther additions Greek prayer Mardocheus',
    question: 'Did Esther leave us these words of prayer?', passage: [14, 1, 4],
    observation: 'This addition describes Esther’s distress and supplies the words of a prayer. The KJV records her request that the Jews fast with her.',
    reading: 'Catholic Bibles include the Greek additions to Esther. The prayer gives voice to the dependence on God that many readers hear in the fasting.',
    answer: 'I can see a connection between fasting and prayer. The KJV gives us Esther’s courageous decision, without giving this prayer’s wording. I would distinguish what she may have prayed from what Esther 4 records.',
    refs: ['Esther 4:14-16', 'Esther 5:1-2'],
    discuss: 'Which actions are in both accounts? Which words could you quote directly from the KJV?',
    further: ['Catholic introduction to Esther', usccb + 'esther/0'],
  },
  WIS: {
    topic: 'Reading in context', aliases: 'Wisdom of Solomon Christ crucifixion passion prophecy',
    question: 'Does this passage point to Christ?', passage: [2, 17, 20],
    observation: 'The wicked propose a shameful death to test whether God will deliver a just man they call his son. Listen for the taunt at the cross in Matthew.',
    reading: 'Christians have good reason to notice a parallel with Christ’s suffering. A Catholic reading can see a foreshadowing here.',
    answer: 'I would show the parallel and then turn to Psalm 22 and Matthew. The KJV already gives the taunt and its setting. A resemblance alone cannot decide which books establish doctrine.',
    refs: ['Psalm 22:7-8', 'Matthew 27:41-43'],
    discuss: 'Who is speaking in Wisdom 2? Are these words the narrator approves or words of the wicked?',
    further: ['Wisdom 2 and its Catholic notes', usccb + 'wisdom/2'],
  },
  BAR: {
    topic: 'Reading in context', aliases: 'Epistle of Jeremy Letter of Jeremiah idols',
    question: 'Does agreement on idols settle authorship?', passage: [6, 4, 6],
    observation: 'Baruch 6, the Epistle of Jeremy, warns exiles about idols carried through Babylon. Jeremiah and Isaiah also describe the helplessness of idols.',
    reading: 'The shared warning makes it natural to read these accounts together. Catholic Bibles include this letter as part of Baruch.',
    answer: 'I agree with the warning from the KJV. A later writer could repeat a prophet’s message. To attribute the letter to Jeremiah himself, I would need more than a similar theme.',
    refs: ['Jeremiah 10:3-5', 'Isaiah 46:6-7'],
    discuss: 'Can two writers teach the same truth without being the same person?',
    further: ['The letter in Baruch 6', usccb + 'baruch/6'],
  },
  S3Y: {
    topic: 'Reading in context', aliases: 'Prayer of Azariah Song of the Three Holy Children Daniel furnace Azarias',
    question: 'What did the three men say in the fire?', passage: [1, 1, 3],
    observation: 'The Greek addition includes a prayer of Azarias and a song of praise by the three men in the furnace.',
    reading: 'Catholic readers encounter this within Daniel 3. The song expresses the same confidence in God that the three men show before the king.',
    answer: 'I can praise God with the same conviction. In the KJV the men declare their trust before entering the fire. The narrative goes from their fall into the furnace to the king’s astonishment without reporting this song.',
    refs: ['Daniel 3:16-18', 'Daniel 3:23-25', 'Psalm 148:1-5'],
    discuss: 'Which words in the KJV show that their trust did not depend on being rescued?',
    further: ['The longer form of Daniel 3', usccb + 'daniel/3'],
  },
  SUS: {
    topic: 'Reading in context', aliases: 'Daniel 13 false witnesses elders',
    question: 'How should we test a serious accusation?', passage: [1, 52, 59],
    observation: 'Daniel questions two accusers separately. Their answers about the tree differ, exposing their testimony against Susanna.',
    reading: 'Often printed as Daniel 13, the story gives a vivid example of a just investigation.',
    answer: 'I can use the example to illustrate the law already given in Deuteronomy. The law requires careful inquiry even when there are two witnesses. That principle stands independently of the story’s place in Daniel.',
    refs: ['Deuteronomy 19:15-19', 'Proverbs 18:17'],
    discuss: 'What would the judges have missed if they had simply counted witnesses?',
    further: ['Susanna in Daniel 13', usccb + 'daniel/13'],
  },
  BEL: {
    topic: 'Reading in context', aliases: 'Daniel 14 idol footprints ashes',
    question: 'How did Daniel test the claim about Bel?', passage: [1, 18, 21],
    observation: 'Footprints reveal that people had access to the food supposedly consumed by Bel. The story challenges belief in a manufactured god.',
    reading: 'Catholic Bibles include this account in Daniel 14. It illustrates how a claim about a miracle can be investigated.',
    answer: 'Psalm 115 already says that idols have mouths but cannot speak. I can affirm that teaching and value the example of checking evidence while keeping the story distinct from the KJV account of Daniel.',
    refs: ['Psalm 115:4-8', 'Isaiah 44:15-17', '1 Thessalonians 5:21'],
    discuss: 'What did the footprints establish? What could they never establish about the book itself?',
    further: ['Bel and the Dragon in Daniel 14', usccb + 'daniel/14'],
  },
  MAN: {
    topic: 'Authority', aliases: 'Prayer of Manasseh repentance',
    question: 'Is this the prayer recorded in Chronicles?', passage: [1],
    observation: 'This prayer confesses sin and asks for mercy in the voice of Manasseh. Chronicles records that the king humbled himself, prayed and was heard.',
    reading: 'A reader may find it a moving model of repentance or associate it with the written record mentioned in Chronicles.',
    answer: 'The KJV confirms that Manasseh prayed and points to records of his prayer. It does not reproduce his words there. I would need evidence linking those records to this text before quoting it as his own.',
    refs: ['2 Chronicles 33:12-13', '2 Chronicles 33:18-19', 'Psalm 51:1-4'],
    discuss: 'What is the difference between evidence that a prayer existed and evidence of its exact wording?',
  },
  '1MA': {
    topic: 'History', aliases: 'Judas Maccabeus prophets altar dedication Hanukkah',
    question: 'Can history help us read the Bible?', passage: [4, 44, 46],
    observation: 'The people set aside stones from the polluted altar to wait for a prophet. Later in the chapter they celebrate the dedication.',
    reading: 'The account offers background for the feast mentioned in John. A Catholic reader can accept the book as Scripture while understanding why a particular decision was deferred.',
    answer: 'I can use this account to understand the feast. The wait for a prophet describes a situation in Israel. By itself it neither proves nor disproves the inspiration of the book. I look to the KJV for doctrine.',
    refs: ['John 10:22-23', '2 Peter 1:20-21'],
    discuss: 'What does John actually say about the feast, and what background comes from the history?',
  },
};

export const catholicBook = (b: StudyWriting) => editionById('dra').apocryphaBooks?.includes(b.id);
// Keep storage in reading order and expose only printed numbers in URLs and labels.
export function chapterLabel(book: StudyWriting, chapter: number) {
  return book.sections?.[chapter - book.first] ?? String(chapter);
}
export function writingChapter(book: StudyWriting, input: string): number | undefined {
  const label = input.toUpperCase();
  if (book.sections) {
    const i = book.sections.findIndex(s => s === label || s === label + 'A');
    return i < 0 ? undefined : book.first + i;
  }
  const n = Number(label);
  if (/^\d{1,3}$/.test(label) && n >= book.first && n < book.first + book.chapters) return n;
}

// Odeberg keeps speakers and continuations in separate paragraphs, and 22B has
// two readings numbered 1–4. Use the printed markers for both the reader and guide.
export function odebergNumbers(rows: string[], chapter: number) {
  let current = chapter === 7 ? 1 : 0; // the only section with a single unnumbered reading
  return rows.map(row => {
    const match = /^(\d+)\. /.exec(row);
    if (match) current = Number(match[1]);
    else if (row.startsWith('R. Ishmael said')) current = 0;
    return current;
  });
}
export function readingPath(book: StudyWriting, chapter = book.first, verse?: number, end?: number, group = false) {
  const query = new URLSearchParams();
  if (verse) query.set('v', String(verse));
  if (verse && end && end > verse) query.set('end', String(end));
  if (group) query.set('view', 'group');
  return `${room}/${book.slug}/${chapterLabel(book, chapter)}` + (query.size ? `?${query}` : '');
}
export function labelFor(book: StudyWriting) {
  const [ch, start, end] = guides[book.id].passage;
  return `${book.name} ${chapterLabel(book, ch)}` + (start ? `:${start}` + (end ? `–${end}` : '') : '');
}
export function studyRows(book: StudyWriting, text: string[][]) {
  const [chapter, start, end] = guides[book.id].passage;
  const lines = text[chapter - book.first];
  if (book.id === '3EN' && start) {
    const numbers = odebergNumbers(lines, chapter);
    return lines.filter((_, i) => numbers[i] >= start && numbers[i] <= (end ?? start));
  }
  const first = firstWritingsVerse(book, chapter);
  return start ? lines.slice(start - first, (end ?? start) - first + 1) : lines;
}
// Resolve only study references on this shelf. Never register these aliases with the Bible parser.
const alternateTitles: Record<string, string[]> = {
  ENO: ['enoch', 'book of enoch', 'ethiopic enoch', '1enoch', 'i enoch', 'first enoch', 'first book of enoch'],
  '2EN': ['2enoch', 'ii enoch', 'second enoch', 'second book of enoch', 'slavonic enoch', 'secrets of enoch', 'book of the secrets of enoch', 'the book of the secrets of enoch'],
  '3EN': ['3enoch', 'iii enoch', 'third enoch', 'third book of enoch', 'hebrew enoch', 'hebrew book of enoch', 'sefer hekhalot'],
  JSH: ['jasher', 'jashar'], JUB: ['book of jubilees'],
  SIR: ['sirach', 'ben sira'], TOB: ['tobias'], WIS: ['wisdom of solomon'], ESG: ['additions to esther'],
  MAN: ['prayer of manasseh'], S3Y: ['prayer of azariah'],
};
export function writingReference(q: string) {
  const m = q.trim().toLowerCase().replace(/\s+/g, ' ').match(/^(.+?)\s+(\d{1,3}[a-z]?)(?::(\d{1,3})(?:[-–](\d{1,3}))?)?$/);
  if (!m) return;
  const book = WRITINGS.find(b => [b.name.toLowerCase(), b.id.toLowerCase(), ...(alternateTitles[b.id] ?? [])].includes(m[1]));
  if (!book) return;
  const ch = writingChapter(book, m[2]);
  if (ch === undefined) return;
  const verse = m[3] ? Number(m[3]) : undefined;
  const end = m[4] ? Number(m[4]) : undefined;
  if (verse !== undefined && (verse < firstWritingsVerse(book, ch) || (end ?? verse) < verse)) return;
  return { book, ch, verse, end };
}
export function findWritings(query: string) {
  const ref = writingReference(query);
  if (ref) return [ref.book];
  const normalize = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const term = normalize(query);
  if (term === 'enoch') return WRITINGS.filter(b => b.name.endsWith(' Enoch'));
  const exact = WRITINGS.find(b => normalize(b.name) === term || alternateTitles[b.id]?.includes(term));
  if (exact) return [exact];
  const tokens = term.split(' ');
  return WRITINGS.filter(b => {
    const g = guides[b.id];
    const terms = normalize([labelFor(b), b.id, ...(alternateTitles[b.id] ?? []), g.aliases, g.question, g.topic, g.observation, ...g.refs,
      b.source === '1611' ? '1611 KJB Apocrypha' : 'other writings', catholicBook(b) ? 'Catholic deuterocanonical' : ''].join(' '));
    return tokens.every(t => terms.includes(t));
  });
}
