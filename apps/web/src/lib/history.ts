import { qumran, testimony, witnesses, type Shelf } from './witnesses';

// Ordering keys are signed civil years, not claims of precision. For a range
// the label and method below are authoritative. Never use year zero.
export type Method = 'Dated record' | 'Estimated' | 'Radiocarbon' | 'Printed date' | 'Historical event' | 'Conflicting dates';
export interface HistoryItem {
  year: number; date: string; title: string; method: Method; detail: string;
  kind?: string; shelves?: Shelf[]; alternate?: { label: string; href: string };
  source: string; href: string; ref?: string; topic?: 'Hebrew Bible' | 'New Testament' | 'Islam' | 'Bible printing' | 'Ancient records' | 'Clay records' | 'Egyptian writing' | 'Bible manuscripts' | 'Judean Desert' | 'Early Christianity';
}

export const annals = 'https://archive.org/details/AnnalsOfTheWorld';
const met = 'https://www.metmuseum.org';
const loc = 'https://www.loc.gov';
const collection = loc + '/exhibits/bibles/other-bibles.html';
const crusades = met + '/essays/the-crusades-1095-1291';
const byzantium = met + '/learn/educators/curriculum-resources/art-of-the-islamic-world/introduction/chronology';
const levant = met + '/toah/ht/04/wae.html';
const persia = met + '/perspectives/cyrus-and-the-judean-diaspora';
const prism = 'https://isac.uchicago.edu/publications/annals-sennacherib';
const metName = 'The Metropolitan Museum of Art';
const locName = 'Library of Congress';
const cambridge = 'https://www.cambridge.org/core/journals/new-testament-studies/article/';
export const crucifixion = cambridge + 'dating-the-death-of-jesus-memory-and-the-religious-imagination/0458FC0CA55BEF810BCC411AC2765860';
export const quran = 'https://quran.com/an-nisa/157/translations/en?translations=131';
export const tacitus = 'https://www.posenlibrary.com/entry/roman-execution-jesus';
export const isaiah = 'https://www.imj.org.il/sites/default/files/IMJ%20Great%20Isaiah%20Scroll%20Exhibition.pdf#page=2';
export const sinai = 'https://codexsinaiticus.org/en/codex/default.aspx';
const birmingham = 'https://www.birmingham.ac.uk';

