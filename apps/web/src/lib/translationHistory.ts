import { editionById, type EditionId } from '@sb/shared';

// The comparison page also has two published translations and two sets of study drafts.
const studyTexts = {
  jps: 'Jewish Publication Society Bible',
  brenton: 'Brenton’s Septuagint',
  peshitta: 'Syriac Peshitta',
  lucianic: 'Lucianic Greek',
};
export type HistoryId = EditionId | keyof typeof studyTexts;
export function historyTitle(id: HistoryId) {
  return id in studyTexts ? studyTexts[id as keyof typeof studyTexts] : editionById(id).name;
}

type Source = readonly [label: string, url: string];
interface History {
  dates: string;
  who: string;
  from: string;
  why: string;
  notice: string;
  sources: readonly Source[];
}

const kjvPreface: Source = ['The translators’ preface (1611)', 'https://www.thekingsbible.com/Library/Preface'];
const kjvHistory: Source = ['How the six companies worked', 'https://rsc.byu.edu/new-testament-history-culture-society/king-james-translation-new-testament'];
const receivedText: Source = ['History of the printed Greek text', 'https://zondervanacademic.com/blog/textus-receptus'];
const nasbHistory: Source = ['The Lockman Foundation · NASB history', 'https://www.lockman.org/new-american-standard-bible-nasb/'];
const bsbTeam: Source = ['Berean Bible Translation Committee', 'https://berean.bible/committee.htm'];

