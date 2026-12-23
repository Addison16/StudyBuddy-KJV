// The game rules, checked against the numbers in the Levels tab of the plan.
import { describe, expect, it } from 'vitest';
import { BOOKS, BOOK_BY_ID } from './books';
import { VERSE_COUNTS } from './versecounts';
import {
  BUILTIN_STUDIES, FAMILIES, LANDMARKS, MEMORY_SET_SEALS, PLAN_SEALS, SEALS, activityId, addDays, chapterVerses, dayOf, fold, hourOf, levelOf, memoryCardId,
  pointsFor, stageOf, weekOf, type GameContent, type LogRecord,
} from './game';

// The built-in content as the app ships it: 17 studies (190 sessions), the five memory sets, 20 answers and 427 words.
const STUDY_SIZES: [number, number][] = [[1, 21], [1, 7], [1, 8], [1, 8], [1, 6], [2, 16], [2, 12], [2, 10], [2, 14], [2, 8], [3, 13], [3, 12], [3, 10], [4, 12], [4, 20], [3, 6], [3, 7]];
const CONTENT: GameContent = {
  studies: BUILTIN_STUDIES.map(([id], i) => ({ id, depth: STUDY_SIZES[i][0], sessions: STUDY_SIZES[i][1] })),
  memorySets: MEMORY_SET_SEALS.map(([id], i) => ({ id, refs: Array.from({ length: [5, 5, 6, 6, 10][i] }, (_, k) => `Set${i} ${k + 1}:1`) })),
  answers: Array.from({ length: 20 }, (_, i) => `answer-${i + 1}`),
  words: Array.from({ length: 427 }, (_, i) => `word${i}`),
};

const SUNDAY = 20261206; // 6 December 2026 was a Sunday
const noon = (day: number) => Date.UTC(Math.floor(day / 10000), (Math.floor(day / 100) % 100) - 1, day % 100, 18); // noon in Chicago
const rec = (id: string, data: Record<string, any>): LogRecord => ({ id, data, updatedAt: data.at });
const chapter = (day: number, book: string, ch: number, extra: Record<string, any> = {}) =>
  rec(activityId.chapter(day, book, ch), { day, book, ch, src: 'read', at: noon(day), hr: 12, ...extra });
const goal = (day: number) => rec(activityId.goal(day), { day, goal: 1, at: noon(day) });

// The reader of the plan starts at John 1, reads on to Revelation, then Genesis to Luke.
const ORDER: [string, number][] = [];
{
  const start = BOOKS.findIndex((b) => b.id === 'JHN');
  for (let k = 0; k < 66; k++) {
    const b = BOOKS[(start + k) % 66];
    for (let c = 1; c <= b.chapters; c++) ORDER.push([b.id, c]);
  }
}

describe('the seal catalog', () => {
  it('has 202 seals in twelve families, each id once', () => {
    expect(SEALS.length).toBe(202);
    for (const f of FAMILIES) expect(SEALS.filter((z) => z.fam === f.id).length, f.name).toBe(f.count);
    expect(new Set(SEALS.map((z) => z.id)).size).toBe(202);
    expect(SEALS.filter((z) => z.fam !== 'practice' && z.fam !== 'together').length).toBe(198);
    expect(SEALS.filter((z) => z.fam === 'landmarks' && z.hidden).length).toBe(30);
  });
});

