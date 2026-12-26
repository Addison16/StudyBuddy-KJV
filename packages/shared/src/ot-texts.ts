/** These are reference texts with independent verse labels, not BiblePack editions.
 * In particular a missing verse, title, or lettered addition never shifts the next one. */
export type StudyVerse = [label: string, text: string];
export type SourceBook = Record<number, StudyVerse[]>;
export type OTSource = Record<string, SourceBook>;
export type OTTexts = {
  jps: OTSource;
  hebrew: OTSource;
  brenton: OTSource;
  greek: OTSource;
  syriac: OTSource;
  // KJV verse ID -> native chapter:verse, only differences. Null = no safe automatic link.
  locations: Record<'hebrew' | 'brenton', Record<number, string | null>>;
};