// The dates describe the history of each text. An edition date alone can be centuries
// later than the translation. Keep all the explanations available without a network.
export const translationHistory: Record<HistoryId, History> = {
  kjv: {
    dates: '1611 translation · 1769 Oxford edition',
    who: 'King James I commissioned the work in 1604. Six companies of scholars at Westminster, Oxford and Cambridge translated and reviewed it. Benjamin Blayney edited the 1769 Oxford text.',
    from: 'They checked the Bishops’ Bible and other English Bibles against the traditional Masoretic Hebrew text, the Aramaic passages and several printed Greek New Testaments later called the Textus Receptus.',
    why: 'English churches used several Bibles. The translators sought a common version suitable for reading aloud. Blayney later worked to make spelling, punctuation and printing more consistent.',
    notice: 'This is Study Buddy’s default KJV. Compare Genesis 1:1 with AV 1611 to see how the spelling changed while the translation remained familiar.',
    sources: [kjvPreface, kjvHistory, ['David Norton · The 1769 edition', 'https://www.cambridge.org/core/books/abs/textual-history-of-the-king-james-bible/setting-the-standard-1762-and-1769/9F8F8C10D8CFCBDC1F8B416B9A04A4CC']],
  },
  'kjv-cambridge': {
    dates: '1611 translation · Cambridge printing, about 1920',
    who: 'The same six companies of King James translators produced the underlying text. This copy follows a later printing by Cambridge University Press.',
    from: 'It carries forward the KJV’s Hebrew, Aramaic and Greek sources through generations of English editing and typesetting.',
    why: 'Printers prepared the KJV for successive generations of readers. Oxford and Cambridge developed slightly different conventions for spelling, punctuation and italics.',
    notice: 'Look at the place name in 1 Samuel 28:7. Cambridge prints “En-dor” and the 1769 Oxford text prints “Endor.” A difference like this comes from printing history.',
    sources: [['Study Buddy · Cambridge and Oxford comparison', 'https://github.com/Addison16/StudyBuddy-KJV/blob/main/docs/reports/editions-check.md'], ['David Norton · The current KJV text', 'https://www.cambridge.org/core/books/abs/textual-history-of-the-king-james-bible/current-text/F7A88A109E00AD9024532AA48794BCD8']],
  },
  av1611: {
    dates: '1604 commission · 1611 first edition',
    who: 'James I approved a new English Bible. Scholars worked in six groups in Westminster, Oxford and Cambridge, reviewed one another’s drafts and sent them for a final review.',
    from: 'The Bishops’ Bible supplied the English starting point. Translators consulted earlier English versions, Hebrew and Aramaic Scripture and printed Greek texts including editions by Theodore Beza.',
    why: 'The translators wanted an English Bible that could be read across the churches. Their preface explains why they compared earlier work and sometimes offered a second reading in the margin.',
    notice: 'AV stands for Authorized Version. In Genesis 1:1, “Heauen” reflects the way printers used the letters u and v in 1611. The Apocrypha from that printing is kept separately in Studies.',
    sources: [kjvPreface, kjvHistory, receivedText],
  },
  geneva: {
    dates: '1560 first complete Bible · 1599 edition',
    who: 'English Protestant exiles in Geneva included William Whittingham, Anthony Gilby and Thomas Sampson. Whittingham’s New Testament appeared in 1557.',
    from: 'They worked from Hebrew and Greek, consulted earlier English translations and drew on scholarship available to the Reformers in Geneva.',
    why: 'The exiles wanted families to read and understand Scripture for themselves. They provided verse numbers, introductions and extensive notes to guide study.',
    notice: 'The Geneva Bible predates the KJV and influenced its translators. Study Buddy shows the 1599 text in its older spelling. The historical margin commentary is separate from the biblical text and is omitted here.',
    sources: [['Harvard Divinity School Library · The Geneva Bible', 'https://library.hds.harvard.edu/exhibits/incomparable-treasure/geneva-bible'], ['Bridwell Library · First Geneva Bible', 'https://bridwell.omeka.net/exhibits/show/prothrobible/english/geneva']],
  },
  webster: {
    dates: '1833 · American revision of the KJV',
    who: 'Noah Webster, the American educator and dictionary maker, prepared this revision himself.',
    from: 'Webster edited the English King James Bible. He consulted the original languages and earlier translations when he thought a word no longer conveyed its intended meaning.',
    why: 'Some English words had changed meaning since 1611. Webster wanted readers to understand them correctly while keeping the familiar sound of the KJV.',
    notice: 'Compare a paragraph side by side with the KJV. Many sentences keep the same structure even where Webster changes a word or spelling.',
    sources: [['Noah Webster’s 1833 preface', 'https://hc.edu/museums/dunham-bible-museum/reprints-from-the-collection/prefaces-to-major-bible-editions/noah-webster-bible-1833/']],
  },
  ylt: {
    dates: 'First published in the 1860s · 1898 third edition',
    who: 'Robert Young, a Scottish Bible scholar who also compiled an analytical concordance, translated the work. The third edition appeared after his death.',
    from: 'Young worked from the Hebrew Scriptures and the Greek Received Text, also called the Textus Receptus, for the New Testament.',
    why: 'He wanted English readers to follow recurring words, verb forms and expressions in the source languages, even when that produced unusual English.',
    notice: 'Read the opening of Genesis and watch the verbs. Young often uses a present tense where other English Bibles tell the story in the past.',
    sources: [['Young’s prefaces and the editors’ note', 'https://www.bible-researcher.com/young.html']],
  },
  darby: {
    dates: '1867 English New Testament · 1890 complete Bible',
    who: 'John Nelson Darby translated the New Testament. After his death, colleagues completed the English Old Testament using his work in several languages.',
    from: 'Darby weighed different Greek readings for the New Testament. The Old Testament editors studied the Hebrew alongside his French and German translations.',
    why: 'Darby wanted readers without Hebrew or Greek to follow the wording closely and to see where a passage could be understood in more than one way.',
    notice: 'Look for a footnote marker. Darby’s notes often explain a word, a grammatical choice or a difference between copies of a passage.',
    sources: [['Darby Bible · Editors’ introductions and prefaces', 'https://www.ccel.org/bible/jnd/darby.htm']],
  },
  dra: {
    dates: '1582 New Testament · 1609–10 Old Testament · 1899 printing',
    who: 'Gregory Martin and fellow English Catholic scholars at Rheims and Douay produced the translation. Bishop Richard Challoner revised its language in the 1700s.',
    from: 'Their principal source was the Latin Vulgate, the Bible long used in the Western church. They also consulted Hebrew and Greek. Study Buddy uses an American printing of the Challoner revision.',
    why: 'The translators wanted English-speaking Catholics to have a Bible in their own language that followed the Latin text used in their churches.',
    notice: 'Some psalms have different numbers in the Latin tradition. Study Buddy lines the verses up with the KJV and shows the edition’s own number where it differs.',
    sources: [['Garrett Seminary · Rheims New Testament', 'https://guides.garrett.edu/rare-bibles/rhemes-nt-bible'], ['Bridwell Library · Douay Old Testament', 'https://bridwell.omeka.net/items/show/852'], ['Project Gutenberg · Challoner revision', 'https://www.gutenberg.org/ebooks/8300']],
  },
  asv: {
    dates: '1881–85 English Revised Version · 1901 American edition',
    who: 'The American Revision Committee worked with British revisers on the English Revised Version, then prepared its own edition for American readers.',
    from: 'They revised the KJV tradition using Hebrew and Aramaic for the Old Testament and a Greek New Testament text chosen by the revisers after comparing manuscript readings.',
    why: 'The Americans wanted to put their preferred translations and American usage into the text. The earlier British edition had listed many of those preferences in an appendix.',
    notice: 'Look at Psalm 23:1. The ASV uses “Jehovah” where the KJV prints “LORD.” Its preface explains the committee’s choice to print a personal name.',
    sources: [['American Revision Committee · 1901 preface', 'https://ebible.org/eng-asv/INT01.htm'], ['Title page and committee statement', 'https://ebible.org/ASV/FRT01.htm']],
  },
  web: {
    dates: 'Began in the 1990s · 2020 text in Study Buddy',
    who: 'Michael Paul Johnson, the senior editor and principal translator, worked with volunteers who reviewed the translation online.',
    from: 'The project began with the 1901 American Standard Version. The team checked the Hebrew and Aramaic and revised the New Testament to follow the Byzantine Majority Text, which gives weight to readings shared by most Greek copies.',
    why: 'The editors wanted modern English Scripture that people could copy, print, post online and share without having to ask for permission.',
    notice: 'Compare Psalm 23:1 in the ASV and WEB. The WEB edition here uses “LORD” for the same Hebrew name that the ASV renders “Jehovah.” Other editions of the WEB use “Yahweh.”',
    sources: [['Michael Johnson · History of the WEB', 'https://ebible.org/webhistory.htm'], ['World English Bible · Translation questions', 'https://ebible.org/eng-web/webfaq.htm']],
  },
  bsb: {
    dates: '2022 edition · Released into the public domain in 2023',
    who: 'The Bible Hub and Discovery Bible teams coordinated the work. The Berean Bible advisory committee reviewed the choices and made final decisions, drawing on public feedback.',
    from: 'The committee compared Hebrew, Aramaic and Greek sources. It linked the underlying words to an interlinear, a study tool that pairs source words with their English equivalents.',
    why: 'The project aimed to give readers a clear Bible for public reading and study, with a way to trace English choices back to the original languages.',
    notice: 'Check the footnote at the end of Acts 8:36. It contains the words that the KJV prints as verse 37. Both continue with the same verse number at 38.',
    sources: [bsbTeam, ['Berean Bible · Text and sources', 'https://www.bereanbible.com/index.html']],
  },
  nasb1995: {
    dates: '1971 complete NASB · 1995 update',
    who: 'The Lockman Foundation organized teams of biblical language scholars to produce the NASB and revise it for a later generation.',
    from: 'The NASB continued the American Standard Version tradition. For the 1995 update, the team used Kittel’s Biblia Hebraica, consulted the Dead Sea Scrolls and usually followed the 26th edition of Nestle’s Greek New Testament.',
    why: 'The editors wanted readers to follow the vocabulary and grammar of the original languages closely while making the English easier to read aloud.',
    notice: 'In Psalm 23:4, the 1995 NASB addresses God as “You.” Earlier NASB editions used traditional pronouns such as “Thou” in prayers.',
    sources: [['The Lockman Foundation · NASB 1995 and its texts', 'https://www.lockman.org/about-nasb-1995/'], nasbHistory],
  },
  nasb2020: {
    dates: '1995 text · Updated in 2020',
    who: 'The Lockman Foundation brought biblical scholars and editors back to the NASB for the 2020 update.',
    from: 'They reviewed the 1995 wording against updated editions of the Hebrew and Aramaic Scriptures and the Greek New Testament. These editions compare readings from many manuscripts.',
    why: 'The editors wanted to retain the NASB’s close attention to wording while accounting for new scholarship and changes in English since 1995.',
    notice: 'Compare the two NASB editions at James 1:2. The 2020 wording makes it clearer when a word for fellow believers addresses both men and women.',
    sources: [['The Lockman Foundation · 1995 and 2020 compared', 'https://www.lockman.org/new-american-standard-bible-nasb/about-nasb-2020/'], nasbHistory],
  },
  lsb: {
    dates: 'Based on NASB 1995 · Complete Bible in 2021',
    who: 'A committee of scholars from The Master’s University and Seminary prepared the Legacy Standard Bible in partnership with The Lockman Foundation.',
    from: 'They revised NASB 1995 using Biblia Hebraica Stuttgartensia for Hebrew and Aramaic and mainly the 27th edition of the Nestle-Aland Greek New Testament. They also consulted the 28th edition for the General Epistles.',
    why: 'The committee wanted repeated words in the original languages to be easier to recognize in English, so readers could follow connections across passages.',
    notice: 'In Psalm 23:1 the LSB prints “Yahweh” where the KJV uses “LORD.” Both represent the same four Hebrew letters, often written YHWH.',
    sources: [['LSB · Translators and translation choices', 'https://lsbible.org/faqs/'], ['LSB · Hebrew, Aramaic and Greek editions', 'https://lsbible.org/faq/what-hebrew-aramaic-and-greek-editions-of-the-bible-were-used-to-translate-the-lsb/']],
  },
  nkjv: {
    dates: 'Commissioned in 1975 · Complete Bible in 1982',
    who: 'Thomas Nelson brought together about 130 scholars, church leaders and lay readers to revise the King James Bible.',
    from: 'The translators worked from the traditional Masoretic Hebrew text and its Aramaic passages. For the New Testament they followed the Greek Received Text and noted many differences with other Greek editions.',
    why: 'The team wanted to keep the familiar rhythm and literary character of the KJV while replacing words and grammar that could confuse modern readers.',
    notice: 'In the New Testament notes, “M” points to the Majority Text. “NU” points to the Greek editions of Nestle-Aland and the United Bible Societies. These notes let you compare readings.',
    sources: [['Preface to the NKJV (1982)', 'https://bibleversion.org/bible/versions/modern-english/new-king-james-version/new-king-james-version-bible-preface-1982/'], ['NKJV · Translation background', 'https://www.biblegateway.com/versions/New-King-James-Version-NKJV-Bible/']],
  },
  nrsvue: {
    dates: '1989 NRSV · Updated edition in 2021',
    who: 'The National Council of Churches commissioned the update. The Society of Biblical Literature directed teams of specialists who reviewed individual books.',
    from: 'The editors revisited the Hebrew, Aramaic and Greek texts behind the NRSV. They drew on newer manuscript research, including work on the Dead Sea Scrolls and ancient translations.',
    why: 'They wanted a version for worship, personal reading and academic study that reflected new research and communicated clearly in current English.',
    notice: 'A note that begins “Other ancient authorities” points to a different reading preserved in some copies or ancient translations. Check the note alongside the main text.',
    sources: [['Friendship Press · The update and its editors', 'https://www.friendshippress.org/pages/about-the-nrsvue'], ['NRSV review and update', 'https://www.friendshippress.org/blogs/news/nrsv-review-and-update']],
  },
  net: {
    dates: 'Project began in 1995 · Major update in 2019',
    who: 'More than 25 biblical language scholars worked on the New English Translation. The team invited readers to comment on drafts published online.',
    from: 'They translated directly from Hebrew, Aramaic and Greek. The notes often identify the manuscripts behind a reading and explain why the translators chose it.',
    why: 'The Bible.org project needed an English Bible for online ministry. Its editors also wanted readers to see how a translator chooses among several possible meanings.',
    notice: 'In the full NET notes, “tn” explains a translation choice, “tc” discusses different readings in the surviving texts and “sn” gives study background. Open the online edition for the notes.',
    sources: [['Bible.org · NET Bible preface', 'https://bible.org/sites/bible.org/resources/netbible/pre.htm'], ['Guide to NET footnotes', 'https://bible.org/list-abbreviations-net-bible-footnotes'], ['Bible Gateway · The 2019 update', 'https://www.biblegateway.com/blog/2019/08/the-new-english-translation-net-bible-available-in-print-with-60000-translators-notes/']],
  },
  jps: {
    dates: '1917 · Jewish Publication Society edition',
    who: 'A board of Jewish scholars, with Max Margolis as editor in chief and Cyrus Adler as chairman, prepared this English translation of the Tanakh, the Jewish Bible.',
    from: 'They translated the traditional Hebrew text, including its Aramaic passages, and consulted Jewish commentaries, earlier English Bibles and ancient translations.',
    why: 'The editors wanted English-speaking Jewish communities to have a translation shaped by Jewish scholarship and interpretation.',
    notice: 'Compare 2 Chronicles 22:2 in JPS and the KJV. Both preserve the age of 42 found in the traditional Hebrew text. The Greek and Syriac panels show other readings.',
    sources: [['JPS · The 1917 edition', 'https://jps.org/books/holy-scriptures-tanakh-1917-edition/'], ['The 1917 preface', 'https://mechon-mamre.org/p/pt/jps1917.htm']],
  },
  brenton: {
    dates: '1844 English translation · 1851 bilingual edition',
    who: 'Sir Lancelot Charles Lee Brenton translated the Greek Old Testament into English. Samuel Bagster and Sons published the edition with Greek and English together.',
    from: 'Brenton worked from the Septuagint, an ancient Greek translation of the Hebrew Scriptures. His printed Greek text largely followed the manuscript known as Codex Vaticanus.',
    why: 'His English version gave readers who did not know Greek a way to study the Septuagint and compare it with translations made from Hebrew.',
    notice: 'Compare the age in 2 Chronicles 22:2 with the Lucianic Greek panel. Even two versions of the Greek Old Testament can preserve different numbers.',
    sources: [['International Organization for Septuagint and Cognate Studies · Brenton', 'https://ccat.sas.upenn.edu/ioscs/brenton/'], ['Brenton’s English Septuagint', 'https://ebible.org/eng-Brenton/']],
  },
  peshitta: {
    dates: 'Ancient Syriac Old Testament · Largely second century AD',
    who: 'The names of the ancient translators are uncertain. Modern editors at the Peshitta Institute compared surviving Syriac copies. Study Buddy’s English excerpts are AI-assisted drafts awaiting specialist review.',
    from: 'The Old Testament Peshitta was translated mainly from Hebrew into Syriac, a form of Aramaic. The English excerpts here follow the Electronic Peshitta Text.',
    why: 'The translation made Scripture available to Syriac readers. Today it helps readers compare how an ancient community understood the Hebrew.',
    notice: 'The Syriac text and the English study draft have different histories. Only selected chapters include an English draft. Verse numbering can also differ from the KJV.',
    sources: [['Brill · Peshitta Online', 'https://scholarlyeditions.brill.com/library/urn%3Acts%3AsyrLit%3ASyrBible/'], ['Electronic Peshitta Text', 'https://doi.org/10.5281/zenodo.1464757']],
  },
  lucianic: {
    dates: 'Antiochene Greek tradition · 1883 printed edition',
    who: 'Paul de Lagarde edited a Greek text from surviving manuscripts. The tradition is associated with Lucian of Antioch, but the history of individual readings is uncertain.',
    from: 'The Greek belongs to a branch of the Septuagint tradition. The English excerpts in Study Buddy are AI-assisted study drafts based on Lagarde’s Greek, awaiting specialist review.',
    why: 'Lagarde sought to reconstruct this form of the Greek Old Testament. The excerpts let readers compare it directly with Brenton’s English version and the Hebrew tradition.',
    notice: 'At 2 Chronicles 22:2, Lagarde’s text gives 22 and Brenton’s gives 20. The date 1883 belongs to Lagarde’s printed edition, long after the Greek readings circulated.',
    sources: [['Paul de Lagarde · 1883 scan', 'https://archive.org/details/librorumveterist00laga']],
  },
};
