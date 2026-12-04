# How accurate is the Bible text and the reference notes?

This page explains, in plain words, how the King James text and the reference notes in Study Buddy were checked, what was found, and what was fixed. The full lists behind every number are in two generated reports:

- [reports/kjv-check.md](reports/kjv-check.md) covers the Bible text, italics, red letters and the 1611 margin notes.
- [reports/notes-check.md](reports/notes-check.md) covers every set of reference notes.
- [reports/editions-check.md](reports/editions-check.md) covers the two other Bibles you can choose on the reader: the KJV Cambridge edition and the AV 1611.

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
- 21 readings were spot-checked against what the 1611 is known to print, including 5 places where it differs from later editions, taken from F. H. A. Scrivener's *The Authorized Edition of the English Bible* (1884), Appendix A, and every passage the Apocrypha warnings quote.
- Words that look like typing mistakes were checked against an independent reading of a scan of a 1611 printing on archive.org. 4 were mistakes in the transcription and are corrected (Numbers 10:24, Joshua 5:13, Ezekiel 44:5, Matthew 8:17). 6 were real misprints in the 1611 itself, such as "the the" in Habakkuk 2:3, and are kept as printed.
- The transcription has lost the titles of Psalms 77 and 78. They are left out, not filled in from another edition.
- The Apocrypha was compared with eBible's KJV Apocrypha. The transcription has lost most of the Rest of Esther, so that book is listed but cannot be opened.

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
| Dr. Kent Hovind's creation seminars | 2003 | **Links only.** Seven seminars listed on the verses [Blue Letter Bible](https://www.blueletterbible.org/audio_video/hovind_kent/creation/Creation.cfm) gives for each, plus 4 passages Study Buddy chose (labelled in the app) | No words of his are copied. His current site gives no permission to reuse his material, and his 2003 seminar notebook allows only unedited copies of the whole book. | Blue Letter Bible's page still lists every seminar (`--online`) |
| Dr. Kent Hovind's *Creation Seminar Notebook* | 2003 | A scan of the printed book on the [Internet Archive](https://archive.org/details/26071880-kent-hovind-creation-vs-evolution-notebook), shipped **whole and unedited** as a PDF beside the seminar links (Addison's choice, 2026-12-04) | **Not public domain.** The book's own copyright page: "Copyright © 2003 by CSE Ministry. Permission is granted to duplicate as is (unedited) for free distribution only." Study Buddy is free and noncommercial; anyone who sells it must leave this file out. | Pinned checksum; the copyright page and permission were read in the scan's text |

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

## Running the checks yourself

```sh
pnpm data:fetch      # downloads the sources; stops on any checksum mismatch
pnpm data            # builds the Bible, notes and content
pnpm data:verify     # downloads the comparison copies and rebuilds both reports; fails on anything unexplained
```

To refresh the Gill sample from biblehub.com, run `npx tsx packages/bible-data/verify-notes.ts --online`. This needs network access to biblehub.com.
