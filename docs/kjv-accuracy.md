# How accurate is the Bible text and the reference notes?

This page explains, in plain words, how the King James text and the reference notes in Study Buddy were checked, what was found, and what was fixed. The full lists behind every number are in two generated reports:

- [reports/kjv-check.md](reports/kjv-check.md) covers the Bible text, italics, red letters and the 1611 margin notes.
- [reports/notes-check.md](reports/notes-check.md) covers every set of reference notes.
- [reports/editions-check.md](reports/editions-check.md) covers the two other Bibles you can choose on the reader: the KJV Cambridge edition and the AV 1611.
- [reports/dicts-check.md](reports/dicts-check.md) covers the four Bible dictionaries and topical indexes: Easton, Smith, Nave and Torrey.

Both reports are rebuilt by `pnpm data:verify`, which also runs in CI. That step **fails** if any difference turns up that is not already explained here, so a new error cannot slip in quietly.

## The short answer

- **Words.** All 31,102 verses were compared word for word with the Pure Cambridge Edition (PCE), Project Gutenberg's KJV, and CrossWire's KJV. Every place where they differed was then looked up in a scan of the **1769 Oxford edition** itself, and the app follows 1769.
  - After 102 fixes, 31,004 verses match the PCE exactly, or differ only in typography such as "Beth-el" or "Cæsar".
  - The other 102 places in 98 verses are places where the 1769 edition reads as the app does and the later Cambridge text differs: 95 spellings (almost all *enquire*, which 1769 always prints), 4 readings and 3 punctuation marks.
  - **None are unexplained**, and each one is listed with what 1769 reads.
- **Italics.** 27,025 italic (supplied) words. 6 verses differ from the PCE, and in each one CrossWire's copy marks the same words as the app does.
- **Red letters.** 41,542 words of Christ. 7 verses differ from CrossWire. Each is a judgement call where printed red-letter Bibles also disagree.
- **1611 margin notes.** All 6,959 notes sit on the same verse with the same words as CrossWire's copy. 6,951 of them are now pinned to the word they explain.
- **Reference notes.** Every note in all four sets points at a real KJV verse. Between 94% and 100% of each set's notes were confirmed to be about their own verse, and 95% to 99.7% agree with a second, independent copy. The rest are listed by verse in the report.

## How the Bible text was checked

The app's text comes from eBible.org's *King James Version with Strong's numbers* (the 1769 standard text). Three independent copies were used to check it, and the 1769 edition itself settles any difference between them:

