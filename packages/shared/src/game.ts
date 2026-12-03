// The rules of the game. One pure function, fold, reads the activity log and returns everything on screen.
// Totals are never stored. Records are written once with ids built from what happened, so two devices that
// logged the same chapter make the same record, and the order records arrive in never matters.
import { BOOKS, BOOK_BY_ID } from './books';
import { VERSE_COUNTS } from './versecounts';
import { shelfForDepth, type Chapter, tokenText } from './types';
import {
  COLLECTIONS_OF_BOOKS, FIRST_TOOLS, LANDMARKS, POINT_TABLE, ROUND_QUESTIONS, SEALS, STAGES, BUILTIN_STUDIES, SHELF_SEALS, MEMORY_SET_SEALS, PLAN_SEALS,
  type PointRow, type StageDef,
} from './game-data';

export * from './game-data';

// ---------------------------------------------------------------- levels

/** Total points needed to reach level n: 25 x n x (n - 1) / 2. */
export function pointsFor(level: number): number {
  return (25 * level * (level - 1)) / 2;
}
export function levelOf(points: number): number {
  let n = Math.floor((1 + Math.sqrt(1 + (8 * Math.max(0, points)) / 25)) / 2);
  while (pointsFor(n + 1) <= points) n++;
  while (n > 1 && pointsFor(n) > points) n--;
  return Math.max(1, n);
}
export function stageOf(level: number): StageDef {
  let st = STAGES[0];
  for (const s of STAGES) if (level >= s.from) st = s;
  return st;
}

// ---------------------------------------------------------------- days

/** A day runs from 3 AM to 3 AM in local time. Days are written as eight digits, such as 20261203. */
export const DAY_STARTS_AT_HOUR = 3;

/** The local day of a moment. offsetMin is as Date.getTimezoneOffset gives it: minutes to add to local time to reach UTC. */
export function dayOf(ms: number, offsetMin: number = new Date(ms).getTimezoneOffset()): number {
  const d = new Date(ms - offsetMin * 60_000 - DAY_STARTS_AT_HOUR * 3_600_000);
  return d.getUTCFullYear() * 10_000 + (d.getUTCMonth() + 1) * 100 + d.getUTCDate();
}
/** The local hour of a moment, 0 to 23. */
export function hourOf(ms: number, offsetMin: number = new Date(ms).getTimezoneOffset()): number {
  return new Date(ms - offsetMin * 60_000).getUTCHours();
}
/** Days since 1 January 1970 for an eight-digit day. */
export function daySerial(day: number): number {
  return Math.round(Date.UTC(Math.floor(day / 10_000), (Math.floor(day / 100) % 100) - 1, day % 100) / 86_400_000);
}
export function dayFromSerial(serial: number): number {
  const d = new Date(serial * 86_400_000);
  return d.getUTCFullYear() * 10_000 + (d.getUTCMonth() + 1) * 100 + d.getUTCDate();
}
/** Weeks run Sunday to Saturday. 1 January 1970 was a Thursday. */
export function weekOf(day: number): number {
  return Math.floor((daySerial(day) + 4) / 7);
}
export function addDays(day: number, n: number): number {
  return dayFromSerial(daySerial(day) + n);
}

// ---------------------------------------------------------------- chapters

export function chapterKey(book: string, ch: number) {
  return `${book}:${ch}`;
}
/** Words in a chapter, for the reading floor. */
export function chapterWords(chapter: Chapter): number {
  let n = 0;
  for (const v of chapter.v) n += v.t.map(tokenText).join('').split(/\s+/).filter(Boolean).length;
  return n;
}
/** The shortest time on screen that counts a chapter as read: one second for every ten words. */
export function readingFloor(words: number): number {
  return words / 10;
}
/** A chapter as people say it: "John 3", and "Psalm 23" rather than "Psalms 23". */
export function chapterName(book: string, ch: number): string {
  const b = BOOK_BY_ID[book];
  return `${b?.id === 'PSA' ? 'Psalm' : b?.name ?? book} ${ch}`;
}
export function chapterVerses(book: string, ch: number): number {
  const b = BOOK_BY_ID[book];
  return b ? VERSE_COUNTS[b.n - 1]?.[ch - 1] ?? 0 : 0;
}
export const TOTAL_CHAPTERS = BOOKS.reduce((a, b) => a + b.chapters, 0);