export const scrolls = 'https://www.deadseascrolls.org.il/featured-scrolls/';
export const pilate = 'https://www.imj.org.il/en/node/6580989';
export const jehu = 'https://oracc.museum.upenn.edu/nimrud/livesofobjects/blackobelisk/';
export const papyrus = (number: number) => 'https://manuscripts.csntm.org/manuscript/View/GA_P' + number;
const printing = 'https://collections.museumofthebible.org/artifacts/';
const rosetta = 'https://www.britishmuseum.org/sites/default/files/2022-10/Hieroglyphs_unlocking_ancient_Egypt_large_print_guide_The_British_Museum.pdf';
const csntm = 'Center for the Study of New Testament Manuscripts';
const iaa = 'Israel Antiquities Authority';
export const documents: HistoryItem[] = [
  { year: -3100, date: '3100–2900 BC', title: 'An early account of grain', method: 'Estimated', topic: 'Ancient records',
    detail: 'A clay tablet records the distribution of barley and emmer in southern Mesopotamia. It shows an early use of writing for accounts. Its age alone tells us nothing about the date of Genesis.',
    source: metName, href: met + '/art/collection/search/327384' },
  { year: -2028, date: 'About 2028 BC', title: 'Rations for messengers at Ur', method: 'Dated record', topic: 'Ancient records',
    detail: 'The scribe gives year 1 of Ibbi-Sin, month 2, day 20. Those numbers are on the tablet. Converting the king’s reign to our calendar gives an approximate year. The tablet illustrates administration in the world of ancient Ur.',
    ref: 'Genesis 11:31', source: metName, href: met + '/art/collection/search/327069' },
  { year: -825, date: 'About 825 BC', title: 'Black Obelisk of Shalmaneser III', method: 'Estimated', topic: 'Hebrew Bible',
    detail: 'The second register names Jehu of the house of Omri. An Assyrian court artist depicts tribute paid in 841 BC. Kings describes Jehu taking the throne. It does not describe this tribute.',
    ref: '2 Kings 9:13', source: 'University of Pennsylvania · ORACC, scene 2', href: jehu },
  { year: -689, date: 'About 689 BC', title: 'Sennacherib’s six-sided prism', method: 'Estimated', topic: 'Hebrew Bible',
    detail: 'The king’s own account names Hezekiah and describes the Assyrian campaign against Judah in 701 BC. Compare the two accounts of the invasion. The prism records Assyrian claims of victory and cannot establish the cause of the army’s withdrawal.',
    ref: '2 Kings 18:13', source: 'University of Chicago · ISACM A2793', href: prism },
  { year: -600, date: 'Around the 6th century BC', title: 'Silver scrolls of Ketef Hinnom', method: 'Estimated', topic: 'Hebrew Bible',
    detail: 'Two small rolled amulets preserve language close to the blessing in Numbers. They are early witnesses to those words. Neither contains the complete book of Numbers.',
    ref: 'Numbers 6:24-26', source: 'TheTorah.com · Ketef Hinnom', href: 'https://www.thetorah.com/article/the-ketef-hinnom-amulets-wearing-the-priestly-blessing-for-protection' },
  { year: -539, date: 'After 539 BC', title: 'The Cyrus Cylinder', method: 'Estimated', topic: 'Hebrew Bible',
    detail: 'The Babylonian proclamation describes restoration of sanctuaries and communities. That provides context for the policy in Ezra. The cylinder does not name Jerusalem or reproduce Ezra’s decree.',
    ref: 'Ezra 1:1-4', source: metName, href: persia },
  { year: -125, date: 'About 125 BC', kind: 'Surviving copy', shelves: ['scrolls'], title: 'Dead Sea Scrolls · Great Isaiah Scroll', method: 'Estimated', topic: 'Hebrew Bible',
    detail: 'The scroll known as 1QIsaᵃ preserves all 66 chapters of Isaiah, including chapter 53, before the Christian era. This rules out a first composition of that passage after Jesus. The identity of the servant is a separate interpretive question.',
    ref: 'Isaiah 53:5', source: 'Israel Museum · exhibition guide, p. 2', href: isaiah },
  { year: -100, date: '100–1 BC', kind: 'Surviving copy', shelves: ['scrolls'], title: 'Dead Sea Scrolls · Genesis from Cave 4', method: 'Estimated', topic: 'Hebrew Bible',
    detail: 'The Hebrew fragment 4Q Genesis g preserves material about the first three days of Creation. It is evidence for the transmission of Genesis. Its date cannot tell us when Creation took place.',
    ref: 'Genesis 1:1-2', source: iaa, href: scrolls },
  { year: -30, date: '30–1 BC', kind: 'Surviving copy', shelves: ['scrolls'], title: 'Dead Sea Scrolls · Ten Commandments', method: 'Estimated', topic: 'Hebrew Bible',
    detail: 'The small scroll 4Q Deuteronomy n preserves an early form of the commandments. Read the opening in Deuteronomy and compare Exodus 20.',
    ref: 'Deuteronomy 5:6-7', source: iaa, href: scrolls },
  { year: 1, date: 'AD 1–68', kind: 'Surviving copy', shelves: ['scrolls'], title: 'Dead Sea Scrolls · Psalms from Cave 11', method: 'Estimated', topic: 'Hebrew Bible',
    detail: 'The order in 11Q Psalms a differs from a modern KJV. The scroll includes familiar psalms alongside other compositions. Compare the song about brethren dwelling together.',
    ref: 'Psalms 133:1', source: iaa, href: scrolls },
  { year: 1, date: 'Late 2nd–early 1st century BC or AD 1–50', kind: 'Surviving copy', shelves: ['scrolls'], title: 'Dead Sea Scrolls · Leviticus in an older script', method: 'Conflicting dates', topic: 'Hebrew Bible',
    detail: 'The Library of Congress places 11Q1 before Christ. The Israel Antiquities Authority estimates AD 1–50, the range used for sorting here. The old form of the Hebrew letters does not settle the date.',
    source: iaa, href: scrolls, alternate: { label: locName + ' · 11Q1', href: qumran } },
  { year: 26, date: 'AD 26–36', kind: 'Inscription', title: 'The Pilate inscription at Caesarea', method: 'Estimated', topic: 'New Testament',
    detail: 'The surviving Latin letters identify Pontius Pilate in Roman Judea. This confirms a figure in the Gospel accounts. The inscription says nothing about the verdict in Jesus’ trial.',
    ref: 'John 18:29', source: 'Israel Museum · Caesarea', href: pilate },
  { year: 94, date: 'AD 94–132', title: 'Babatha’s legal papers', method: 'Dated record', topic: 'Ancient records',
    detail: 'Many documents in this Judean Desert archive carry explicit dates. Contracts and property papers show ordinary life under Roman rule. This archive from Nahal Hever is separate from the biblical scrolls at Qumran.',
    source: 'Israel Antiquities Authority', href: 'https://www.deadseascrolls.org.il/learn-about-the-scrolls/scrolls-content?locale=en_US' },
  { year: 110, date: 'Early 2nd century AD', kind: 'Composition', shelves: ['jesus'], title: 'Tacitus · Annals 15.44', method: 'Estimated', topic: 'New Testament',
    detail: 'This dates the writing of a Roman history, not a surviving original. Tacitus reports the execution of Christus under Pontius Pilate. It is a later non-Christian account, with no claim of personal eyewitness testimony.',
    ref: 'John 19:16-18', source: 'Posen Library · source and discussion', href: tacitus },
  { year: 200, date: '2nd or possibly 3rd century AD', kind: 'Surviving copy', title: 'Rylands fragment of John · P52', method: 'Estimated', topic: 'New Testament',
    detail: 'A small papyrus preserves parts of the trial before Pilate in John 18. Its handwriting allows comparison with other manuscripts. The frequently quoted AD 125 is too precise, and this scrap does not preserve the crucifixion scene.',
    ref: 'John 18:31-33', source: 'Brent Nongbri · New Testament Studies', href: cambridge + 'abs/palaeography-precision-and-publicity-further-thoughts-on-pryliii457-p52/1D4E56BF0E9D4DDDA313D0C2754E2F28' },
  { year: 150, date: '2nd century AD · catalog estimate', kind: 'Surviving copy', title: 'A fragment of John’s trial narrative · P90', method: 'Estimated', topic: 'New Testament',
    detail: 'Two sides of a small piece of papyrus carry parts of the exchange before Pilate. The surrounding verses help reconstruct its setting. The fragment does not contain the whole chapter.',
    ref: 'John 19:1-7', source: csntm, href: papyrus(90) },
  { year: 200, date: 'Around AD 200', kind: 'Surviving copy', shelves: testimony, title: 'A collection of Paul’s letters · P46', method: 'Estimated', topic: 'New Testament',
    detail: 'The surviving Greek papyrus contains 1 Corinthians 15. Read Paul’s testimony that Christ rose and appeared to witnesses, then his conclusion in verse 20. The letter itself dates to the AD 50s.',
    ref: '1 Corinthians 15:3-8', source: csntm, href: papyrus(46) + '?OSIS=1Cor.15.20' },
  { year: 200, date: 'Late 2nd–early 3rd century AD · catalog estimate', kind: 'Surviving copy', shelves: testimony, title: 'P66 · Mary Magdalene meets Jesus', method: 'Estimated', topic: 'New Testament',
    detail: 'The papyrus preserves portions of John 20, including Jesus speaking to Mary. The catalog gives the traditional estimate. A study of the handwriting and format also allows a fourth-century date.',
    ref: 'John 20:16-18', source: csntm, href: 'https://manuscripts.csntm.org/manuscript/Group/GA_P66_Bodmer',
    alternate: { label: 'Brent Nongbri · the wider range', href: 'https://researchers.mq.edu.au/en/publications/the-limits-of-palaeographic-dating-of-literary-papyri-some-observ/' } },
  { year: 250, date: '3rd century AD · catalog estimate', kind: 'Surviving copy', title: 'Gospels and Acts in one volume · P45', method: 'Estimated', topic: 'New Testament',
    detail: 'Leaves of this papyrus preserve portions of the Gospels and Acts. Their association in one book gives a glimpse of how early Christians gathered texts.',
    source: csntm, href: papyrus(45) },
  { year: 250, date: '3rd or 4th century AD', kind: 'Surviving copy', shelves: testimony, title: 'P75 · The Lord is risen indeed', method: 'Estimated', topic: 'New Testament',
    detail: 'Luke 24:34 reports the appearance to Simon. The catalog places the Greek copy in the third century. A study of its handwriting and physical format proposes the fourth century.',
    ref: 'Luke 24:34', source: csntm, href: papyrus(75) + '?OSIS=Luke.24.34',
    alternate: { label: 'Macquarie University · reassessment', href: 'https://researchers.mq.edu.au/en/publications/reconsidering-the-place-of-papyrus-bodmer-xiv-xv-p75-in-the-textu/' } },
  { year: 350, date: 'Mid-4th century AD', kind: 'Surviving copy', shelves: testimony, title: 'Codex Sinaiticus', method: 'Estimated', topic: 'New Testament',
    detail: 'This Greek Bible preserves the earliest surviving complete New Testament. Its text already contains the crucifixion and resurrection accounts centuries before the earliest Islamic manuscripts. Readers can compare textual differences in the digital facsimile.',
    ref: '1 Corinthians 15:3-4', source: 'Codex Sinaiticus Project', href: sinai },
  { year: 568, date: 'AD 568–645', kind: 'Parchment', title: 'The Birmingham Qur’an leaves', method: 'Radiocarbon', topic: 'Islam',
    detail: 'The 95.4% probability range is for the animal skin. It cannot date the ink or the composition of the Qur’an. These pages contain parts of surahs 18, 19 and 20. They do not preserve 4:157, the verse commonly discussed in connection with the crucifixion.',
    source: 'University of Birmingham · dating and contents', href: birmingham + '/facilities/cadbury/birmingham-quran-mingana-collection/birmingham-quran/faqs' },
  { year: 691, date: 'AD 691–692', kind: 'Building completed', title: 'Dome of the Rock inscriptions', method: 'Estimated', topic: 'Islam',
    detail: 'The date refers to completion of the building in Jerusalem. Its Qur’anic mosaics document public Islamic teaching alongside the artistic influence of Byzantine churches. A monument dates a public statement of belief.',
    source: metName, href: met + '/exhibitions/listings/2012/byzantium-and-islam/blog/where-in-the-world/posts/dome-of-the-rock' },
  { year: 1000, date: 'AD 1000–1001', title: 'Ibn al-Bawwab’s Qur’an', method: 'Dated record', topic: 'Islam',
    detail: 'The copyist’s closing inscription dates the Baghdad manuscript to AH 391. The Islamic lunar year overlaps two civil years. This is a copy date, distinct from a date of composition.',
    source: 'Chester Beatty · manuscript K.16', href: 'https://chesterbeatty.ie/assets/uploads/2021/11/The-Unique-IBN-AL-BAWWAB-MANUSCRIPT.pdf' },
  { year: 1008, date: 'AD 1008–1009', title: 'Leningrad Codex', method: 'Dated record', topic: 'Hebrew Bible',
    detail: 'A scribal record dates this complete Hebrew Bible. Compare its tradition of spelling, vowels and accents with the much earlier Isaiah scroll. The copying date does not date the prophets.',
    ref: 'Isaiah 53:5', source: 'National Library of Israel · EVR I B 19a', href: 'https://www.nli.org.il/en/discover/manuscripts/hebrew-manuscripts/itempage?SearchTxt=Leningrad+codex&docId=PNX_MANUSCRIPTS990001516230205171&scope=PNX_MANUSCRIPTS&vid=MANUSCRIPTS' },
  { year: 1455, date: 'About AD 1455', title: 'Gutenberg Bible', method: 'Estimated', topic: 'Bible printing',
    detail: 'This Latin Bible from Mainz marks a turning point in European printing with movable metal type. The completion year is approximate.',
    source: locName, href: loc + '/exhibits/bibles/interactives/gutenberg/index.html' },
  { year: 1535, date: 'AD 1535', shelves: ['english'], title: 'The Coverdale Bible', method: 'Printed date', topic: 'Bible printing',
    detail: 'Miles Coverdale’s edition brought the complete Bible into print in English. This copy was printed in Antwerp, decades before the King James translation.',
    source: 'Museum of the Bible', href: printing + '10847-coverdale-bible' },
  { year: 1611, date: 'AD 1611', shelves: ['english'], title: 'First printing of the King James Bible', method: 'Printed date', topic: 'Bible printing',
    detail: 'Robert Barker printed the English translation in London. The title page dates the edition. Compare the 1611 edition with the KJV in the reader to see differences in spelling and presentation.',
    ref: 'John 3:16', source: locName, href: collection },
  { year: 1663, date: 'AD 1663', title: 'Eliot Bible', method: 'Printed date', topic: 'Bible printing',
    detail: 'Printed in Cambridge, Massachusetts, this complete Bible appeared in the Massachusett language. Work on the printing spanned several years.',
    source: locName, href: collection },
  { year: 1782, date: 'AD 1782', shelves: ['english'], title: 'Robert Aitken’s Bible', method: 'Printed date', topic: 'Bible printing',
    detail: 'A Philadelphia printing of the English Bible during the American Revolution. The Library of Congress holds a copy of the edition.',
    source: locName, href: collection },
  ...witnesses,
];

