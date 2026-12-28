import type { HistoryItem } from './history';

export const shelves = [
  { id: 'scrolls', title: 'Dead Sea Scrolls', hint: 'Qumran and the Judean Desert', intro: 'The dates refer to individual copies. The first cave discovery came much later, in 1947. Compare Isaiah 53 and the Jewish hope of resurrection in 4Q521 with the New Testament.' },
  { id: 'received', title: 'Textus Receptus', hint: 'The Greek text and the KJV', intro: 'Follow the family of printed Greek New Testaments from Erasmus to Scrivener. The King James translators used earlier editions. The familiar name came from a preface printed in 1633.' },
  { id: 'jesus', title: 'Jesus Christ', hint: 'Birth, names and inscriptions', intro: 'Start with the Chinese sky record proposed as a clue to the Star of Bethlehem. It never names Jesus. Compare Josephus on Pilate and James, Tacitus on Christus and the Greek inscription at Megiddo naming Jesus Christ.' },
  { id: 'risen', title: 'The resurrection', hint: 'Testimony and surviving copies', intro: 'Start with Paul’s testimony in 1 Corinthians 15, then trace the words through surviving manuscripts. A later copy preserves the testimony of its writer. It does not add a new eyewitness.' },
  { id: 'english', title: 'English Bibles', hint: 'From Wycliffe to the KJV', intro: 'Trace the English translations and printings. The Greek editions behind the New Testament have their own Textus Receptus collection.' },
] as const;
export type Shelf = typeof shelves[number]['id'];