/** The memory tool's card id for a reference. */
export function memoryCardId(ref: string): string {
  return ref.toLowerCase().replace(/\s+/g, '-');
}

// ---------------------------------------------------------------- the log

/**
 * Ids in the activity collection. <day> is the local day as eight digits, with the 3 AM rule applied.
 *   c:<day>:<book>:<chapter>   chapter read, heard, or read in a session
 *   r:<book>:<chapter>         chapter marked by hand (the only kind a person can delete)
 *   s:<study>:<number>         study session finished
 *   m:<day>:<card>             memory verse reviewed
 *   h:<card>                   verse learned by heart
 *   w:<word>                   word met in the word helper
 *   a:<answer>                 answer practiced
 *   g:<day>                    daily goal met
 *   p:<day>:<round>            practice round finished, numbered 1 to 20 each day
 *   o:<goal>                   group goal reached, with this person credited
 *   t:<tool>                   first use of a tool, or a milestone such as t:plan-done:<plan>
 */
export const activityId = {
  chapter: (day: number, book: string, ch: number) => `c:${day}:${book}:${ch}`,
  mark: (book: string, ch: number) => `r:${book}:${ch}`,
  session: (study: string, n: number) => `s:${study}:${n}`,
  review: (day: number, card: string) => `m:${day}:${card}`,
  heart: (card: string) => `h:${card}`,
  word: (word: string) => `w:${word}`,
  answer: (id: string) => `a:${id}`,
  goal: (day: number) => `g:${day}`,
  round: (day: number, n: number) => `p:${day}:${n}`,
  tool: (tool: string) => `t:${tool}`,
  planDone: (plan: string) => `t:plan-done:${plan}`,
  together: (goal: string) => `o:${goal}`,
};

export interface ChapterAct { day: number; book: string; ch: number; src: 'read' | 'listen' | 'session'; at: number; hr?: number; secs?: number; words?: number }
export interface MarkAct { book: string; ch: number; at: number }
export interface SessionAct { study: string; n: number; of: number; depth: number; minutes?: number; spent?: number; own?: boolean; title?: string; at: number; day?: number; bf?: 1 }
export interface RoundAct { day: number; n: number; game: string; right: number; total: number; at: number }

/** A record as the device holds it: its id, its data and when it was last written. */
export interface LogRecord {
  id: string;
  data: Record<string, any> | null;
  updatedAt?: number;
}

/** What fold needs to know about the built-in content. Without it, counts fall back to what the records say. */
export interface GameContent {
  studies: { id: string; depth: number; sessions: number }[];
  memorySets: { id: string; refs: string[] }[];
  answers: string[];
  words: string[];
}

export interface FoldOptions {
  /** The current local day. */
  today: number;
  /** Records made before this time were cleared by the person. */
  clearedAt?: number;
  /** The daily goal now, in chapters. 0 means none. */
  goal?: number;
  content?: GameContent;
}

export interface WeekView {
  /** The day the week starts (a Sunday). */
  start: number;
  /** Seven entries, Sunday first: 'read', 'missed', 'ahead' or 'today' (today with no reading yet). */
  days: ('read' | 'missed' | 'ahead' | 'today')[];
  count: number;
  kept: boolean;
  /** Kept weeks in a row up to now. The current week only adds to the row; only a finished week can end it. */
  run: number;
  best: number;
}

export interface GameView {
  points: number;
  level: number;
  stage: StageDef;
  /** Points into the current level, and the size of the level. */
  into: number;
  span: number;
  left: number;
  progress: number;
  /** Different chapters read in the app. */
  chapters: number;
  /** Books finished, by reading or by hand marks. One fruit each. */
  books: number;
  /** Times through the whole Bible. */
  laps: number;
  days: number;
  goals: number;
  sessions: number;
  heart: number;
  words: number;
  answers: number;
  rounds: number;
  /** Practice rounds played today. Only the first three earn points. */
  roundsToday: number;
  /** The highest round number used today, so the next round takes the next one. */
  lastRoundToday: number;
  week: WeekView;
  today: number;
  /** Chapters read today, and whether today's goal is met. */
  todayChapters: number;
  goalMetToday: boolean;
  /** For each book (USFM id), each chapter: 0 not read, 1 marked by hand, 2 read in the app. */
  map: Record<string, number[]>;
  /** Books finished (USFM ids). */
  finished: Set<string>;
  /** Chapters read today, as BOOK:chapter. */
  readToday: Set<string>;
  /** Words met. */
  wordsMet: Set<string>;
  /** Practice games played. */
  gamesPlayed: Set<string>;
  /** Seals whose rule is met by the log. Awards already given are added by the caller. */
  earned: Set<string>;
}

