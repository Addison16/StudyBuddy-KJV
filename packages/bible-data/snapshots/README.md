# Snapshots

Sources that are web pages, or files their publishers change in place, are kept here as fixed snapshots.
Their checksums are pinned in `../sources.json` like every other source, and a build never has to download them.

## Bible texts from eBible.org

The original nine `*_usfm.zip` files hold only the `.usfm` text files from eBible.org's downloads of the same names, byte
for byte, taken on 2026-12-23. All nine texts are in the public domain. eBible corrects its files in place, which used
to stop new builds. The Douay-Rheims snapshot includes the corrected spelling “left” in Luke 17:34.
The KJV is the default text of the app, so a change to it needs the full check below.

To refresh one, download the zip named in `sources.json`, compare its `.usfm` files with the snapshot, and read every
difference. Then zip the `.usfm` files, write the new checksum into `sources.json`, and run `pnpm data` and
`pnpm data:verify`.

## ussher-annals.txt.gz

The archive.org text of James Ussher's *The Annals of the World* (1658, public domain), gzipped. The timeline build
checks its dates against it. The checksum in `sources.json` is of the unpacked text.

## Study-only writings

`esther-1611.json.gz`, `other-writings.json.gz` and `enoch-2-3.json.gz` contain the public-domain text of historical editions. Study Buddy ships the chapter text in a separate optional download. The KJV responses and discussion questions are Study Buddy’s own notes. No modern Bible translations or study Bible commentary are bundled in this pack.