| Copy | What it is | Link |
| --- | --- | --- |
| Pure Cambridge Edition | The Cambridge 1769 text as printed about 1900, in plain text with [italics]. The main reference. | [bibleprotector.com](http://www.bibleprotector.com/TEXT-PCE.zip) |
| Project Gutenberg #10 | A long-standing, widely copied plain-text KJV. | [gutenberg.org/ebooks/10](https://www.gutenberg.org/ebooks/10) |
| CrossWire KJV 3.1 | The SWORD Project's KJV, with italics, red letters and margin notes marked up. | [crosswire.org](https://www.crosswire.org/sword/modules/ModInfo.jsp?modName=KJV) |
| 1769 Oxford edition | Benjamin Blayney's 1769 Oxford folio: the edition the King James text in use today comes from. Scanned page by page, with page images. | [archive.org](https://archive.org/details/kjv-1769-oxford-edition-full-bible) |

Each verse was lined up word by word with the PCE. Typography that is not a real difference was set aside first: hyphens in names, *æ*, and the shape of apostrophes and quote marks. Every remaining difference was then put into one of four groups:

1. **A real error in the app's data.** These were fixed, and each fix is listed below.
2. **An Oxford vs Cambridge reading.** The two university presses print a handful of places differently.
3. **A spelling or punctuation variant** between printed editions.

   For groups 2 and 3, the 1769 Oxford edition decides. If 1769 reads as the Cambridge text does, the app was changed to match. If 1769 reads as the app does, the app was left alone.
4. **An error in the comparison copy**, where the app and the PCE agree and the other copy is off on its own. Project Gutenberg is off on its own at 602 places and CrossWire at 238. These are not the app's errors, so nothing was changed for them.

### What was fixed (102 corrections, plus 11 capitals)

Every fix is in [`packages/bible-data/kjv-corrections.json`](../packages/bible-data/kjv-corrections.json). Each entry names the verse, the exact words it changes, and which copies agree. The build stops if any fix no longer finds its place.

- **13 words wrongly split in two:** "can not" for *cannot* (Acts 4:16, 4:20, 5:39; 1 Tim 5:25; 2 Tim 2:13; Heb 9:5), "what soever" for *whatsoever* (Col 3:17, 3:23), "where unto" for *whereunto* (1 Tim 2:7, 6:12; 2 Tim 1:11), and "where in" for *wherein* (2 Tim 2:9; Heb 6:17).
- **38 italics:** 32 supplied words that were not marked as italic, and 6 that were marked by mistake. Each fix is one where the PCE and CrossWire agree.
- **2 red-letter errors:** in Mark 12:37 the narrator's words were in red, and in Luke 11:2 "When ye pray, say," was in black.
- **5 typos in the 1611 margin notes** (2 Chr 2:16, Isa 5:11, Isa 9:20, Jer 13:21, Ezek 33:30).
- **44 places changed to match the 1769 edition.** In each, the 1769 scan reads as the Cambridge text does, and the app had a later spelling or capital:
  - *counseller(s)* for *counsellor(s)* at 29 places, such as Isaiah 9:6 "Wonderful, Counseller".
  - *rasor* for *razor* at 6 places (Judg 13:5, 16:17; 1 Sam 1:11; Ps 52:2; Isa 7:20; Ezek 5:1).
  - *ancle(s)* at Ezek 47:3 and Acts 3:7, and *expences* at Ezra 6:4 and 6:8.
  - *spirit* with a small s at Acts 11:12, Acts 11:28 and 1 John 5:8.
  - A capital "And" after the colon at Gen 41:56, and a comma after "saith" at 1 Cor 15:27.
- **11 divine names in capitals:** the source marked them as the divine name but printed "Lord", so 1 Sam 16:7 read "the Lord seeth not" instead of "the LORD seeth not". The other nine verses were Num 23:15, Deut 16:10, Deut 33:12, 1 Sam 3:17, 1 Kgs 13:22, 2 Kgs 23:19, 2 Chr 3:1, 2 Chr 17:4 and 2 Chr 18:21. Psalm 68:4 "Jah" is now "JAH". The build now prints every marked divine name in capitals.

Two display faults were also fixed:

- **Margin-note marks.** The 1611 margin notes were in the data, but none of their † marks ever showed in the reader, because every mark was placed after the last word of its verse. Each mark now sits after the word the note explains. Psalm-title notes now show on the title.
- **A missing space.** A footnote-cleaning step dropped the space in "LORD save" in some places. That is fixed.

### Matching the 1769 edition

The Pure Cambridge Edition is the Cambridge text as printed about 1900. Cambridge made small changes after 1769, so neither the Cambridge text nor the copies most apps use matches 1769 everywhere. To follow 1769, each of the 146 places where the app and the Cambridge text differed was looked up in the 1769 scan:

- **1769 agrees with the Cambridge text at 44 places.** The app now follows 1769 there (listed above).
- **1769 agrees with the app at the other 102 places.** These stay as they are, and each is listed in [`kjv-1769.json`](../packages/bible-data/kjv-1769.json), with the scan page where it was read on the image.

| Group | Places | What 1769 reads |
| --- | --- | --- |
| Spelling | 95 | *enquire*, *enquired*, *enquiry* everywhere: the 1769 scan never prints *inquire*. Also *razor* at Num 6:5, and *counsellor(s)* at 2 Chr 22:3–4, Ps 119:24, Isa 19:11, Dan 4:36 and Luke 23:50. |
| Reading | 4 | Gen 25:4 *Abidah*; Exod 23:23 no *and* before "the Hivites"; Ezra 2:26 *Gaba*; 1 Cor 4:15 *instructers* |
| Punctuation | 3 | A full stop at Jer 32:5; no comma after Capernaum at Mark 2:1; *[but]* in brackets at 1 John 2:23 |

The checker now fails if the app differs from the Cambridge text at any place that is not listed with its 1769 reading. A future source change can't move the text away from 1769 without someone checking the scan.

Two small differences also sit in headings: the Psalm 80 title (*Shoshannimeduth*/*ShoshannimEduth*) and the comma in the Philemon subscription. Both are explained in [`kjv-variants.json`](../packages/bible-data/kjv-variants.json).

### Italics and red letters

- **Italics.** In the 6 verses where the PCE differs (Exod 23:23, 2 Sam 18:29, Ps 124:1–2, Ezek 45:7, Zech 9:16), CrossWire marks exactly the same words as the app. These are places where printed editions differ.
- **Red letters.** Red letters are an editor's choice, not part of the 1769 text, and the PCE has none. So the check was against CrossWire. The 7 verses that differ are borderline cases where red-letter Bibles also disagree:
  - Mark 14:72 and Luke 8:45: Jesus' words remembered or repeated by someone else.
  - Luke 5:14: "tell no man" given as reported speech.
  - Luke 6:5, Acts 1:4 and Rev 22:7: where the red starts or stops.
  - Rev 1:8: "I am Alpha and Omega".

### The 1611 margin notes

All 6,959 notes match CrossWire's copy on the same verse. 6,895 are pinned to the word they explain, and 56 sit on Psalm titles. 8 are left at the end of their verse because the source's catchword is not in the verse. These are faults in the source, so they were left as they are:

- Judg 6:32
- 2 Sam 23:8: the note's catchword is garbled into "1ch 11:11 he lift…".
- 1 Chr 4:14
- 2 Chr 6:29 and 6:32
- Job 8:20
- Jer 8:12
- Ezek 47:18

## The other Bibles: Cambridge and the AV 1611

The reader can also show the King James text as Cambridge printed it around 1920, and the first edition of 1611 in its original spelling. Each one went through the same kind of check as the default text before it was added, and `pnpm data:verify` repeats it every time. The full lists are in [reports/editions-check.md](reports/editions-check.md).

**KJV Cambridge edition.** From studylamp.com's KJV.zip (checksums in the report). Every verse in the app is exactly the file's text, with the bracketed supplied words shown in italics. Compared word for word with the default text: 30,455 verses are identical, 355 differ only in which words are italic, and 292 differ in wording. Every one of the 292 is a known Cambridge spelling or reading, such as *inquire* for *enquire* or *LORD'S* for *LORD's*, and each is listed. **None are unexplained.**

**AV 1611.** From Lou Burnard's TEI edition of the 1611 text (Zenodo record 1285692, checksum in the report), which was made from the kingjamesbibleonline.org transcription. What was checked:

- Every chapter has the same number of verses as the default text: 1,189 chapters, 31,102 verses.
- Every verse was compared word for word with the default text with spelling set aside (*vnto* and *unto* count as the same word). 29,810 verses match. Every other place is listed in the report, and they are mostly the changes later printings made, such as Ruth 3:15, where the 1611 reads "he went into the city" and later editions "she".
- 21 readings were spot-checked against what the 1611 is known to print, including 5 places where it differs from later editions, taken from F. H. A. Scrivener's *The Authorized Edition of the English Bible* (1884), Appendix A, and selected passages from the Apocrypha.
- Words that look like typing mistakes were checked against an independent reading of a scan of a 1611 printing on archive.org. 4 were mistakes in the transcription and are corrected (Numbers 10:24, Joshua 5:13, Ezekiel 44:5, Matthew 8:17). 6 were real misprints in the 1611 itself, such as "the the" in Habakkuk 2:3, and are kept as printed.
- The transcription has lost the titles of Psalms 77 and 78. They are left out, not filled in from another edition.
- The study-only pack contains 5,705 verses across all 14 parts of the 1611 Apocrypha. The main transcription repeats Esther 10:4–13. The [second transcription](../packages/bible-data/snapshots/README.md) supplies the full Rest of Esther, with 105 verses from 10:4 to 16:24. We check each chapter and verse against eBible’s KJV Apocrypha, retain the original spelling and record differences in [the report](reports/editions-check.md).
- All Bible editions stay at 66 books. Separate historical translations of 1, 2 and 3 Enoch, Jubilees and Jasher are checked for chapter coverage and snapshot integrity. They are outside the 1611 collection. The 1611 verse comparison does not apply to these translations.

## The reference notes

### Where each set comes from, and why it is public domain

| Notes | Written | Copy used | Why it is public domain | Checked against |
| --- | --- | --- | --- | --- |
| Translators' margin notes | 1611 | Part of the eBible KJV ([eBible.org](https://ebible.org/find/details.php?id=eng-kjv2006)) | Printed in 1611 | CrossWire KJV 3.1 |
| Scofield Reference Notes | 1917 edition | CrossWire SWORD module *Scofield* 2.1, made from Wikisource ([module page](https://www.crosswire.org/sword/modules/ModInfo.jsp?modName=Scofield)) | Published in the US in 1917, before 1929. The *New* Scofield (1967) and later editions are still under copyright and are **not** used. | MySword's Scofield ([file](https://mysword-bible.info/download/getfile.php?file=scofield.cmt.mybible.gz)) |
| Treasury of Scripture Knowledge | Bagster, about 1830s; R. A. Torrey edition about 1880 | MySword *tsk* edition, with every reference already linked ([file](https://mysword-bible.info/download/getfile.php?file=tsk.cmt.mybible.gz)) | 19th-century work | CrossWire *TSK* 1.4 ([module page](https://www.crosswire.org/sword/modules/ModInfo.jsp?modName=TSK)) |
| John Gill's Exposition | 1746–1766 | theWord edition by Costas Stergiou, v1.1.2, as shared by MySword ([file](https://mysword-bible.info/download/getfile.php?file=gill.cmt.mybible.gz)) | Gill died in 1771 | A sample of one chapter in every book from [biblehub.com](https://biblehub.com/commentaries/gill/) |
| Matthew Henry's Concise Commentary | 1706–1721, abridged | CrossWire *MHCC* 2.0, made from the CCEL text ([module page](https://www.crosswire.org/sword/modules/ModInfo.jsp?modName=MHCC)) | Henry died in 1714 | CCEL's own plain text ([ccel.org](https://ccel.org/ccel/henry/mhcc)) |

**Added in December 2026** (each checked the same way; see below):

| Notes | Written | Copy used | Why it may be shared | Checked against |
| --- | --- | --- | --- | --- |
| Matthew Henry's Complete Commentary | 1708–1714 (finished by others after his death) | CrossWire *MHC* 2.2, from CCEL ([module page](https://www.crosswire.org/sword/modules/ModInfo.jsp?modName=MHC)) | Henry died in 1714 | CCEL's six volumes, plain text ([ccel.org](https://ccel.org/ccel/henry/mhc1)) |
| Jamieson-Fausset-Brown | 1871 | theWord/MySword edition 1.2.3 (2026-06-16) ([file](https://mysword-bible.info/download/getfile.php?file=jfb.cmt.mybible.gz)) | Published 1871 | CrossWire *JFB* 3.0 |
| Albert Barnes' Notes | 1832–1872 | MySword edition 1.5 ([file](https://mysword-bible.info/download/getfile.php?file=barnes.cmt.mybible.gz)) | Barnes died in 1870 | None that the check can read (see below) |
| Adam Clarke's Commentary | 1810–1825 | theWord/MySword edition 1.7.1 ([file](https://mysword-bible.info/download/getfile.php?file=clarke.cmt.mybible.gz)) | Clarke died in 1832 | CrossWire *Clarke* 2.0 (from Wikisource) |
| John Wesley's Notes | 1755–1766 | CrossWire *Wesley* 2.0, from CCEL ([module page](https://www.crosswire.org/sword/modules/ModInfo.jsp?modName=Wesley)) | Wesley died in 1791 | CCEL's plain text ([ccel.org](https://ccel.org/ccel/wesley/notes)) |
| Spurgeon's Treasury of David | 1869–1885 | CrossWire *TDavid* 2.1 ([module page](https://www.crosswire.org/sword/modules/ModInfo.jsp?modName=TDavid)) | Spurgeon died in 1892 | None found that can be read verse by verse |
| Dr. Gene Kim's verse-by-verse commentary | 2020 onwards | A snapshot of the 185 posts in the "commentary" series on [realbiblebelievers.com](https://realbiblebelievers.com/), kept with the code (`packages/bible-data/snapshots/`) | **Not public domain.** Real Bible Believers' [copyright statement](https://realbiblebelievers.com/copyright-statements) puts its articles and videos under Creative Commons Attribution-ShareAlike unless otherwise stated. Each note credits Dr. Kim, the post, its writer and its video, and the notes stay under the same licence. | The KJV (every verse he quotes) and each post's own video title |
| [Dr. Peter S. Ruckman study notes](#peter-s-ruckman-study-notes) | 2021–2025 Bulletin issues and selected recordings | Study Buddy notes, KJV comparisons and links to [Bulletin](https://kjv1611.org/pages/monthly-bulletin) pages and YouTube timestamps | The linked material remains with its rights holders. See the [publisher’s notice](https://kjv1611.org/pages/an-unhappy-notice-1). | Pinned index, passage bounds, source links and note placement |
| Dr. Kent Hovind's creation seminars | 2003 | **Links only.** Seven seminars listed on the verses [Blue Letter Bible](https://www.blueletterbible.org/audio_video/hovind_kent/creation/Creation.cfm) gives for each, plus 4 passages Study Buddy chose (labelled in the app) | No words of his are copied. His current site gives no permission to reuse his material, and his 2003 seminar notebook allows only unedited copies of the whole book. | Blue Letter Bible's page still lists every seminar (`--online`) |
| Dr. Kent Hovind's *Creation Seminar Notebook* | 2003 | A scan of the printed book on the [Internet Archive](https://archive.org/details/26071880-kent-hovind-creation-vs-evolution-notebook), shipped **whole and unedited** as a PDF beside the seminar links (Addison's choice, 2026-12-04) | **Not public domain.** The book's own copyright page: "Copyright © 2003 by CSE Ministry. Permission is granted to duplicate as is (unedited) for free distribution only." Study Buddy is free and noncommercial; anyone who sells it must leave this file out. | Pinned checksum; the copyright page and permission were read in the scan's text |

**Added later in December 2026** (each checked the same way; see below):

| Work | Written | Copy used | Why it may be shared | Checked against |
| --- | --- | --- | --- | --- |
| J. C. Ryle's *Expository Thoughts on Matthew* | 1856 | CCEL's plain text ([ccel.org](https://ccel.org/ccel/ryle/matthew)) | Ryle died in 1900 | The Internet Archive's machine reading of the 1857 printing ([archive.org](https://archive.org/details/expositorythough01ryle)) |
| C. H. Spurgeon's sermons | 1855–1917 (63 volumes, *New Park Street* and *Metropolitan Tabernacle Pulpit*) | **Links only.** A snapshot of the number, title, text and page of each sermon in CCEL's 63 volumes ([ccel.org](https://ccel.org/ccel/spurgeon)), kept with the code | Spurgeon died in 1892. Only titles, texts and links are kept: the sermons themselves are about 120 MB, too large to ship, and are read on CCEL | The KJV words of each sermon's text; a sample of links opened (`--online`) |
| Clarence Larkin's *Dispensational Truth*, *The Book of Revelation* and *The Book of Daniel* | 1918–1929 | Scans of the printed books on the Internet Archive ([Dispensational Truth](https://archive.org/details/dispensationaltr0000lark), [Revelation](https://archive.org/details/bookofrevelation00lark), [Daniel](https://archive.org/details/bookofdaniel00lark)), shipped whole as PDFs | Published in the US in 1918/1920, 1919 and 1929. Works published in 1929 or earlier are public domain in the US (Daniel since 1 January 2025). Larkin died in 1924. | Pinned checksum; each book's copyright page was read in the scan |
| E. W. Bullinger's *Companion Bible* appendixes | 1909–1922 | A scan of the 198 appendixes on the Internet Archive ([archive.org](https://archive.org/details/appendixes_202504)), shipped whole as a PDF | Published before 1929; Bullinger died in 1913 | Pinned checksum |
| Easton's *Illustrated Bible Dictionary* | 1897 | CrossWire *Easton* ([module page](https://www.crosswire.org/sword/modules/ModInfo.jsp?modName=Easton)) | Easton died in 1894 | CCEL's plain text ([ccel.org](https://ccel.org/ccel/easton/ebd2)) |
| Smith's *Bible Dictionary* | 1884 (revised edition) | CrossWire *Smith* ([module page](https://www.crosswire.org/sword/modules/ModInfo.jsp?modName=Smith)) | Smith died in 1893 | CCEL's plain text ([ccel.org](https://ccel.org/ccel/smith_w/bibledict)) |
| Nave's *Topical Bible* | 1896 | CrossWire *Nave* ([module page](https://www.crosswire.org/sword/modules/ModInfo.jsp?modName=Nave)) | Published 1896; Nave died in 1917 | CCEL's plain text ([ccel.org](https://ccel.org/ccel/nave/bible)) |
| R. A. Torrey's *New Topical Textbook* | 1897 | CrossWire *Torrey* ([module page](https://www.crosswire.org/sword/modules/ModInfo.jsp?modName=Torrey)) | Published 1897; Torrey died in 1928 | CCEL's plain text ([ccel.org](https://ccel.org/ccel/torrey/ttt)) |

**Asked for, and left out:**

- **The Companion Bible's own notes** (Bullinger). The book is public domain, but there is no clean, free digital text of the notes to check against the KJV: only paid Bible-software modules and very large page scans (2.4 GB). The appendixes are included; the notes can be added if a good free text turns up.
- **Ryle on Mark, Luke and John.** Only page scans with machine-read text exist for these, with too many misreadings to check word for word. LibriVox has free recordings of them that could be linked later.
- **Bullinger's *Commentary on Revelation*.** It is public domain and on CCEL, but it is not laid out verse by verse, so it cannot be placed on verses reliably.
- **Recent teachers.** The published works of Samuel Gipp, David Cloud and Peter Ruckman remain under copyright. Study Buddy links readers to selected Ruckman sources and keeps the wording of its own study questions separate.

Gene Kim's posts are fixed in a snapshot, because the website changes and every source must have a pinned checksum. `pnpm tsx packages/bible-data/snapshot-genekim.ts` takes a new one; it is checked like any re-issued download before its checksum goes into `sources.json`.

The Treasury comes from MySword instead of CrossWire because CrossWire's copy has lost the accented letters in about 360 of its longer notes: 950 letters were replaced with "�". The MySword copy has them all.

Gill's MySword file has no license line of its own. The text itself is out of copyright: Gill died in 1771. The Ruckman Reference Bible and the Common Man's Reference Bible are still under copyright, so neither is included.

Every downloaded file is pinned by its SHA-256 checksum in [`sources.json`](../packages/bible-data/sources.json). **If a checksum no longer matches, the fetch now stops**, instead of printing a warning and carrying on. A changed file is kept aside as `.unverified` so it can be looked at.

The newer sources also pin the checksum of what is **inside** the download (`contentSha256`). CrossWire re-zipped its Matthew Henry file on 2026-12-03 without changing a single note, and the new zip's checksum stopped every build. For a source with a `contentSha256`, a re-packed zip or .gz whose files are byte-for-byte the same is accepted, and anything else still stops the fetch.

### What was checked for each set

1. **Every note points at a real verse.** All 71,875 notes across the four sets (3,214 Scofield, 31,151 Treasury, 32,205 Gill, 5,305 Henry) point at a verse, chapter or book that exists in the KJV.
2. **Nothing was lost or garbled in conversion.** The build compares every converted note letter for letter with its source, and stops if any differ.
3. **Each note is on the right verse.** Each note's lead words must be found in the KJV text of the verse it is attached to:
   - Gill opens each note with the verse's words in bold.
   - Scofield heads each note with the word it explains.
   - The Treasury lists the verse's words one by one.
   - Henry heads each note "Verses x–y".
4. **A second copy agrees.** Each set was compared with a different copy from a different publisher.

| Notes | On its own verse | Fits the next verse better | Unclear | Agrees with second copy |
| --- | --- | --- | --- | --- |
| Gill | 99.88% | 0 | 37 | 96.7% of a one-chapter-per-book sample from biblehub |
| Scofield | 93.9% | 5 | 181 | 95.2% (96 verses have a note only in CrossWire's copy) |
| Treasury | 98.1% | 45 | 993 | 99.7% of verses link exactly the same verses |
| Henry | 100% | 0 | 0 | 95.8% word for word with CCEL |
| Henry (complete) | 99.9% of the passages it prints start on its own first verse | 6 | 0 | 99.7% word for word with CCEL |
| Jamieson-Fausset-Brown | 96.9% | 88 | 414 | 87.1% (same chapter of CrossWire's JFB) |
| Barnes | 99.3% | 4 | 110 | no second copy |
| Clarke | 99.5% | 11 | 100 | 76.7% (same chapter of CrossWire's Clarke) |
| Wesley | 94.5% | 70 | 846 | 89.6% word for word with CCEL |
| Treasury of David | split only at Spurgeon's own "Verse N." headings | | | no second copy |

**Why Clarke and JFB agree less often with their second copies.** The copies are different digital editions of the same book, not the same file. In a sample of the differences, Clarke's are almost all CrossWire (from Wikisource) modernising the 1825 text: "honor" for *honour*, "theater" for *theatre*, "etc." for *&c.*, and the Hebrew and Syriac words left out. The app uses the MySword copies, which keep Clarke's own spelling and the Hebrew; MySword's change log also lists corrections made to its JFB as recently as June 2026. Every difference is listed in the report.

**Dr. Gene Kim.** All 185 posts were placed: 180 on the passage their title names (a passage that runs into the next chapter is shown on both chapters), and 5 with no passage in the title as book or chapter introductions. 180 of the posts' videos are on his ministry's YouTube channels, and the post and its video name the same verses in 174 of the 176 where both name one. Of the 970 verses he quotes in full, 946 (97.5%) are word for word the KJV. The other 24 are listed in the report; they are left as written, since they are his notes, and the Bible text in the app is not affected.

**J. C. Ryle on Matthew.** All 93 passages are placed on the verses they head. The words were compared with the Internet Archive's machine reading of the 1857 printing, in stretches of 16 letters: 87.9% of 11,465 stretches are found, and every passage has at least 60% of its stretches found. The misses are the machine's misreadings of the old print (its italics most of all: "who" read as "ivlio"), not differences in the text.

**Spurgeon's sermons.** CCEL lists 3,539 sermons. 3,413 are listed in the app on the verse they preach on, each with its title, when it was preached and a link to read it on CCEL. Where the words printed above a sermon are a quotation, they were compared with the KJV words of the verse it is listed on: all 3,226 match. (CCEL's later volumes print some texts in modern words, such as "you" for *ye*, so those forms count as the same word.) Left out: 63 sermons whose marked verse does not hold the text printed above them, 2 that share a page with another sermon (Nos. 165 and 220), 9 whose reference cannot be read, and 69 with no text marked at all.

**The Bible dictionaries.** Easton, Smith, Nave and Torrey are a separate part of the app (Search, then Bible dictionaries, and a Topics tab in the reader's study panel). For each:

- every one of 157,700 Bible references points at a verse that exists, and every "see" link points at an article of the same work;
- every stretch of 20 letters or more between references was looked for in CCEL's copy: 100% found for Easton, Smith and Nave, and 99.2% for Torrey, whose CCEL copy prints references differently;
- the build compares every converted article letter for letter with the module it came from, and stops if any differ.

For Easton and Nave the CrossWire modules were made from CCEL's text, so this checks the conversion more than the source. For Smith and Torrey CCEL's copy is a separate one.

**What "unclear" means.** Usually a note quotes a word in a different spelling or paraphrases it, so the check cannot match it either way. Examples are the Treasury's "Phares, Esrom" for the KJV's *Pharez, Hezron*, and Scofield's doctrinal headings.

**What "fits the next verse better" means.** These 50 notes are about a word in the verse just before or after. All of them are listed by verse in the report. They are the same in the other copies, so they are left where the source puts them.

### Differences between the copies

- **Scofield.** Most differences are book introductions that the MySword copy files under a verse. The other copy also lacks a note on 96 verses where CrossWire's copy has one.
- **Henry.** The differences checked by hand were all in how book names are shortened inside references: CCEL writes "(Dan. 1:1-7)" and "Isa 38", while CrossWire writes "(Dn 1:1-7)" and "Is 38". The wording around them was the same.
  - In 3 places CrossWire had also turned the tribe name "Dan." into "Dn" (Gen 49 and Josh 19 outlines, and 1 Chr 7:1). Those 3 are repaired in the build, and the build checks that the repair count stays at 3.

### Known faults left as they are

All of these are listed in the reports. Here is what the reader will see:

- **References to verses that do not exist**, such as "Mt 19.51", are shown as plain text rather than as a broken link: 27 in Scofield, 92 in the Treasury and 8 in Gill.
- **One unreadable character** in Gill on Ezekiel 45:1 is in every copy found.
- **One broken Strong's link remnant** in the Treasury ("<See definition …") is removed by the build, and the words around it are kept.
- **25 verse numbers in the complete Henry** were marked up by CrossWire as Bible references ("taken out of Man. 24 Therefore" linked to the Prayer of Manasseh, "whose name was John. 7" to John 7). The build shows them as plain text.
- **Spurgeon's Treasury of David** keeps each psalm as one long note in CrossWire's copy (Psalm 119's is 1.8 MB). The build splits it at Spurgeon's own "Verse N." headings, so each part shows on its verse and the overview shows as the psalm's introduction. Three headings name a verse the psalm does not have (Ps 13 "Verse 8", Ps 78 "Verses 39, 35", Ps 127 "Verse 6"); those parts stay with the introduction.
- **Two Henry notes** were attached by CrossWire to more verses than their own heading covers: 1 Sam 25:32–44 for "Verses 32–39", and Ps 95:1–11 for "Verses 1–7". These are narrowed to the heading.

- **Easton's continuation references.** In CrossWire's Easton, a reference written as a bare number after another ("Rev. 1:8, 11; 21:6") is marked as Genesis. The build puts 827 of these back in the book of the reference before them. Nave and Smith mark theirs correctly and are left as they are.
- **154 references in Smith** that its markup does not make readable are shown as plain text.
- **"See" links to an article the work does not have** are pointed at the nearest article that exists (for example "RIGHTEOUS, UNION OF" at *Righteous*), or shown as plain text.
- **One Nave line label** reads "0F MAN" with a zero; that is how the source prints it.

## Running the checks yourself

```sh
pnpm data:fetch      # downloads the sources; stops on any checksum mismatch
pnpm data            # builds the Bible, notes and content
pnpm data:verify     # downloads the comparison copies and rebuilds the reports; fails on anything unexplained
```

To refresh the Gill sample from biblehub.com, run `npx tsx packages/bible-data/verify-notes.ts --online`. This needs network access to biblehub.com.

## Peter S. Ruckman study notes

Tap a verse and open **Reference → Notes from → Where to watch or read → Dr. Peter S. Ruckman**. The **Browse** list lets you find a topic or a KJV passage even when the current verse has no entry. Try John 3:16 to compare Numbers 21:8–9, open the [July 2022 Bulletin, page 2](https://cdn.shopify.com/s/files/1/0702/9286/5187/files/07-July-2022.pdf?v=1759263360#page=2) or [listen at 16:43](https://www.youtube.com/watch?v=VlP5Edvxv74&t=1003s).

Study Buddy wrote 188 notes and questions using 54 articles credited to Ruckman and 84 public recordings. They cover 816 distinct verses in 45 books. A comparison can appear under several passages. The links point to the original teaching. Topic headings on videos, questions and some cross references are editorial choices. Like-minded believers can reach different conclusions. Search the Scriptures as the Bereans did in Acts 17:11.

The selection draws on the publisher’s free back issues and searches of available YouTube captions. Automatic captions can mishear words, uploaders can mislabel recordings and timestamps are approximate. Check the linked passage in context before attributing a view to the speaker. This is a selection, and videos can move or disappear. The app stores only the guides, index and citations. Readers with their own permitted notes can [import a private collection](private-commentary.md).

When adding a guide to `packages/bible-data/ruckman.json`, check the byline or speaker, page or time, and every passage. Keep the explanation in your own words and distinguish a proposed interpretation from the words of the KJV. Update the checksum in `sources.json`. The compiler rejects malformed citations and overlapping passages within a source. The notes check compares each built listing with the intended verse, link and text.

## Old Testament comparisons

The optional `ot-texts` download is a reference library. KJV text, highlighting, Strong’s links, quotation checks and the reader’s selected Bible stay independent. Start with **Compare → Old Testament texts** or open an Old Testament verse’s reference notes.

| Source | Coverage in Study Buddy | Check the source |
| --- | --- | --- |
| Masoretic Hebrew and JPS 1917 | 39 books in Hebrew and English. JPS is a separate translation in this tradition. | [Hebrew](https://ebible.org/hbo/) · [JPS](https://ebible.org/engjps/) |
| Brenton’s Septuagint | Greek and English counterparts of the 39 books. Daniel and Esther have longer Greek forms. | [Greek](https://ebible.org/grcbrent/) · [English](https://ebible.org/eng-Brenton/) |
| Old Testament Peshitta | 39 books in Syriac. Study Buddy English drafts for 2 Kings 8 and 2 Chronicles 21–22. | [ETCBC Syriac source](https://github.com/ETCBC/peshitta/tree/9850f5addade26f681334aa475570bef9b0b440a/plain/0.2) · [Provenance and terms](https://github.com/ETCBC/peshitta/blob/9850f5addade26f681334aa475570bef9b0b440a/docs/about.md) |
| Lucianic or Antiochene Greek | Study Buddy English drafts for the same 61 verses, Greek of both age verses, scans for the rest, links to Jonathan Robker’s translations for 1 Kings 1–2. | Paul de Lagarde, *Librorum Veteris Testamenti canonicorum pars prior Graece* (1883), [4 Kingdoms 8, pp. 371–372](https://archive.org/details/librorumveterist00laga/page/371/mode/2up) and [2 Chronicles 21–22, pp. 442–443](https://archive.org/details/librorumveterist00laga/page/442/mode/2up) |

Ceriani’s facsimile of Milan, Biblioteca Ambrosiana B. 21 inf. (7a1) has the age statements on printed [p. 259, fol. 126r](https://archive.org/details/CerianiTranslatioSyraPescittoVeterisTestamentiExCodiceAmbrosiano/page/n437/mode/1up) and [p. 520, fol. 250v](https://archive.org/details/CerianiTranslatioSyraPescittoVeterisTestamentiExCodiceAmbrosiano/page/n176/mode/1up). Read the left column by the small verse number in each case. In the right-to-left PDF scan these are pages 438 and 177 respectively.

Lagarde’s edition reconstructs a Greek tradition. It cannot stand for every Septuagint witness. The two sets of English study drafts are AI-assisted translations from their respective sources and await specialist review. They keep differences in numbers, kinship and geography, including Ahab’s daughter versus sister and Syria versus Edom. Personal names generally follow familiar English spellings. The verse word helps omit some accent and pointing marks.

The English KJV reference selects a suggested location. The comparison pack keeps native labels, including gaps and lettered additions. Its lookup uses adapted SIL English and Greek numbering ranges, plus handling for Greek Ezra–Nehemiah, Daniel, Esther, Proverbs and Jeremiah. Syriac starts at a Hebrew numbering hint, including the Psalm heading offsets. These hints may miss rearranged passages, headings, or differences between versions. Native chapter menus expose other readings without inventing text for a missing verse.

The build checks input hashes, source books and row counts. The verification command regenerates the pack and checks its bytes and manifest hash. Tests cover the different age readings, both kings, chapter boundaries, omissions and special numbering. These checks cannot establish a manuscript’s date, validate a translation or prove the earliest reading.
