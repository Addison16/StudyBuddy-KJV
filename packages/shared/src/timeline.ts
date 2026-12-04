// The Bible timeline, by Archbishop James Ussher's Annals of the World. Built by
// packages/bible-data/build-timeline.ts, which checks every date against the Annals.
import { vBook, vChapter } from './refs';

export interface TimelineEvent {
  /** First verse (vid). */
  v: number;
  ref: string;
  /** Negative for BC. */
  year: number;
  /** Anno Mundi: the year of the world, counted from creation. */
  am: number;
  title: string;
}
export interface Age {
  name: string;
  /** The Anno Mundi year the age begins. */
  am: number;
  from: string;
}
export interface Timeline {
  credit: string;
  ages: Age[];
  events: TimelineEvent[];
}

/** Ussher's seven ages of the world, as the Annals divide them. */
export const AGES: Age[] = [
  { name: 'The first age', am: 1, from: 'From the creation to the flood' },
  { name: 'The second age', am: 1657, from: 'From the flood to the call of Abram' },
  { name: 'The third age', am: 2083, from: 'From the call of Abram to the exodus' },
  { name: 'The fourth age', am: 2513, from: 'From the exodus to the founding of the temple' },
  { name: 'The fifth age', am: 2992, from: 'From the temple to the Babylonian captivity' },
  { name: 'The sixth age', am: 3416, from: 'From the captivity to the birth of Christ' },
  { name: 'The seventh age', am: 4000, from: 'From the birth of Christ' },
];

export const ageOf = (am: number) => [...AGES].reverse().find((a) => am >= a.am) ?? AGES[0];

/** "4004 BC" or "AD 33". */
export const fmtYear = (y: number) => (y < 0 ? `${-y} BC` : `AD ${y}`);

/** The timeline events told in one chapter. */
export const eventsInChapter = (t: Timeline, book: number, ch: number) => t.events.filter((e) => vBook(e.v) === book && vChapter(e.v) === ch);