- The 1611 King James Apocrypha uses [Lou Burnard’s TEI transcription](https://doi.org/10.5281/zenodo.1285692) for 13 texts. Its ES2 files repeat part of chapter 10. For the whole Rest of Esther use [English Wikisource, revision 12366815](https://en.wikisource.org/w/index.php?oldid=12366815), transcribed by Wikisource contributors. The extractor restores the seven initial letters from the image descriptions, removes page numbers and marginal notes, changes long s to s and expands the marks for “and”, “whom” and “commandement”. The original verse range is 10:4–16:24. The [editions report](../../../docs/reports/editions-check.md) compares all 14 works with eBible’s later KJV text.
- [1 Enoch](https://sacred-texts.com/book/the-book-of-enoch), R. H. Charles, *The Book of Enoch*, 1917, via the Internet Sacred Text Archive. The 108 chapters keep Charles’s inline numbering and critical marks. Brackets are part of his edition. E and Gg label parallel readings in chapters 22, 27 and 32. We display chapter 91 in verse order, combining the two sections separated by chapter 93 in the source.
- [2 Enoch](https://en.wikisource.org/w/index.php?oldid=15868530), *The Book of the Secrets of Enoch*, in *The Forgotten Books of Eden*, via English Wikisource contributors, revision 15868530. The reader uses this edition’s 68 chapters and 321 numbered paragraphs. Other versions of Slavonic Enoch differ in length.
- [3 Enoch](https://archive.org/details/3enochorhebrewbo00unse), Hugo Odeberg, *3 Enoch or The Hebrew Book of Enoch*, Cambridge University Press, 1928. English translation via [Raziel’s Library](https://archangelraziel.com/library/enoch/3-enoch/1/). The 54 sections include 15B, 22A–C and 48A–D. Chapter 18 is joined across two pages. We retain the manuscript labels, both readings of 22B and the list of names in 48D. The text excludes editorial headings, the introduction and commentary.
- [Jubilees](https://ccel.org/ccel/c/charles/otpseudepig/files/jubilee/index.htm), R. H. Charles, *The Apocrypha and Pseudepigrapha of the Old Testament*, Oxford, Clarendon Press, 1913. All 50 numbered chapters, scanned and edited by Joshua Williams and hosted by the Christian Classics Ethereal Library (CCEL).
- [The Book of Jasher](https://www.ccel.org/ccel/anonymous/jasher/home.html), 1840 English translation, J. H. Parry & Co. reprint, 1887, via CCEL. All 91 chapters of the later Hebrew retelling. Its title alone cannot identify it with the source cited in Joshua 10:13 and 2 Samuel 1:18.

### Refreshing the snapshots

The build uses only the checked-in snapshots. To review a new transcription, save the source pages locally in an empty directory. Name Esther `estW.html`, the CCEL chapter pages `jubc1.html` through `jubc50.html` and `jasc1.html` through `jasc91.html`. The CCEL chapter URLs are siblings of each index, named `1.htm`, `2.htm` and so on. For 1 Enoch, save the numbered chapter links in the contents’ order as `enst1.html` through `enst109.html`. Count the second part of chapter 91 separately and skip the preliminaries and errata.

With Python 3, Beautiful Soup 4 and lxml, run `python3 packages/bible-data/extract-writings.py /path/to/pages`. It removes navigation, page breaks and editorial headings and normalizes whitespace. Compare the resulting text with the previous snapshots before updating the compressed SHA-256 values in `sources.json`. Run `pnpm data`, `pnpm data:verify` and `pnpm test`. The tests check book identity, chapter coverage, KJV references, study passage ranges and selected readings. A checksum verifies the snapshot’s integrity.

For 2 and 3 Enoch, save the English Wikisource page as `wiki2.html` and the six pages at `https://archangelraziel.com/library/enoch/3-enoch/{1…6}/` as `ode1.html` through `ode6.html`. Run `python3 packages/bible-data/extract-enoch.py /path/to/pages` with lxml installed. The extractor checks the order and numbering, drops the headings, normalizes whitespace and adds a period to the inline verse numbers in 3 Enoch. Review the new readings and checksum as above.

## cross-references.zip

The [OpenBible.info cross references](https://a.openbible.info/data/cross-references.zip)
are shared under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
The original archive dated 2026-12-14 is preserved here because its voting data changes.
The build ranks positive votes, removes five links outside KJV numbering and keeps up to
12 per verse. This dataset supplies Related only. It does not change Scripture.

When refreshing, compare the rows with this snapshot, review all unmatched references,
update the expected counts and pin the reviewed SHA-256 in sources.json. Run `pnpm data`
and `pnpm data:verify` before committing the new snapshot.

## genekim-commentary.json.gz

Dr. Gene Kim's verse-by-verse commentary: the 185 posts in the "commentary" series on
[realbiblebelievers.com](https://realbiblebelievers.com/), with each post's title, link, date, writer,
categories, HTML and the title and channel of its YouTube video.

**Licence: Creative Commons Attribution-ShareAlike**, per Real Bible Believers'
[copyright statement](https://realbiblebelievers.com/copyright-statements) ("unless otherwise stated, all
articles, videos, and related multimedia content ... are licensed under the Creative Commons
Attribution-ShareAlike License"). This file and the notes built from it are shared under the same licence,
not under Study Buddy's own licence. Credit: Dr. Gene Kim, Real Bible Believers (Bible Baptist Church,
San Jose).

To refresh it: `pnpm tsx packages/bible-data/snapshot-genekim.ts`, then `pnpm data:notes && pnpm data:verify`,
read the changes, and only then write the new checksum into `sources.json`.

## map-outline.json

The coastlines, lakes and rivers of the Bible lands the places map is drawn on, cut from Natural Earth's
1:10m data (public domain, https://www.naturalearthdata.com/about/terms-of-use/) at a pinned commit of
github.com/nvkelso/natural-earth-vector, and simplified twice: once for the whole region and once in finer
detail for the land of Israel.

To refresh it: `pnpm tsx packages/bible-data/snapshot-map.ts`, look at the map, then write the new
checksum into `sources.json`.

## Old Testament reference sources, 2026-12-26

The additional engjps, hbo, eng-Brenton and grcbrent archives contain unchanged USFM files for the 39 corresponding books from eBible.org. Include ESG and DAG for Greek Esther and Daniel, with Nehemiah in Ezra. File names, source addresses, credits and SHA-256 hashes are in `../sources.json`. The independent eng-kjv archive contains just the 14 Apocrypha files needed by verify-editions. It replaces a reissued upstream download after comparison gave the same verification report. The default KJV still uses eng-kjv2006.

The Peshitta snapshot is gzip-compressed UTF-8 JSON. From [ETCBC plain/0.2](https://github.com/ETCBC/peshitta/tree/9850f5addade26f681334aa475570bef9b0b440a/plain/0.2), select the corresponding OT books, split at each Chapter heading, keep each line’s verse number as a string and collapse whitespace in its text. Index by USFM book code and chapter with ordered pairs of label and text. The result contains 39 books, 929 chapters and 23,076 rows. The Syriac data and English study adaptations are under [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/). See NOTICE for full credits.
