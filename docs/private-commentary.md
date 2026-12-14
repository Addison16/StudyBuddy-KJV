# Import reference notes on your device

Use **Reference** for commentary you want beside a Bible verse. Personal notes written in **Note** continue to sync as before.

1. Tap a verse, then **Reference → Import or manage notes**. The same importer is available under **Settings → Offline → Reference notes** and the Bible picker’s **Notes** tab.
2. Expand **Where to download notes**. Open a link and save its CSV. On iPhone, press and hold the link and choose **Download Linked File**, or use **Share → Save to Files**. Find the saved file in Files, usually under Downloads.
3. Return to Study Buddy. Choose the file, or paste one verse and note per line. Review the matched and skipped counts and the example verses. Correct the file before saving if you expected more matches.
4. Edit the title and author. Choose **Save on this device**. Reusing a title prompts you to replace that collection. A new title keeps both.
5. Tap a verse included in the file. Open **Reference → Notes from** to switch between your sets and built-in sources. Use **Import or manage notes** to remove a set.

## Ready-to-try files

The [Logia open data catalog](https://logia.faith/open-data/) has a **By commentary** section. These individual excerpt files were tested against the importer. The combined archive exceeds the file limit. To use a built-in commentary, first look in **Settings → Offline**.

| Commentary | File |
| --- | --- |
| John Calvin | [John](https://logia.faith/downloads/works/calvin.csv) and [Romans](https://logia.faith/downloads/works/calvin-romans.csv) |
| Charles H. Spurgeon | [Psalms](https://logia.faith/downloads/works/spurgeon-psalms.csv) |
| Martin Luther | [Galatians](https://logia.faith/downloads/works/luther-galatians.csv) |
| Charles Hodge | [Romans](https://logia.faith/downloads/works/hodge-romans.csv) |
| Charles Bridges | [Proverbs](https://logia.faith/downloads/works/bridges-proverbs.csv) |
| C. F. Keil | [Genesis](https://logia.faith/downloads/works/keil-genesis.csv) |
| J. A. Bengel | [John](https://logia.faith/downloads/works/bengel.csv) |
| Matthew Henry | [John](https://logia.faith/downloads/works/henry.csv) |
| John Wesley | [John](https://logia.faith/downloads/works/wesley.csv) |
| J. C. Ryle | [John](https://logia.faith/downloads/works/ryle.csv) |
| Robert Jamieson | [Genesis](https://logia.faith/downloads/works/jfb-genesis.csv) |

For a purchased commentary, first ask the seller whether your edition allows an export with verse references and plain text. The [Ruckman Reference Bible listing](https://kjv1611.org/products/bible-baptist-bookstore-ruckman-reference-bible-more-options-available) describes physical editions. A compatible downloadable export has not been verified. Do not buy a book assuming Study Buddy can read it. A receipt, website login, scan, PDF, EPUB, protected ebook or proprietary Bible app database cannot be opened by this importer. Use only material you have permission to import. You can always enter your own observations.

## Prepare a file

Download the CSV template in the importer or use a spreadsheet. Use UTF-8 and keep each file under 24 MiB with at most 50,000 rows and 100,000 characters per field. Include both chapter and verse. A range appears on each verse it covers. Multiple notes on one verse are allowed. Check any edition whose numbering differs from the KJV.

**CSV or tab-separated values** use ref and text columns. Put quotes around CSV fields containing commas, line breaks or quotes. Double any quotes inside a quoted field.

```csv
ref,text
John 3:16,"Write down the promise, then compare the next verse."
John 3:17-18,"My own notes on this passage."
```

**Plain text** uses one reference and observation per line.

```text
John 3:16 | My observation
John 3:17-18 | A question to study
```

**JSON** accepts an array or a named collection.

```json
{"title":"My study","author":"My name","notes":[{"ref":"John 3:16","text":"My observation"}]}
```

Logia CSVs use start and end passages such as JHN.3.16. Keep the work column. The importer accounts for numbered psalm headings in the tested Spurgeon file and the Genesis 31–32 boundary in Keil. The numbering adjustments were checked against [Open Scriptures Hebrew Bible’s verse mapping](https://github.com/openscriptures/morphhb/blob/3d15126fb1ef74867fc1434be1942e837932691f/wlc/VerseMap.xml) ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)), via [Logia](https://github.com/jdegreef/logia/blob/main/bible/owb/versification.json). Other works may use additional numbering conventions. Check individual matches against the passage.

## Privacy and backup

Imports stay in your account’s local browser database. They are excluded from server uploads, personal note sync, study exports, AI and shared downloads. External links open the provider’s website. Local storage is not a password-protected vault. Keep the original file and reimport on each device. Clearing site data, changing browsers or losing the device can remove access.
