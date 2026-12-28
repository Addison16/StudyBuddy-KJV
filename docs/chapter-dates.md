# Estimated chapter dates

Look below the study tools in the Bible reader. Tap the calendar line to see the source, the meaning of the date and a link to the Bible timeline. **Aa → Show estimated chapter dates** turns the line on or off. The same switch is in **Settings → Appearance**.

A chapter can cover years. In Luke 2 the heading covers **about 5 BC – AD 8**, while the timeline link gives the earlier date for the birth of Jesus. By verse 41 the family is visiting Jerusalem when Jesus is twelve.

The dates are traditional study notes. They are separate from the Bible text and verse numbers. They work offline across the reader’s editions and stay out of copied verses and audio.

## How to read the dates

- **Narratives** give the approximate time of the main events. A range may describe the wider period of a story when a chapter has no independent date. An earlier event quoted in a speech does not reset the date.
- **Prophets** give the setting of a message or scene. **Revelation** dates the vision. Neither predicts a year of fulfillment.
- **Letters** use an estimated writing date. **Psalms** can have a traditional date or the broader lifetime of the person named in the title.
- **Solomon’s reign** gives context for writings traditionally associated with Solomon. **Hezekiah’s reign** refers to the copying described in Proverbs 25:1.
- **Date uncertain** marks 1 Chronicles 1–9, where generations overlap, 29 psalms without a usable date, and Proverbs 23–24 and 30–31.

## Sources and checks

The [chapter table](../apps/web/src/lib/chapterDates.ts) groups adjacent chapters. The project pins the source editions in the [Bible data manifest](../packages/bible-data/sources.json).

- Study Buddy estimates narrative periods from James Ussher’s [Annals of the World](https://archive.org/details/AnnalsOfTheWorld). These are editorial groupings. They use the same chronology as the 58 linked [Bible milestones](../packages/bible-data/timeline-events.json). For example, the Annals place David’s birth and death in entries 394 and 459, and the events in Luke 2 in entries 6057–6063 and 6185–6186. The timeline’s Extended series uses a different chronology.
- The dated headings of [Matthew Henry’s Complete Commentary](https://www.crosswire.org/sword/modules/ModInfo.jsp?modName=MHC) supply estimates for Ruth, Job, the prophets, the letters and Revelation. Multiple years within a chapter give a range. Daniel 1, 5 and 6 follow the linked Annals milestones.
- The Treasury of Scripture Knowledge supplies 87 psalm dates from its first-verse notes. The KJV titles associate 34 further psalms with David. These show his lifetime only, including Psalms 13, 25, 36, 53 and 138, where the Treasury’s proposed years fall outside it.

The [tests](../apps/web/test/chapterDates.test.ts) check coverage, order, era formatting and every linked milestone. With the Bible library built they also compare the dates with the converted commentary headings. To review a change, run `pnpm data` followed by `pnpm test`.