function event(year: number, date: string, title: string, detail: string, href: string, source = metName, ref?: string): HistoryItem {
  return { year, date, title, detail, source, href, ref, method: 'Historical event' };
}

export const historyEvents = [
  event(-3200, 'About 3200 BC', 'Uruk grows into a city', 'Monumental buildings and early writing develop in southern Mesopotamia.', met + '/essays/uruk-the-first-city'),
  event(-2650, '2650–2150 BC', 'Egypt’s Old Kingdom', 'The pyramids at Giza belong to this period. Egyptian dates follow a separate chronology from the biblical ages.', met + '/press-releases/landmark-exhibition-of-egyptian-art-opens-at-metropolitan-museum-on-september-16-1999-exhibitions'),
  event(-701, '701 BC', 'Assyria campaigns against Judah', 'Hezekiah appears in both the Assyrian royal account and Kings. The prism that recounts the campaign was made years later.', prism, 'University of Chicago', '2 Kings 18:13'),
  event(-587, '587/586 BC', 'Babylon destroys the first Temple', 'This historical dating differs from Ussher’s 588 BC. Both entries refer to the same destruction.', levant, metName, '2 Kings 25:9'),
  event(-539, '539 BC', 'Cyrus enters Babylon', 'The Persian takeover ends the Neo-Babylonian kingdom. Compare the setting of Daniel 5 and the later return in Ezra.', persia, metName, 'Daniel 5:30'),
  event(-37, 'Late 1st century BC', 'Herod rules Judea', 'Rome supports Herod, whose building projects reshape Jerusalem.', levant, metName, 'Matthew 2:1'),
  event(70, 'AD 70', 'Rome destroys the second Temple', 'Titus leads the Roman forces. The Arch of Titus in Rome later commemorates the victory.', met + '/essays/jewish-art-in-late-antiquity-and-early-byzantium', metName, 'Luke 21:6'),
  event(325, 'AD 325', 'Council of Nicaea', 'The council states its teaching about the Father and the Son. The creed of 381 has a longer account of the Holy Spirit.', 'https://christianhistoryinstitute.org/magazine/article/which-creed-is-which', 'Christian History Institute', 'John 1:1'),
  event(330, 'AD 330', 'Constantinople becomes an imperial capital', 'The eastern Roman capital becomes an important center of Greek Christianity.', byzantium),
  event(800, 'AD 800', 'Charlemagne crowned in Rome', 'At Aachen, schools and the copying of biblical and classical works flourish under his patronage.', met + '/toah/ht/06/euwc.html'),
  event(1099, 'AD 1099', 'Crusaders take Jerusalem', 'After a siege, the city falls in July. Accounts describe violence against its inhabitants.', crusades),
  event(1187, 'AD 1187', 'Saladin retakes Jerusalem', 'Muslim forces regain the city in October.', crusades),
  event(1453, 'AD 1453', 'Constantinople falls to the Ottomans', 'The Byzantine Empire comes to an end.', byzantium),
  event(1517, 'AD 1517', 'Luther’s Ninety-Five Theses', 'A dispute over indulgences becomes a turning point in the Reformation. Luther later translates the New Testament into German.', met + '/toah/ht/08/euwc.html'),
  event(1526, 'AD 1526', 'Tyndale’s New Testament in print', 'William Tyndale’s English New Testament first appears in print. The linked museum copy belongs to a later edition printed in 1552.', printing + '25997-tyndales-new-testament', 'Museum of the Bible'),
  event(1658, 'AD 1658', 'Ussher’s Annals in English', 'The Bible dates on this chart come from the year headings of this historical reconstruction.', annals, 'Internet Archive · Annals of the World'),
  event(1799, 'AD 1799', 'Discovery of the Rosetta Stone', 'The same decree appears in three scripts. Scholars exchange copies to compare the writing and recover a lost reading tradition.', rosetta, 'British Museum'),
  event(1804, 'AD 1804', 'British and Foreign Bible Society founded', 'A new society in London takes up the distribution of Scripture in many languages.', 'https://www.biblesociety.org.uk/content/about_us/reports_and_accounts/files/2022_23_Annual_Report.pdf#page=7', 'Bible Society · history'),
  event(1822, 'AD 1822', 'A breakthrough in reading hieroglyphs', 'Jean-François Champollion’s work enables scholars to read Egyptian inscriptions in their own language. Compare the discovery of the Rosetta Stone in 1799.', rosetta, 'British Museum'),
  event(1844, 'AD 1844', 'Sinaiticus at St Catherine’s monastery', 'Constantin von Tischendorf examines pages of the Greek codex on Mount Sinai. The manuscript itself is many centuries older.', 'https://codexsinaiticus.org/en/codex/history.aspx', 'Codex Sinaiticus Project'),
  event(1947, 'AD 1947', 'The first Dead Sea Scrolls come to light', 'Bedouin shepherds find ancient scrolls in a cave near Qumran. This discovery date is separate from when the scrolls were written.', loc + '/exhibits/scrolls/intr.html', locName),
  event(1993, 'AD 1993', 'Scrolls on public display in Washington', 'The Library of Congress exhibits material from the Judean Desert.', loc + '/loc/lcib/93/9312/open.html', locName),
  event(2015, 'AD 2015', 'Birmingham announces its dating results', 'Researchers report a radiocarbon range for the parchment of two Qur’an leaves.', birmingham + '/news-archive/2015/discovery-of-ancient-quran-fragment', 'University of Birmingham'),
  event(2025, 'AD 2025', 'Fresh dating tests on biblical manuscripts', 'Researchers compare radiocarbon results with handwriting. Their results revise some estimates for individual copies. They do not assign one new date to the entire collection.', 'https://journals.plos.org/plosone/article?id=10.1371/journal.pone.0323185', 'PLOS ONE · Popović and colleagues'),
  event(2026, 'AD 2026', 'A Voice from the Desert', 'The Israel Museum presents the Great Isaiah Scroll in full. Follow the same scroll back to its ancient copy date and the modern discovery at Qumran.', 'https://www.imj.org.il/en/exhibitions/voice-desert', 'Israel Museum · exhibition', 'Isaiah 53:5'),
];

// Years elapsed from Adam, computed from the fatherhood ages in Genesis 5.
// Enoch’s bar ends when he is taken. The flood marker uses Noah’s age (7:6).
export const patriarchs = [
  { name: 'Adam', start: 0, years: 930, ref: 'Genesis 5:3-5' },
  { name: 'Seth', start: 130, years: 912, ref: 'Genesis 5:6-8' },
  { name: 'Enos', start: 235, years: 905, ref: 'Genesis 5:9-11' },
  { name: 'Cainan', start: 325, years: 910, ref: 'Genesis 5:12-14' },
  { name: 'Mahalaleel', start: 395, years: 895, ref: 'Genesis 5:15-17' },
  { name: 'Jared', start: 460, years: 962, ref: 'Genesis 5:18-20' },
  { name: 'Enoch', start: 622, years: 365, ref: 'Genesis 5:21-24' },
  { name: 'Methuselah', start: 687, years: 969, ref: 'Genesis 5:25-27' },
  { name: 'Lamech', start: 874, years: 777, ref: 'Genesis 5:28-31' },
  { name: 'Noah', start: 1056, years: 950, ref: 'Genesis 9:28-29' },
];