describe('levels', () => {
  const table: Record<number, number> = { 2: 25, 5: 250, 10: 1125, 15: 2625, 20: 4750, 30: 10875, 40: 19500, 50: 30625, 75: 69375, 100: 123750 };
  it('follows 25 x n x (n - 1) / 2, value by value', () => {
    for (const [l, p] of Object.entries(table)) {
      expect(pointsFor(+l)).toBe(p);
      expect(levelOf(p)).toBe(+l);
      expect(levelOf(p - 1)).toBe(+l - 1);
    }
    for (let n = 1; n <= 200; n++) expect(levelOf(pointsFor(n))).toBe(n);
    expect(levelOf(0)).toBe(1);
  });
  it('reaches level 50 with the whole Bible once', () => {
    const verses = VERSE_COUNTS.flat().reduce((a, b) => a + b, 0);
    expect(verses).toBe(31102);
    expect(levelOf(verses)).toBe(50);
  });
  it('names seven stages', () => {
    expect([1, 5, 10, 20, 30, 40, 50, 120].map((l) => stageOf(l).name)).toEqual(['Seed', 'Sprout', 'Sapling', 'Young tree', 'Rooted tree', 'Fruitful tree', 'Flourishing tree', 'Flourishing tree']);
  });
});

describe('one chapter a day from John 1', () => {
  // Day by day, as the Levels tab worked it out from the real verse counts.
  const log: LogRecord[] = [];
  const reached: Record<number, number> = {};
  const sealDay: Record<string, number> = {};
  let day = SUNDAY;
  let last = fold([], { today: day, content: CONTENT });
  for (let d = 1; d <= ORDER.length; d++) {
    const [b, c] = ORDER[d - 1];
    log.push(chapter(day, b, c), goal(day));
    const v = fold(log, { today: day, goal: 1, content: CONTENT });
    for (const t of [2, 5, 10, 20, 30, 40, 50]) if (!reached[t] && v.level >= t) reached[t] = d;
    for (const id of v.earned) if (!last.earned.has(id)) sealDay[id] = d;
    if (d === 1) it('day 1: John 1 is 51 points, the goal 10, and level 2', () => expect([v.points, v.level]).toEqual([61, 2]));
    if (d === 21) it('day 21: John is finished at level 9', () => expect([v.books, v.level, v.points]).toEqual([1, 9, 1089]));
    if (d === 22) it('day 22: level 10, Sapling', () => expect([v.level, v.stage.name, v.points]).toEqual([10, 'Sapling', 1125]));
    last = v;
    day = addDays(day, 1);
  }
  it('reaches each level on the day the plan says', () => {
    expect(reached).toEqual({ 2: 1, 5: 5, 10: 22, 20: 118, 30: 290, 40: 503, 50: 845 });
  });
  it('finds landmarks and earns seals on the right days', () => {
    expect(sealDay['lm-born-again']).toBe(3);
    expect(sealDay['lm-cross']).toBe(19);
    expect(sealDay['lm-tomb']).toBe(20);
    expect(sealDay['chapters-10']).toBe(10);
    expect(sealDay['days-7']).toBe(7);
    expect(sealDay['weeks-2']).toBe(12); // the fifth day of the second week
    expect(sealDay['col-bible']).toBe(1189);
    expect(sealDay['col-nt']).toBe(1189);
    expect(sealDay['hid-treasures']).toBeDefined();
    expect(sealDay['book-JHN']).toBe(21);
  });
  it('ends with every book, and rereading counts again', () => {
    expect([last.books, last.chapters, last.laps, last.points]).toEqual([66, 1189, 1, 31102 + 11890]);
    const again = fold([...log, chapter(day, 'JHN', 1), goal(day)], { today: day, content: CONTENT });
    expect(again.points).toBe(last.points + 51 + 10);
    expect(again.chapters).toBe(1189);
  });
});

