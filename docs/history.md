# Explore Bible history

Open **Home → Bible timeline**. Start with **Jesus** to see the world of the Gospels, or choose **Creation** to begin with Genesis.

![The chart with Scripture, world events, records and overlapping historical periods](screenshots/desktop-history.jpg)

## Find your way

- **History** shows one shared time scale. Swipe sideways, drag with a mouse, or move the slider. The label in the middle shows the year. Use **−** and **+** to zoom in six steps. The arrows move one milestone at a time. On a keyboard, focus the chart and use the left and right arrow keys.
- **Choose a milestone** to go straight to an event. A number with a plus sign means there are more entries nearby. Tap again to cycle through them, or expand the group below the selected event. Even a very short period has an entry in the picker.
- **Tap a band** to see a lifetime or a kingdom. Look below the slider for the passage, source and context. Follow a verse and use Back to return to your place.
- **Bible** opens a searchable list. Select **Ussher** for the 58 milestones used on the chart or **Extended** for 501 events in a second chronology. Choose an era or search for a name. A passage opens at its first verse.
- **Families** follows people through their parents, spouses and children. Search by name or alias. When names repeat, use the verse beside each match to tell people apart. Choose a relative and use Back to retrace a branch.
- **Documents** opens 30 highlights. Choose **All 463** to include 433 more museum objects. Searching or setting a filter also opens the full catalog. Try `Nebuchadnezzar` or `Isaiah`. Choose **Compare** for seven studies that connect a specific question with KJV readings and historical sources.

<p>
<img src="screenshots/phone-families.jpg" width="30%" alt="Jacob with his parents and verse links">
<img src="screenshots/phone-lifespans.jpg" width="30%" alt="Select a lifetime to see overlaps in Genesis">
<img src="screenshots/phone-evidence.jpg" width="30%" alt="Questions about documentary evidence and KJV passages">
</p>

The app keeps the indexes on the device for offline use after the app finishes downloading. External collections and scans need an internet connection.

## Try three studies

1. **Did Adam and Lamech live at the same time?** Open **Families → Lifespans** and select Adam. Lamech’s row shows 56 years of overlap in this reading of Genesis 5. Tap the references to check the figures. An overlap by itself cannot tell us whether they met.
2. **Where do the Gospel genealogies differ?** In **Families**, compare David’s row in **Luke 3** and **Matthew 1**. Follow Nathan in Luke and Solomon in Matthew. The lists retain each passage’s KJV spelling. Luke’s human names are displayed in reverse verse order so both lists run toward Jesus. Read Matthew 1:16–18 and Luke 3:23 for how the authors describe Joseph.
3. **How old is the Great Isaiah Scroll?** Open **Documents → Compare** and choose the question about Isaiah 53. Read the KJV verses, then open the Israel Museum source. On **History** look for the discovery in 1947. A copy date, the composition of a text and the discovery of the physical copy answer different questions.

## How to read the dates