function rowAt(at: number): PointRow {
  let row: PointRow = POINT_TABLE[0];
  for (const r of POINT_TABLE) if (r.from <= at) row = r;
  return row;
}

/** A day the record could not yet have reached when it was written is ignored. Clocks set ahead cannot add points. */
function dayAhead(day: number, updatedAt: number | undefined): boolean {
  if (!updatedAt) return false;
  const earliest = daySerial(day) * 86_400_000 + (DAY_STARTS_AT_HOUR - 14) * 3_600_000;
  return earliest > updatedAt + 5 * 60_000;
}

const num = (v: unknown, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d);

/** Read the log and return everything on screen. The same records in any order, or sent twice, give the same answer. */
export function fold(records: Iterable<LogRecord>, opt: FoldOptions): GameView {
  const cleared = opt.clearedAt ?? 0;
  const content = opt.content;
  const builtinAnswers = content ? new Set(content.answers) : null;
  const glossary = content ? new Set(content.words) : null;

  let points = 0;
  const inApp = new Map<string, number>(); // chapter key -> times read in the app (on different days)
  const marked = new Set<string>();
  const readDays = new Set<number>();
  const readToday = new Set<string>();
  const early = new Set<number>(), late = new Set<number>();
  let listened = false;
  const sessions = new Map<string, { n: Set<number>; of: number; depth: number; own: boolean }>();
  let sessionCount = 0;
  const hearts = new Set<string>();
  const wordsMet = new Set<string>();
  const answers = new Set<string>();
  const goalDays = new Set<number>();
  const games = new Set<string>();
  let rounds = 0, perfect = 0, roundsToday = 0, lastRoundToday = 0;
  const tools = new Set<string>();
  const groupGoals = new Set<string>();
  const seen = new Set<string>();

  for (const rec of records) {
    const d = rec.data;
    if (!d || seen.has(rec.id)) continue;
    seen.add(rec.id);
    const at = num(d.at, rec.updatedAt ?? 0);
    if (cleared && at < cleared) continue;
    const row = rowAt(at);
    const kind = rec.id[0];
    const day = num(d.day);
    if (day && dayAhead(day, rec.updatedAt)) continue;
    switch (kind) {
      case 'c': {
        const book = String(d.book), ch = num(d.ch);
        const verses = chapterVerses(book, ch);
        if (!verses || !day) break;
        // The reading floor: one second for every ten words. Listening and sessions count in full.
        if (d.src === 'read' && typeof d.words === 'number' && num(d.secs) < readingFloor(d.words)) break;
        points += verses * row.verse;
        const k = chapterKey(book, ch);
        inApp.set(k, (inApp.get(k) ?? 0) + 1);
        readDays.add(day);
        if (day === opt.today) readToday.add(k);
        if (d.src === 'listen') listened = true;
        if (typeof d.hr === 'number') {
          if (d.hr >= DAY_STARTS_AT_HOUR && d.hr < 7) early.add(day);
          if (d.hr >= 21 || d.hr < DAY_STARTS_AT_HOUR) late.add(day);
        }
        break;
      }
      case 'r': {
        const book = String(d.book), ch = num(d.ch);
        if (chapterVerses(book, ch)) marked.add(chapterKey(book, ch));
        break;
      }
      case 's': {
        const study = String(d.study ?? ''), n = num(d.n, -1);
        if (!study || n < 0) break;
        // A session needs at least a quarter of its stated minutes. Sessions brought in from before the game skip the floor.
        const minutes = num(d.minutes);
        if (!d.bf && minutes > 0 && num(d.spent) < (minutes * 60) / 4) break;
        const own = !!d.own;
        const depth = Math.max(1, Math.min(4, num(d.depth, 1)));
        if (!own) points += row.session[depth - 1];
        sessionCount++;
        const s = sessions.get(study) ?? { n: new Set<number>(), of: 0, depth, own };
        s.n.add(n);
        s.of = Math.max(s.of, num(d.of));
        s.depth = depth;
        s.own = own;
        sessions.set(study, s);
        break;
      }
      case 'm':
        if (day) points += row.review;
        break;
      case 'h': {
        const card = String(d.card ?? rec.id.slice(2));
        hearts.add(card);
        points += row.heart;
        break;
      }
      case 'w': {
        const word = String(d.word ?? rec.id.slice(2));
        if (glossary && !glossary.has(word)) break;
        wordsMet.add(word);
        points += row.word;
        break;
      }
      case 'a': {
        const id = String(d.answer ?? rec.id.slice(2));
        if (builtinAnswers && !builtinAnswers.has(id)) break;
        answers.add(id);
        points += row.answer;
        break;
      }
      case 'g':
        if (day && num(d.goal) > 0) {
          goalDays.add(day);
          points += row.goal;
        }
        break;
      case 'p': {
        // Rounds are numbered from 1 each day. Only 1 to 3 earn points; every logged round counts toward the seals.
        const m = /^p:(\d{8}):(\d+)$/.exec(rec.id);
        const n = m ? Number(m[2]) : 0, right = Math.max(0, Math.min(num(d.right), ROUND_QUESTIONS));
        if (!day || n < 1) break;
        rounds++;
        if (day === opt.today) {
          roundsToday++;
          lastRoundToday = Math.max(lastRoundToday, n);
        }
        games.add(String(d.game));
        if (right >= ROUND_QUESTIONS) perfect++;
        if (n <= row.rounds) points += Math.min(right * row.right, row.round);
        break;
      }
      case 't':
        tools.add(rec.id.slice(2));
        break;
      case 'o':
        // A group goal reached, written by the device when the server reports this person's credit.
        groupGoals.add(rec.id.slice(2));
        break;
    }
  }

  // ---- the Bible map
  const map: Record<string, number[]> = {};
  const finished = new Set<string>();
  let laps = Infinity;
  for (const b of BOOKS) {
    const row: number[] = new Array(b.chapters);
    let done = 0;
    for (let c = 1; c <= b.chapters; c++) {
      const k = chapterKey(b.id, c);
      const times = inApp.get(k) ?? 0;
      row[c - 1] = times ? 2 : marked.has(k) ? 1 : 0;
      if (row[c - 1]) done++;
      laps = Math.min(laps, times + (marked.has(k) ? 1 : 0));
    }
    map[b.id] = row;
    if (done === b.chapters) finished.add(b.id);
  }

  // ---- days and weeks
  const today = opt.today;
  const perWeek = new Map<number, number>();
  for (const day of readDays) if (day <= today) perWeek.set(weekOf(day), (perWeek.get(weekOf(day)) ?? 0) + 1);
  const cur = weekOf(today);
  let run = 0, best = 0;
  if (perWeek.size) {
    const first = Math.min(...perWeek.keys());
    for (let w = first; w <= cur; w++) {
      if ((perWeek.get(w) ?? 0) >= 5) {
        run++;
        best = Math.max(best, run);
      } else if (w < cur) run = 0;
    }
  }
  const start = dayFromSerial(cur * 7 - 4);
  const weekDays: WeekView['days'] = [];
  for (let i = 0; i < 7; i++) {
    const d = addDays(start, i);
    weekDays.push(readDays.has(d) ? 'read' : d < today ? 'missed' : d === today ? 'today' : 'ahead');
  }
  const week: WeekView = { start, days: weekDays, count: perWeek.get(cur) ?? 0, kept: (perWeek.get(cur) ?? 0) >= 5, run, best };

  // ---- seals
  const chapters = inApp.size;
  const readIn = (book: string, from: number, to: number) => {
    for (let c = from; c <= to; c++) if (!inApp.has(chapterKey(book, c))) return false;
    return true;
  };
  const studyDone = (id: string, need?: number) => {
    const s = sessions.get(id);
    const of = need ?? s?.of ?? 0;
    return !!s && of > 0 && s.n.size >= of;
  };
  const builtinStudies = content?.studies ?? [];
  const sessionsOf = (id: string) => builtinStudies.find((s) => s.id === id)?.sessions;
  const setRefs = (id: string) => content?.memorySets.find((s) => s.id === id)?.refs;
  const answerCount = answers.size;
  const wordCount = wordsMet.size;

  const earned = new Set<string>();
  const give = (id: string, ok: boolean) => ok && earned.add(id);
  give('first-chapter', chapters >= 1);
  for (const [tool, id] of Object.entries(FIRST_TOOLS)) if (tools.has(tool)) earned.add(id);
  give('hearing', listened || tools.has('listen'));
  give('old-words', wordCount >= 1);
  give('first-session', sessionCount >= 1);
  give('reason-of-hope', answerCount >= 1);
  for (const b of BOOKS) give(`book-${b.id}`, finished.has(b.id));
  for (const [id, , , , books] of COLLECTIONS_OF_BOOKS) give(id, books.every((b) => finished.has(b)));
  for (const n of [10, 50, 100, 250, 500, 1000]) give(`chapters-${n}`, chapters >= n);
  let landmarks = 0;
  for (const lm of LANDMARKS) {
    const ok = lm.ranges.some(([b, a, z]) => readIn(b, a, z));
    if (ok) landmarks++;
    give(lm.id, ok);
  }
  give('hid-treasures', landmarks === LANDMARKS.length);
  for (const n of [10, 25, 50, 100, 250]) give(`sessions-${n}`, sessionCount >= n);
  for (const [id] of BUILTIN_STUDIES) give(`study-${id}`, studyDone(id, sessionsOf(id)));
  for (const [shelf] of SHELF_SEALS) {
    const on = builtinStudies.filter((s) => shelfForDepth(s.depth) === shelf);
    give(`shelf-${shelf}`, on.length > 0 && on.every((s) => studyDone(s.id, s.sessions)));
  }
  for (let depth = 1; depth <= 4; depth++) {
    let ok = false;
    for (const [id, s] of sessions) if (!s.own && s.depth === depth && studyDone(id, sessionsOf(id))) ok = true;
    give(`depth-${depth}`, ok);
  }
  for (const n of [1, 5, 10, 25, 50, 100]) give(`heart-${n}`, hearts.size >= n);
  for (const [id] of MEMORY_SET_SEALS) {
    const refs = setRefs(id);
    give(`set-${id}`, !!refs?.length && refs.every((r) => hearts.has(memoryCardId(r))));
  }
  for (const n of [10, 50, 100, 250]) give(`words-${n}`, wordCount >= n);
  give('words-all', !!content?.words.length && content.words.every((w) => wordsMet.has(w)));
  give('answers-5', answerCount >= 5);
  give('answers-10', answerCount >= 10);
  give('answers-20', content ? content.answers.length > 0 && content.answers.every((a) => answers.has(a)) : answerCount >= 20);
  for (const n of [7, 30, 100, 365, 1000]) give(`days-${n}`, readDays.size >= n);
  for (const n of [2, 4, 12, 26, 52]) give(`weeks-${n}`, best >= n);
  for (const n of [1, 7, 30, 100, 365]) give(`goals-${n}`, goalDays.size >= n);
  give('early', early.size >= 7);
  give('night', late.size >= 7);
  for (const [id] of PLAN_SEALS) give(`plan-${id}`, tools.has(`plan-done:${id}`));
  give('practice-first', rounds >= 1);
  give('practice-four', games.size >= 4);
  give('practice-ten', perfect >= 10);
  give('one-accord', groupGoals.size >= 1);

  const level = levelOf(points);
  const into = points - pointsFor(level);
  const span = 25 * level;
  const todayChapters = readToday.size;
  return {
    points, level, stage: stageOf(level), into, span, left: span - into, progress: into / span,
    chapters, books: finished.size, laps: laps === Infinity ? 0 : laps, days: readDays.size, goals: goalDays.size,
    sessions: sessionCount, heart: hearts.size, words: wordCount, answers: answerCount, rounds, roundsToday, lastRoundToday,
    week, today, todayChapters, goalMetToday: goalDays.has(today) || (!!opt.goal && todayChapters >= opt.goal),
    map, finished, readToday, wordsMet, gamesPlayed: games, earned,
  };
}

/** Every seal id, in catalog order. */
export const SEAL_IDS = SEALS.map((z) => z.id);