describe('fold', () => {
  const sample: LogRecord[] = [];
  for (let i = 0; i < 40; i++) {
    const day = addDays(SUNDAY, i);
    sample.push(chapter(day, 'ROM', (i % 16) + 1), chapter(day, 'PSA', i + 1), goal(day));
    if (i % 3 === 0) sample.push(rec(activityId.review(day, 'romans-3:23'), { day, card: 'romans-3:23', at: noon(day) }));
  }
  sample.push(rec(activityId.heart('romans-3:23'), { card: 'romans-3:23', at: noon(SUNDAY) }));
  sample.push(rec(activityId.session('romans', 0), { study: 'romans', n: 0, of: 16, depth: 2, minutes: 20, spent: 900, at: noon(SUNDAY) }));
  sample.push(rec(activityId.tool('highlight'), { at: noon(SUNDAY) }));
  const opts = { today: addDays(SUNDAY, 39), goal: 1, content: CONTENT };
  const summary = (v: ReturnType<typeof fold>) => JSON.stringify({ ...v, earned: [...v.earned].sort(), finished: [...v.finished].sort(), readToday: [...v.readToday].sort(), wordsMet: [...v.wordsMet].sort(), gamesPlayed: [...v.gamesPlayed].sort() });

  it('gives the same answer for any order of records, and for the same records sent twice', () => {
    const base = summary(fold(sample, opts));
    for (let k = 0; k < 5; k++) {
      const shuffled = [...sample].sort(() => Math.random() - 0.5);
      expect(summary(fold(shuffled, opts))).toBe(base);
    }
    expect(summary(fold([...sample, ...sample], opts))).toBe(base);
  });

  it('merges two devices that read offline, with no chapter counted twice', () => {
    // A phone and a computer both read John 3 on the same day while offline, and each read one more chapter.
    const phone = [chapter(SUNDAY, 'JHN', 3, { at: noon(SUNDAY) }), chapter(SUNDAY, 'ROM', 8), goal(SUNDAY)];
    const computer = [chapter(SUNDAY, 'JHN', 3, { at: noon(SUNDAY) + 60_000 }), chapter(SUNDAY, 'PSA', 23), goal(SUNDAY)];
    // The server keeps one record per id, whichever arrives last.
    const server = new Map<string, LogRecord>();
    for (const r of [...phone, ...computer]) server.set(r.id, r);
    const other = new Map<string, LogRecord>();
    for (const r of [...computer, ...phone]) other.set(r.id, r);
    const a = fold([...server.values()], { today: SUNDAY });
    const b = fold([...other.values()], { today: SUNDAY });
    expect(a.points).toBe(36 + 39 + 6 + 10);
    expect(summary(a)).toBe(summary(b));
  });

  it('ignores records older than a clear, and days that run ahead of their write time', () => {
    const v = fold(sample, { ...opts, clearedAt: noon(addDays(SUNDAY, 39)) + 1 });
    expect(v.points).toBe(0);
    const ahead = rec(activityId.chapter(addDays(SUNDAY, 30), 'JHN', 3), { day: addDays(SUNDAY, 30), book: 'JHN', ch: 3, src: 'read', at: noon(SUNDAY) });
    expect(fold([ahead], { today: SUNDAY }).points).toBe(0);
  });
});