**Bible dates** on the chart follow [James Ussher’s Annals](https://archive.org/details/AnnalsOfTheWorld). AM is his count from Creation. These dates reflect his reconstruction. The KJV text itself does not supply a modern calendar year for every event. The extended list follows Floyd Nolen Jones for the Old Testament and Gospels, and Todd Atwood for Acts. It links the first continuous passage for each event. The two lists overlap. For example, they place the crucifixion in AD 33 and AD 30 respectively. The chart passes directly from 1 BC to AD 1.

**Lifespans** compare 23 people from Adam through Joseph in elapsed whole years. The first four lifetime bands on History use the same offsets with 4004 BC as the starting point. Genesis 5 and 11 supply most of the figures. Enoch’s bar ends when he was taken. The calculation uses Genesis 7:6 and 11:10 for the Flood and Shem. It places Abram’s departure after Terah’s death (Genesis 11:32, 12:4 and Acts 7:4). Joseph’s position uses Genesis 41:46, 45:6 and 47:9. Open **How the lifetimes are calculated** for more. Family links are an index with some omissions and inferred relationships. Check the passage when identity matters.

**World history** uses selected events and approximate periods. Each band links to the survey behind it. The edges of a band can represent a transition or the scope of a survey. Different regions and kingdoms often overlap. A shared position with a Bible event does not establish a particular identification, such as the pharaoh of the Exodus.

| Label | What was dated |
| --- | --- |
| Dated record | An explicit date associated with a record or its parent manuscript. Calendar conversions can vary. |
| Printed date | The printing of a particular edition. |
| Estimated | A catalog attribution or an estimate from such evidence as handwriting or archaeological context. |
| Radiocarbon | A tested material within a probability range, such as the parchment used by a scribe. |

Museum dates retain the catalog wording. BCE corresponds to BC and CE to AD. Ranges use a representative year for sorting. Overlapping ranges can have an uncertain order. Some entries are leaves from larger works. Many everyday records provide historical context. The comparison studies separate what an object or text attests from theological interpretation.

## Sources and reuse

The two adapted data files `apps/web/src/atlas/families.json` and `events.json` remain under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). They come from [Robert Rouse’s Theographic Bible Metadata](https://github.com/robertrouse/theographic-bible-metadata/tree/4886c5adb73e2237463cc35d3e97cb4a8614fabd). See its [source bibliography](https://github.com/robertrouse/theographic-bible-metadata/blob/4886c5adb73e2237463cc35d3e97cb4a8614fabd/docs/data-source-bibliography.md), [dating notes](https://github.com/robertrouse/theographic-bible-metadata/blob/4886c5adb73e2237463cc35d3e97cb4a8614fabd/docs/chronology-and-dates.md) and [known data issues](https://github.com/robertrouse/theographic-bible-metadata/blob/master/data-quality/issues.yaml).

- Theographic credits [STEPBible TIPNR](https://github.com/STEPBible/STEPBible-Data/tree/master/Proper%20Nouns) from STEPBible and Tyndale House ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)), [Marshall Genealogy](https://marshallgenealogy.org/bible/index.htm) and [Complete Bible Genealogy](https://complete-bible-genealogy.com/). This edition retains names, selected family links and up to four sample KJV references. It corrects some names and aliases, omits Carchemish and God from ordinary person links, and omits an inferred parent link between Mary and Heli.
- The event index uses short headings, the first passage, an uncertainty indicator and dates converted from astronomical numbering to civil years. Theographic credits Floyd Nolen Jones, *The Chronology of the Old Testament*, and Todd Atwood, *Timelines of the Book of Acts*.
- `collection.json` uses [The Metropolitan Museum of Art Open Access](https://www.metmuseum.org/hubs/open-access) [catalog data](https://github.com/metmuseum/openaccess/tree/db75f3399deff7274a286bee74f7eb966af0411a) under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). The app selects relevant objects, groups similar entries, adds subjects and sort years, and links to each included object. The museum hosts the images.

## Rebuild the offline indexes

The checked-in indexes are ready to use. Only maintainers refreshing or checking the data need the following shell commands from the repository root with Python 3.11 or newer. The museum CSV is about 341 MB. The script verifies all four SHA-256 digests before using the files.

```sh
work=$(mktemp -d)
theo=4886c5adb73e2237463cc35d3e97cb4a8614fabd
met=db75f3399deff7274a286bee74f7eb966af0411a
for name in people verses events
do
  curl -fsSL "https://raw.githubusercontent.com/robertrouse/theographic-bible-metadata/$theo/json/$name.json" -o "$work/$name"
done
curl -fsSL "https://media.githubusercontent.com/media/metmuseum/openaccess/$met/MetObjects.csv" -o "$work/met"
python3 packages/bible-data/build-atlas.py "$work"
git diff -- apps/web/src/atlas
pnpm test
```

Review upstream changes in names, dating methods and verse assignments before updating a digest or an expected count.
