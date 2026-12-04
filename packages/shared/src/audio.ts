// Human-voice recordings of the KJV, from LibriVox. One entry for each chapter of the Bible.

export interface AudioEntry {
  /** The recording's file on archive.org. Several chapters can share one file. */
  u: string;
  /** Where the chapter starts and ends in the file, in seconds. Missing means the start or the end of the file. */
  s?: number;
  e?: number;
  /** Who reads it. */
  r: string;
  /** The LibriVox project. */
  p: string;
  /** The start was placed by estimate and may be a few seconds off. */
  approx?: 1;
}

export interface AudioIndex {
  generated: string;
  source: string;
  projects: Record<string, { title: string; url: string }>;
  /** By book id (GEN ... REV), one entry per chapter. */
  chapters: Record<string, AudioEntry[]>;
}