describe('days', () => {
  it('rolls over at 3 AM local time, in any time zone', () => {
    const chicago = 360, london = 0, tokyo = -540;
    // 2:30 AM in Chicago on 3 December is still 2 December.
    expect(dayOf(Date.UTC(2026, 11, 3, 8, 30), chicago)).toBe(20261202);
    expect(dayOf(Date.UTC(2026, 11, 3, 9, 0), chicago)).toBe(20261203);
    // The same moment is a different day in another place, and each record keeps the day it was made on.
    expect(dayOf(Date.UTC(2026, 11, 3, 2, 0), london)).toBe(20261202);
    expect(dayOf(Date.UTC(2026, 11, 3, 2, 0), tokyo)).toBe(20261203);
    expect(hourOf(Date.UTC(2026, 11, 3, 8, 30), chicago)).toBe(2);
    // A person who flies from Chicago to Tokyo reads once on each side; both days count.
    const a = chapter(dayOf(Date.UTC(2026, 11, 3, 20), chicago), 'JHN', 1);
    const b = chapter(dayOf(Date.UTC(2026, 11, 5, 3), tokyo), 'JHN', 2);
    expect(fold([a, b], { today: 20261205 }).days).toBe(2);
  });

  it('keeps a week with five days out of seven, and never resets in view', () => {
    const log: LogRecord[] = [];
    for (let i = 0; i < 5; i++) log.push(chapter(addDays(SUNDAY, i), 'JHN', i + 1));
    let v = fold(log, { today: addDays(SUNDAY, 6) });
    expect([v.week.kept, v.week.run, v.week.count]).toEqual([true, 1, 5]);
    // Week 2: two days read so far, three days left. The row holds while the week is open.
    log.push(chapter(addDays(SUNDAY, 10), 'JHN', 6), chapter(addDays(SUNDAY, 11), 'JHN', 7));
    v = fold(log, { today: addDays(SUNDAY, 11) });
    expect([v.week.kept, v.week.run, v.week.best]).toEqual([false, 1, 1]);
    // Week 2 ends with two days; week 3 begins. The row ends and the best stays.
    v = fold(log, { today: addDays(SUNDAY, 14) });
    expect([v.week.run, v.week.best, v.days]).toEqual([0, 1, 7]);
    expect(weekOf(SUNDAY)).toBe(weekOf(addDays(SUNDAY, 6)));
    expect(weekOf(SUNDAY)).not.toBe(weekOf(addDays(SUNDAY, 7)));
  });
});

describe('floors and limits', () => {
  it('counts a chapter only after one second for every ten words', () => {
    // John 3 has 765 words, so the floor is 76.5 seconds.
    expect(fold([chapter(SUNDAY, 'JHN', 3, { words: 765, secs: 70 })], { today: SUNDAY }).points).toBe(0);
    expect(fold([chapter(SUNDAY, 'JHN', 3, { words: 765, secs: 77 })], { today: SUNDAY }).points).toBe(36);
    expect(fold([chapter(SUNDAY, 'JHN', 3, { words: 765, secs: 5, src: 'listen' })], { today: SUNDAY }).points).toBe(36);
  });
  it('counts a session after a quarter of its stated minutes, and nothing for your own study', () => {
    const s = (spent: number, own = false, bf?: 1) => rec(activityId.session('x', 0), { study: 'x', n: 0, of: 1, depth: 3, minutes: 20, spent, own, bf, at: noon(SUNDAY) });
    expect(fold([s(299)], { today: SUNDAY }).points).toBe(0);
    expect(fold([s(300)], { today: SUNDAY }).points).toBe(75);
    expect(fold([s(900, true)], { today: SUNDAY }).points).toBe(0);
    expect(fold([s(900, true)], { today: SUNDAY }).sessions).toBe(1);
    expect(fold([s(0, false, 1)], { today: SUNDAY }).points).toBe(75);
  });
  it('pays three practice rounds a day, 2 a right answer and 10 at most', () => {
    const r = (n: number, right: number) => rec(activityId.round(SUNDAY, n), { day: SUNDAY, n, game: 'words', right, total: 5, at: noon(SUNDAY) });
    expect(fold([r(1, 5), r(2, 3), r(3, 5), r(4, 5)], { today: SUNDAY }).points).toBe(10 + 6 + 10);
    expect(fold([r(1, 9)], { today: SUNDAY }).points).toBe(10);
    const v = fold([r(1, 5), r(2, 3), r(4, 5)], { today: SUNDAY });
    expect([v.roundsToday, v.lastRoundToday]).toEqual([3, 4]);
    expect(fold([r(1, 5)], { today: addDays(SUNDAY, 1) }).roundsToday).toBe(0);
  });
  it('adds up the content the way the Levels tab does', () => {
    const log: LogRecord[] = [];
    CONTENT.studies.forEach((st) => {
      for (let n = 0; n < st.sessions; n++) log.push(rec(activityId.session(st.id, n), { study: st.id, n, of: st.sessions, depth: st.depth, at: noon(SUNDAY), bf: 1 }));
    });
    expect(fold(log, { today: SUNDAY, content: CONTENT }).points).toBe(11050);
    const words = CONTENT.words.map((w) => rec(activityId.word(w), { word: w, at: noon(SUNDAY) }));
    expect(fold(words, { today: SUNDAY, content: CONTENT }).points).toBe(854);
    const answers = CONTENT.answers.map((a) => rec(activityId.answer(a), { answer: a, at: noon(SUNDAY) }));
    expect(fold(answers, { today: SUNDAY, content: CONTENT }).points).toBe(600);
  });
});