const aliases: Record<Shelf, RegExp> = {
  scrolls: /^(?:dead se[ae] (?:scrolls?|scrols?)|dss|qumran)$/,
  received: /^(?:text(?:us|ua)? recept(?:us|ous|icous|icus)|received text|tr)$/,
  jesus: /^(?:jesus christ|christ jesus|christus|christs name)$/,
  risen: /^(?:(?:he |christ |jesus )?(?:is |has )?risen|resurrection|raised from the dead|rose from the dead)$/,
  english: /^(?:english bibles?|kjv|king james(?: bible| version)?)$/,
};
export function matchesRecord(entry: HistoryItem, query: string) {
  const normalize = (v: string) => v.toLowerCase().replace(/['’]/g, '').replace(/–/g, '-').replace(/\s+/g, ' ').trim();
  const input = normalize(query);
  if (!input) return true;
  const match = shelves.find(s => aliases[s.id].test(input));
  if (match) return !!entry.shelves?.includes(match.id);
  const words = input.replace(/dead see\b/, 'dead sea').replace(/\bdss\b/, 'dead sea scrolls').replace(/\bpilot\b/g, 'pilate')
    .replace(/\b(?:tr|received text|textua recepticous)\b/, 'textus receptus').replace(/\b(?:papyrus|p)\s*(\d+)\b/, 'p$1');
  const fields = normalize([entry.title, entry.ref, entry.date, entry.detail, entry.kind, entry.topic,
    entry.method, entry.source, entry.alternate?.label, entry.shelves?.map(id => shelves.find(s => s.id === id)?.title).join(' ')].join(' '));
  return fields.includes(words) || (words.includes(' ') && words.split(' ').every(word => fields.includes(word)));
}

const iaa = 'https://www.deadseascrolls.org.il/featured-scrolls';
export const qumran = 'https://www.loc.gov/exhibits/scrolls/scr3.html';
const parallels = 'https://www.loc.gov/exhibits/scrolls/scr4.html';
const loc = 'Library of Congress';
function scroll(year: number, date: string, title: string, detail: string, href = iaa, ref?: string): HistoryItem {
  return { year, date, title: 'Dead Sea Scrolls · ' + title, detail, source: href === iaa ? 'Israel Antiquities Authority' : loc,
    href, ref, topic: 'Judean Desert', method: 'Estimated', kind: 'Surviving copy', shelves: ['scrolls'] };
}

const desert: HistoryItem[] = [
  scroll(-200, '200 BC – AD 50', 'Phylactery H · Cave 4', 'Small leather containers held excerpts from Scripture. Compare the command to bind the words as a sign and the mention of phylacteries in Matthew 23:5.', iaa, 'Deuteronomy 6:8'),
  { ...scroll(-150, '150–50 BC · IAA', 'Enoch · 4Q201', 'An Aramaic copy from Cave 4. The Library of Congress estimates about 200–150 BC. These ranges touch at 150 BC. Compare Jude’s reference to Enoch. This work is outside the KJV canon.', iaa, 'Jude 1:14-15'),
    alternate: { label: loc + ' · earlier estimate', href: qumran } },
  scroll(-103, '103–76 BC', 'Prayer for King Jonathan · 4Q448', 'The name is associated with Alexander Jannaeus. The proposed range follows his reign. This is a political prayer from the period between the Testaments.', qumran),
  { ...scroll(-100, 'Around 100 BC', 'Messianic Apocalypse · 4Q521', 'The fragment speaks of good news for the poor and the dead returning to life. Compare the answer Jesus sent to John. The scroll illustrates Jewish expectations before Christianity and does not name Jesus.', iaa, 'Matthew 11:4-5'),
    source: 'Intertextual Bible · 4Q521', href: 'https://intertextual.bible/book/4q521/chapter/1' },
  scroll(-50, '50–1 BC', 'The Twelve Prophets · 8Hev', 'The Greek scroll from Nahal Hever preserves parts of the Minor Prophets. The divine name stands out in older Hebrew letters within the Greek writing.'),
  scroll(-50, '50–25 BC', 'Community Rule · 4Q Serekh e', 'A rule for group life at Qumran. Instructions about membership and discipline show how this community understood its obligations.'),
  scroll(-50, '50–1 BC', 'Apocryphon of Daniel · 4Q246', 'An Aramaic passage contains the titles Son of God and Son of the Most High. Compare Gabriel’s words in Luke. Scholars debate the figure in the scroll, which does not name Jesus.', iaa, 'Luke 1:31-33'),
  scroll(-50, 'Mid-1st century BC', 'Songs of the Sabbath Sacrifice · 4Q403', 'These Hebrew songs describe heavenly worship. The calendar organizes the songs by Sabbath. Compare how Isaiah describes worship around the throne.', qumran, 'Isaiah 6:2-3'),
  scroll(-25, 'Late 1st century BC', 'Commentary on Hosea · 4Q166', 'The commentary sets a prophetic passage alongside an explanation of it for the writer’s community. This helps distinguish a quotation from the interpretation that follows it.', qumran),
  scroll(-25, 'Late 1st century BC', 'Damascus Document · 4Q271', 'Cave 4 fragments connect a work known from much later copies in the Cairo Genizah with the Second Temple period.', parallels),
  scroll(20, 'Early 1st century AD', 'War Rule · 4Q285', 'A damaged line has been read as the death of a leader or as a leader killing an enemy. Compare Isaiah’s branch from Jesse. The fragment does not identify Jesus.', parallels, 'Isaiah 11:1-4'),
  scroll(20, 'AD 20–50', 'Book of War · Cave 11', 'This Hebrew text imagines a final conflict. Its description belongs to Jewish apocalyptic writing. Its copy date does not date a battle.'),
  { ...scroll(134, 'Autumn AD 134', 'Bar Kokhba legal papyrus · P.Yadin 44', 'A Hebrew legal record from the revolt carries a date in the rebels’ calendar. This legal papyrus comes from the wider Judean Desert collection.'),
    kind: 'Legal document', method: 'Dated record' },
];

export const receivedHistory = 'https://byustudies.byu.edu/online-book/essential-tools-for-understanding-the-new-testament/navigating-the-textus-receptus';
const editions = 'https://www.textusreceptusbibles.com/Editions';
const editionList = { label: 'Compare Greek editions', href: editions };
const bridge = 'https://bridwell.omeka.net/exhibits/show/';
const english = bridge + 'kjb1611/english-bibles-before-1611';
const library = 'Bridwell Library · SMU';

function print(year: number, title: string, detail: string, href: string, source: string, ref?: string): HistoryItem {
  return { year, date: 'AD ' + year, title, detail, href, source, ref, method: 'Printed date',
    topic: 'Bible printing', kind: 'Printed edition', shelves: ['english'] };
}
function greek(year: number, title: string, detail: string, ref?: string): HistoryItem {
  return { ...print(year, title, detail, receivedHistory, 'BYU Studies · printing history', ref),
    shelves: ['received'], alternate: editionList };
}
const printed: HistoryItem[] = [
  { ...greek(1516, 'Erasmus · first Greek New Testament', 'Johann Froben printed Erasmus’s Greek text with a Latin translation in Basel. This was the first printed Greek New Testament to reach the public. It begins the line later called the Textus Receptus.'),
    source: library, href: bridge + 'highlightsbible/erasmus' },
  greek(1519, 'Erasmus · second edition', 'The second edition revises the first printing. The first two editions omit the longer wording about the heavenly witnesses in 1 John.', '1 John 5:7-8'),
  greek(1522, 'Erasmus · third edition', 'The longer reading in 1 John 5:7 enters Erasmus’s printed Greek text here. Compare the KJV wording with the history of the earlier editions.', '1 John 5:7-8'),
  greek(1527, 'Erasmus · fourth edition', 'This revision comes after publication of the Complutensian Polyglot. Erasmus could compare another printed Greek text with his own.'),
  greek(1535, 'Erasmus · fifth edition', 'The last of Erasmus’s five editions appeared in the same year as Coverdale’s English Bible. Follow the Greek printing tradition next to Robert Estienne.'),
  greek(1546, 'Stephanus · first edition', 'The Paris printer Robert Estienne, known by the Latin name Stephanus, began a series of four Greek New Testaments.'),
  greek(1549, 'Stephanus · second edition', 'The second Paris edition precedes the larger royal edition. Both are stages in the printed Greek tradition used by later editors.'),
  greek(1550, 'Stephanus · Editio Regia', 'The royal edition prints alternative readings in its margins. Readers can see where manuscript witnesses differ.'),
  greek(1551, 'Stephanus · numbered verses', 'This Greek New Testament introduced the numbered verse divisions familiar to readers today. The numbers help readers locate a passage across editions.', 'John 3:16'),
  greek(1565, 'Theodore Beza · first folio', 'Beza’s large Geneva edition places Greek alongside Latin. His work connects the editions of Stephanus with the Greek texts consulted for the English KJV.'),
  greek(1582, 'Theodore Beza · second folio', 'A second major folio edition follows the 1565 printing. Counts of Beza’s editions differ when smaller printings are included.'),
  { ...greek(1588, 'Theodore Beza · third folio', 'The third major folio is cited across two years. Both are retained here to distinguish this edition from Beza’s 1598 printing.'), date: 'AD 1588–89' },
  greek(1598, 'Theodore Beza · fourth folio', 'This edition was among the Greek texts available to the King James translators. Their choices do not match any single Greek printing in every place.'),
  greek(1624, 'Elzevir · first Leiden edition', 'This compact Greek New Testament appeared thirteen years after the first KJV. The editors drew on Beza’s work.'),
  greek(1633, 'Elzevir · the name Textus Receptus', 'The preface describes the text as received by all. The name Received Text comes from this phrase. The earlier editions behind the KJV were already in circulation.'),
  { ...greek(1641, 'Elzevir · 1641 printing', 'The series continued after the preface that gave the family its name. The bibliography describes this printing and its connection to the 1633 edition.'), href: 'https://bibliasacra.nl/edition/1641.NT.gre.AE1.b/', source: 'Biblia Sacra · edition record' },
  { ...greek(1881, 'Scrivener · Greek text behind the KJV', 'F. H. A. Scrivener reconstructed the Greek readings reflected in the 1611 English New Testament. This later edition lets readers trace translation choices.'),
    href: 'https://ebible.org/grctr/INT01.htm', source: 'eBible · Scrivener introduction' },
  { ...print(1385, 'Wycliffite Bible', 'English translations associated with John Wycliffe circulated in manuscript. They were translated from the Latin Vulgate before English Bible printing.', english, library),
    date: 'Late 14th century AD', kind: 'Translation', method: 'Estimated' },
  print(1526, 'Tyndale’s English New Testament', 'The first complete printed English New Testament dates to 1526. The museum example linked here is a later printing from 1552.', 'https://collections.museumofthebible.org/artifacts/25997-tyndales-new-testament', 'Museum of the Bible'),
  print(1539, 'Great Bible', 'The first edition appeared in 1539 for use in English churches. The library displays a 1540 printing.', bridge + 'harrison/englishbibles/great', library),
  print(1560, 'Geneva Bible', 'English exiles produced this Bible in Geneva with marginal notes and numbered verses.', english, library),
  print(1568, 'Bishops’ Bible', 'The Bishops’ Bible became the starting English text for the King James revision.', bridge + 'prothrobible/english/bishop', library),
  print(1612, 'King James Bible · first quarto', 'A smaller format made the new translation easier to carry. Compare the large 1611 church Bible with this 1612 volume.', bridge + 'kjb1611/smaller-king-james-bibles', library),
];

export const paul = 'https://byustudies.byu.edu/online-book/pauls-first-epistle-to-the-corinthians/introduction-107';
export const resurrection = 'https://www.cambridge.org/core/books/abs/cambridge-companion-to-jesus/resurrection/E61713771E1098825FA969DC87B4E11D';
export const megiddo = 'https://hadashot.iaa.org.il/report_detail_eng.aspx?id=363';
export const testimonium = 'https://www.posenlibrary.com/entry/testimonium-flavianum-josephus';
export const schmidt = 'https://academic.oup.com/book/60034/chapter/513639218?login=false';
export const josephus = 'https://www.avande1.sites.luc.edu/jerusalem/sources/antiquities20.htm';
export const pliny = 'https://sourcebooks.web.fordham.edu/source/pliny1.asp';
const early = 'https://www.earlychristianwritings.com/';
const manuscripts = 'https://manuscripts.csntm.org/manuscript/';
export const testimony: Shelf[] = ['jesus', 'risen'];
function written(year: number, date: string, title: string, ref: string, detail: string, page: string, text?: string): HistoryItem {
  return { year, date, title, ref, detail, kind: 'Composition', method: 'Estimated', topic: text ? 'Early Christianity' : 'New Testament',
    source: 'Early Christian Writings · dating estimate', href: early + page + '.html', shelves: testimony,
    alternate: text ? { label: 'Read the letter', href: early + 'text/' + text + '.html' } : undefined };
}
function copy(year: number, date: string, title: string, ref: string, detail: string, id: string): HistoryItem {
  return { year, date, title, ref, detail, kind: 'Surviving copy', method: 'Estimated', topic: 'New Testament',
    source: 'Center for the Study of New Testament Manuscripts', href: manuscripts + id, shelves: testimony };
}
export const broomStar = {
  year: -5, date: 'Spring 5 BC', title: 'Star of Bethlehem? A Chinese “broom star”',
  kind: 'Recorded sighting', method: 'Dated record', topic: 'Ancient records', shelves: ['jesus'],
  ref: 'Matthew 2:9', answerId: 'star-of-bethlehem',
  detail: 'The Han Shu (Book of Han) reports a “broom star” in Qian Niu for more than 70 days. Mark Matney modeled how a comet could have appeared ahead of the wise men. The date marks the first sighting in China. The record neither mentions Jesus nor dates His birth.',
  source: 'Han Shu · chapter 26 (Chinese)',
  href: 'https://zh.wikisource.org/wiki/%E6%BC%A2%E6%9B%B8/%E5%8D%B7026#:~:text=%E5%BD%97%E6%98%9F%E5%87%BA%E7%89%BD%E7%89%9B%E4%B8%83%E5%8D%81%E9%A4%98%E6%97%A5',
  alternate: { label: 'Matney · proposed path, fig. 6', href: 'https://britastro.org/wp-content/uploads/2025/12/387-407_Matney_JBAA_2025-1.pdf#page=10' },
} satisfies HistoryItem;

const christ: HistoryItem[] = [
  broomStar,
  written(50, 'AD 50–60', '1 Thessalonians · Jesus raised from the dead', '1 Thessalonians 1:10', 'Paul describes converts waiting for Jesus, the Son God raised. In 4:14 he connects Jesus’ death and rising with the believer’s hope.', '1thessalonians'),
  { year: 55, date: 'Mid-AD 50s', title: '1 Corinthians · Witnesses to the risen Christ', kind: 'Composition', method: 'Estimated', topic: 'New Testament',
    ref: '1 Corinthians 15:3-8', detail: 'Paul passes on an earlier account of Christ’s death, burial, rising the third day and appearances. He names Cephas and James and includes his own encounter. The report of more than five hundred comes to us in one letter. Look for P46 below to see a surviving copy.',
    source: 'BYU Studies · date of the letter', href: paul, alternate: { label: 'Cambridge · the earlier tradition', href: resurrection }, shelves: testimony },
  written(57, 'AD 50–60', 'Romans · The Son of God', 'Romans 1:3-4', 'The opening of this letter names Jesus Christ and connects his identity with the resurrection. Compare Romans 10:9 on the response of faith.', 'romans'),
  written(65, 'AD 65–80', 'Mark · The empty tomb', 'Mark 16:5-7', 'The messenger identifies Jesus of Nazareth, tells the women he has risen and points to the place where he lay. These verses precede the debated longer ending of Mark.', 'mark'),
  written(80, 'AD 80–100', 'Matthew · The women meet Jesus', 'Matthew 28:5-10', 'The angel announces that Jesus is risen. Matthew goes on to describe the women meeting him, holding his feet and worshipping him.', 'matthew'),
  written(80, 'AD 80–130', 'Luke · Jesus appears to the disciples', 'Luke 24:34-43', 'Luke records the disciples’ report about Simon and describes Jesus showing his hands and feet and eating before them. Compare the surviving papyrus P75.', 'luke'),
  written(80, 'AD 80–130', 'Acts · Forty days of appearances', 'Acts 1:1-3', 'The opening describes Jesus showing himself alive over forty days. In Acts 2:32 Peter presents the apostles as witnesses. The source gives a debated range for the book’s composition.', 'acts'),
  written(80, 'AD 80–110', '1 Peter · A living hope', '1 Peter 1:3', 'The opening blessing grounds the Christian hope in the resurrection of Jesus Christ from the dead. A surviving papyrus of this letter is cataloged as P72.', '1peter'),
  written(80, 'AD 80–140', 'First Clement · Letter to Corinth', '1 Corinthians 15:20', 'Chapter 24 describes Jesus Christ as the firstfruits of the resurrection. This Christian letter from Rome shows how Paul’s teaching was received outside the New Testament.', '1clement', '1clement-roberts'),
  written(90, 'AD 90–120', 'John · Thomas sees the risen Lord', 'John 20:24-29', 'John describes Thomas’s doubts, Jesus inviting him to examine the wounds and Thomas’s confession. Read verses 30–31 for the author’s stated purpose.', 'john'),
  { year: 93, date: 'AD 93–94', title: 'Josephus · Jesus crucified under Pontius Pilate', kind: 'Composition', method: 'Estimated', topic: 'Ancient records', shelves: ['jesus'],
    ref: 'John 19:13-18', detail: 'The surviving text of Jewish Antiquities 18.63–64 (the Testimonium Flavianum) says Pilate condemned Jesus to the cross. Josephus finished his history decades after the crucifixion. Scholars debate which words he wrote and what later copyists may have added.',
    source: 'Posen Library · text and debate', href: testimonium, alternate: { label: 'T. C. Schmidt · Oxford, 2025', href: schmidt } },
  { year: 93, date: 'AD 93–94', title: 'Josephus · Jesus called Christ', kind: 'Composition', method: 'Estimated', topic: 'Ancient records', shelves: ['jesus'],
    ref: 'Galatians 1:19', detail: 'In Jewish Antiquities 20.200, the Jewish historian identifies James by his brother Jesus, called Christ. This passage about James is distinct from the disputed text about Jesus in book 18. It makes no resurrection claim.',
    source: 'Loyola University Chicago · Antiquities 20', href: josephus, alternate: { label: 'Oxford · discussion', href: 'https://academic.oup.com/book/60034/chapter/513641505' } },
  written(105, 'AD 105–115', 'Ignatius · Letter to Smyrna', 'Luke 24:39', 'Chapters 1–3 insist on a bodily resurrection against a view that Jesus only seemed to suffer. This letter shows the early Christian debate. Its dating remains disputed.', 'ignatius', 'ignatius-smyrnaeans-hoole'),
  written(110, 'AD 110–140', 'Polycarp · Letter to the Philippians', 'Acts 2:24', 'Chapter 1 names the Lord Jesus Christ and speaks of God raising him from the dead. It records what this Christian writer taught the church in Philippi.', 'polycarp', 'polycarp-roberts'),
  { year: 112, date: 'AD 111–113', title: 'Pliny the Younger · Hymns to Christ', kind: 'Composition', method: 'Estimated', topic: 'Ancient records', shelves: ['jesus'],
    ref: 'Philippians 2:9-11', detail: 'The Roman governor reports to Trajan in letter 10.96 that Christians sang to Christ as to a god. The letter documents Christian worship from an outside perspective. It does not describe Jesus leaving the tomb.',
    source: 'Fordham University · Pliny and Trajan', href: pliny },
  { year: 250, date: '3rd century AD · excavation estimate', title: 'Megiddo mosaic · God Jesus Christ', kind: 'Inscription', method: 'Estimated', topic: 'Early Christianity', shelves: ['jesus'],
    ref: 'John 20:28', detail: 'A Greek dedication in a prayer hall at Kefar Otnay records Akeptous offering a table to God Jesus Christ. The sacred names appear in abbreviated form. The dedication documents worship of Jesus. It does not describe the resurrection.',
    source: 'Israel Antiquities Authority · excavation report', href: megiddo, alternate: { label: 'Museum of the Bible · see the mosaic', href: 'https://www.museumofthebible.org/exhibits/megiddo/' } },
  copy(250, '3rd century AD', 'P5 · A fragment of John 20', 'John 20:19-25', 'Parts of the scene in which Jesus appears behind closed doors survive on a damaged Greek leaf. The link to the KJV gives the surrounding passage, including Thomas’s response.', 'Group/GA_P5'),
  copy(300, '3rd–4th century AD', 'P72 · Peter and Jude', '1 Peter 1:3', 'This papyrus preserves both letters of Peter and Jude. Compare the opening of 1 Peter with the earlier teaching in 1 Corinthians 15.', 'Group/GA_P72'),
  copy(350, '4th century AD', 'Codex Vaticanus · B / 03', 'Luke 24:34', 'The Greek Bible held at the Vatican includes Luke’s report that the Lord is risen. Compare the account with P75, an earlier or roughly contemporary copy depending on the dating adopted.', 'Group/GA_03'),
  copy(450, '5th century AD', 'Codex Alexandrinus · A / 02', '1 Corinthians 15:20', 'A Greek Bible that includes the resurrection chapter of 1 Corinthians. Its manuscript date is centuries later than the composition of Paul’s letter.', 'View/GA_02'),
  copy(450, '5th century AD', 'Codex Bezae · D / 05', 'Acts 2:32', 'Greek and Latin stand on facing pages in this copy of the Gospels and Acts. Compare Peter’s proclamation about Jesus in Acts with the opening of the book.', 'View/GA_05'),
];

export const witnesses: HistoryItem[] = [...desert, ...printed, ...christ];