// ---------------------------------------------------------------- one fixture for every seal

function fixtureFor(id: string): LogRecord[] {
  const at = noon(SUNDAY);
  const t = (tool: string) => [rec(activityId.tool(tool), { at })];
  const days = (n: number, extra: Record<string, any> = {}) => Array.from({ length: n }, (_, i) => chapter(addDays(SUNDAY, i), 'PSA', (i % 150) + 1, extra));
  const book = (b: string) => Array.from({ length: BOOK_BY_ID[b].chapters }, (_, i) => chapter(SUNDAY, b, i + 1));
  const marks = (b: string) => Array.from({ length: BOOK_BY_ID[b].chapters }, (_, i) => rec(activityId.mark(b, i + 1), { book: b, ch: i + 1, at }));
  const chapters = (n: number) => {
    const out: LogRecord[] = [];
    for (const b of BOOKS) for (let c = 1; c <= b.chapters && out.length < n; c++) out.push(chapter(SUNDAY, b.id, c));
    return out;
  };
  const study = (sid: string, size: number, depth = 1, own = false) => Array.from({ length: size }, (_, n) => rec(activityId.session(sid, n), { study: sid, n, of: size, depth, own, at, bf: 1 }));
  const hearts = (cards: string[]) => cards.map((c) => rec(activityId.heart(c), { card: c, at }));
  const words = (n: number) => CONTENT.words.slice(0, n).map((w) => rec(activityId.word(w), { word: w, at }));
  const answers = (n: number) => CONTENT.answers.slice(0, n).map((a) => rec(activityId.answer(a), { answer: a, at }));
  const goals = (n: number) => Array.from({ length: n }, (_, i) => goal(addDays(SUNDAY, i)));
  const round = (n: number, game: string, right = 5, day = SUNDAY) => rec(activityId.round(day, n), { day, n, game, right, total: 5, at: noon(day) });
  const num = (s: string) => Number(s.split('-').pop());

  if (id === 'first-chapter') return chapters(1);
  if (id === 'first-highlight') return t('highlight');
  if (id === 'first-note') return t('note');
  if (id === 'place-kept') return t('bookmark');
  if (id === 'old-words') return words(1);
  if (id === 'line-upon-line') return t('related');
  if (id === 'hearing') return [chapter(SUNDAY, 'PSA', 23, { src: 'listen' })];
  if (id === 'for-later') return t('later');
  if (id === 'came-back') return t('followup-done');
  if (id === 'first-session') return study('meet-jesus', 1);
  if (id === 'verse-to-keep') return t('memory-add');
  if (id === 'reason-of-hope') return answers(1);
  if (id === 'plan-to-follow') return t('plan');
  if (id.startsWith('book-')) return marks(id.slice(5));
  if (id.startsWith('col-')) {
    const span: Record<string, [string, string]> = { 'col-law': ['GEN', 'DEU'], 'col-history': ['JOS', 'EST'], 'col-poetry': ['JOB', 'SNG'], 'col-prophets': ['ISA', 'MAL'], 'col-gospels': ['MAT', 'JHN'], 'col-letters': ['ROM', 'JUD'], 'col-ot': ['GEN', 'MAL'], 'col-nt': ['MAT', 'REV'], 'col-bible': ['GEN', 'REV'] };
    const ids = id === 'col-small' ? ['OBA', 'PHM', '2JN', '3JN', 'JUD'] : BOOKS.slice(BOOK_BY_ID[span[id][0]].n - 1, BOOK_BY_ID[span[id][1]].n).map((b) => b.id);
    return ids.flatMap(book);
  }
  if (id.startsWith('chapters-')) return chapters(num(id));
  if (id.startsWith('lm-')) {
    const lm = LANDMARKS.find((l) => l.id === id)!;
    const [b, a, z] = lm.ranges[lm.ranges.length - 1];
    return Array.from({ length: z - a + 1 }, (_, i) => chapter(SUNDAY, b, a + i));
  }
  if (id === 'hid-treasures') return LANDMARKS.flatMap((l) => fixtureFor(l.id));
  if (id.startsWith('sessions-')) return study('a-long-study', num(id), 2);
  if (id.startsWith('study-')) {
    const st = CONTENT.studies.find((s) => `study-${s.id}` === id)!;
    return study(st.id, st.sessions, st.depth);
  }
  if (id.startsWith('shelf-')) {
    const want = id.slice(6);
    return CONTENT.studies.filter((s) => (s.depth <= 1 ? 'first-steps' : s.depth === 2 ? 'growing' : 'deep-waters') === want).flatMap((s) => study(s.id, s.sessions, s.depth));
  }
  if (id.startsWith('depth-')) return study('someone-elses-study', 3, num(id));
  if (id === 'own-study') return t('own-study');
  if (id.startsWith('heart-')) return hearts(Array.from({ length: num(id) }, (_, i) => `card-${i}`));
  if (id.startsWith('set-')) return hearts(CONTENT.memorySets.find((s) => `set-${s.id}` === id)!.refs.map(memoryCardId));
  if (id === 'words-all') return words(427);
  if (id.startsWith('words-')) return words(num(id));
  if (id.startsWith('answers-')) return answers(num(id));
  if (id.startsWith('days-')) return days(num(id));
  if (id.startsWith('weeks-')) return Array.from({ length: num(id) }, (_, w) => Array.from({ length: 5 }, (_, d) => chapter(addDays(SUNDAY, w * 7 + d), 'JHN', 1))).flat();
  if (id.startsWith('goals-')) return goals(num(id));
  if (id === 'early') return days(7, { hr: 5 });
  if (id === 'night') return days(7, { hr: 22 });
  if (id.startsWith('plan-')) return t(`plan-done:${id.slice(5)}`);
  if (id === 'practice-first') return [round(1, 'words', 2)];
  if (id === 'practice-four') return ['words', 'order', 'finish', 'where'].map((g, i) => round(i + 1, g, 1));
  if (id === 'practice-ten') return Array.from({ length: 10 }, (_, i) => round(1, 'order', 5, addDays(SUNDAY, i)));
  if (id === 'one-accord') return [rec(activityId.together('nt-by-easter'), { goal: 'nt-by-easter', name: 'The New Testament by Easter', target: 260, at: noon(SUNDAY) })];
  throw new Error(`No fixture for ${id}`);
}

describe('every seal', () => {
  for (const z of SEALS) {
    it(`${z.id}: ${z.how}`, () => {
      const log = fixtureFor(z.id);
      const today = log.reduce((m, r) => Math.max(m, r.data?.day ?? 0), SUNDAY);
      expect(fold(log, { today, content: CONTENT }).earned.has(z.id)).toBe(true);
      // And nothing at all earns nothing.
      expect(fold([], { today, content: CONTENT }).earned.has(z.id)).toBe(false);
    });
  }
  it('has a plan seal for each reading plan', () => expect(PLAN_SEALS.length).toBe(6));
  it('finds the chapter verse counts', () => expect([chapterVerses('PSA', 119), chapterVerses('PSA', 117), chapterVerses('XXX', 1)]).toEqual([176, 2, 0]));
});
