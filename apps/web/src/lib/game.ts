// The game on this device: it writes the reading log, folds it into points, levels and seals,
// and queues the cards that celebrate what this device just earned.
// The log keeps running when a person turns the game off, because it also ticks plan days and marks chapters read.
import { useSyncExternalStore } from 'react';
import {
  SEAL, activityId, addDays, bookByNumber, chapterVerses, dayOf, fold, hourOf, parseRef, vBook, vChapter, vVerse,
  type GameContent, type GameView, type LogRecord, type StageDef,
} from '@sb/shared';
import { loadContent, type Content } from './library';
import { allRecords, deleteRecord, getRecord, patchRecord, putRecordIfNew } from './sync';

export type GameMode = 'on' | 'quiet' | 'off';
export interface GamePrefs {
  mode: GameMode;
  /** The question after the first chapter has been answered. */
  asked: boolean;
  /** The daily goal in chapters, 0 for none. */
  goal: number;
  /** Clear my reading history: anything older is ignored. */
  clearedAt?: number;
  /** The one-time backfill from what a person did before the game existed. */
  backfilledAt?: number;
  /** Joined the group page. */
  joined?: boolean;
}
export const GAME_DEFAULTS: GamePrefs = { mode: 'on', asked: false, goal: 1 };

export function gamePrefsOf(data: Partial<GamePrefs> | null | undefined): GamePrefs {
  return { ...GAME_DEFAULTS, ...(data ?? {}) };
}

export function todayNum(now = Date.now()): number {
  return dayOf(now);
}

/** What fold needs from the built-in content. */
export function gameContentOf(c: Content | null | undefined): GameContent | undefined {
  if (!c) return undefined;
  return {
    studies: c.studies.map((s) => ({ id: s.id, depth: s.depth, sessions: s.sessions.length })),
    memorySets: c.memorySets.map((s) => ({ id: s.id, refs: s.refs })),
    answers: c.answers.filter((a) => (a.origin ?? 'builtin') === 'builtin').map((a) => a.id),
    words: c.glossary.map((g) => g.word),
  };
}

// ---------------------------------------------------------------- one thing at a time

let chain: Promise<unknown> = Promise.resolve();
/** Writes to the log run one after another, so a reconcile never lands in the middle of an act. */
export function serial<T>(f: () => Promise<T>): Promise<T> {
  const p = chain.then(f, f);
  chain = p.catch(() => undefined);
  return p;
}

async function snapshot() {
  const [records, awards, prefsData, content] = await Promise.all([
    allRecords('activity'),
    allRecords<{ at: number }>('awards'),
    getRecord<Partial<GamePrefs>>('prefs', 'game'),
    loadContent().catch(() => null),
  ]);
  const prefs = gamePrefsOf(prefsData);
  const gc = gameContentOf(content);
  const awarded = new Map(awards.filter((a) => !prefs.clearedAt || a.data.at >= prefs.clearedAt).map((a) => [a.id, a.data.at]));
  const today = todayNum();
  const view = fold(records as LogRecord[], { today, clearedAt: prefs.clearedAt, goal: prefs.goal, content: gc });
  return { records, awarded, prefs, content, gc, today, view };
}

// ---------------------------------------------------------------- logging

export interface Act { id: string; data: Record<string, any> }

export interface GameEvent {
  before: GameView;
  after: GameView;
  /** Points this act added, with the daily goal counted apart. */
  gained: number;
  goalMet: boolean;
  seals: string[];
  /** The ids written by this act. */
  ids: string[];
}

/** The fields every record carries: when it happened, and the local day. */
export function stamp(now = Date.now()) {
  return { at: now, day: dayOf(now) };
}

/**
 * Write acts to the log. Only new ids are written; the same act twice adds nothing.
 * Returns what changed, or null when nothing was new. Cards are queued unless celebrate is false.
 */
export function logActs(acts: Act[], opts: { celebrate?: boolean } = {}): Promise<GameEvent | null> {
  return serial(async () => {
    const snap = await snapshot();
    const ids: string[] = [];
    for (const a of acts) if (await putRecordIfNew('activity', a.id, a.data)) ids.push(a.id);
    if (!ids.length) return null;
    let goalMet = false;
    let mid = await snapshot();
    // The daily goal: met once a day, when today's chapters reach it.
    if (mid.prefs.goal > 0 && mid.view.todayChapters >= mid.prefs.goal && !mid.records.some((r) => r.id === activityId.goal(mid.today))) {
      goalMet = await putRecordIfNew('activity', activityId.goal(mid.today), { ...stamp(), goal: mid.prefs.goal });
    }
    if (acts.some((a) => a.id[0] === 'c' || a.id[0] === 'r') && mid.content) await tickPlans(mid.content, mid.records);
    mid = await snapshot();
    const after = mid.view;
    const before = snap.view;
    const seals = [...after.earned].filter((id) => !before.earned.has(id) && !snap.awarded.has(id));
    await giveAwards(seals);
    const gained = after.points - before.points - (goalMet ? 10 : 0);
    const event: GameEvent = { before, after, gained, goalMet, seals, ids };
    const on = mid.prefs.mode === 'on' && serverOn();
    if (opts.celebrate !== false && on) queueCards(event);
    emitLogged(event);
    return event;
  });
}

async function giveAwards(ids: string[]) {
  const at = Date.now();
  for (const id of ids) await putRecordIfNew('awards', id, { seal: id, tier: SEAL[id]?.tier ?? 0, at });
}

// Things already logged in this visit, so autosaves and repeat taps do not read the whole log again.
const loggedOnce = new Set<string>();

/** The first use of a tool. Earns a First steps seal once. */
export function logFirst(tool: string) {
  const id = activityId.tool(tool);
  if (loggedOnce.has(id)) return Promise.resolve(null);
  loggedOnce.add(id);
  return logActs([{ id, data: { at: Date.now() } }]);
}

/** Old words met in the word helper: 2 points each, once a word. */
export function logWords(words: string[]) {
  const ids = words.map((w) => activityId.word(w)).filter((id) => !loggedOnce.has(id));
  if (!ids.length) return Promise.resolve(null);
  ids.forEach((id) => loggedOnce.add(id));
  const at = Date.now();
  return logActs(ids.map((id) => ({ id, data: { word: id.slice(2), at } })));
}

/** A chapter read, heard or read in a session. */
export function chapterAct(book: string, ch: number, src: 'read' | 'listen' | 'session', extra: { secs?: number; words?: number } = {}): Act {
  const now = Date.now();
  const day = dayOf(now);
  return { id: activityId.chapter(day, book, ch), data: { day, book, ch, src, at: now, hr: hourOf(now), ...extra } };
}

/** Whole chapters inside a passage reference, such as "John 3" or "Romans 5:1-21". */
export function wholeChapters(ref: string): [string, number][] {
  const p = parseRef(ref);
  if (!p || vBook(p.end) !== vBook(p.start)) return [];
  const book = bookByNumber(vBook(p.start));
  if (!book) return [];
  const out: [string, number][] = [];
  const from = vChapter(p.start), to = vChapter(p.end);
  for (let c = from; c <= to; c++) {
    const startsAt = c === from ? vVerse(p.start) : 1;
    const endsAt = c === to ? vVerse(p.end) : 999;
    if (startsAt <= 1 && endsAt >= chapterVerses(book.id, c)) out.push([book.id, c]);
  }
  return out;
}

/** Plans tick themselves: a plan day is done when all its chapters are read on or after the day the plan started. */
async function tickPlans(content: Content, records: { id: string; data: any }[]) {
  const plans = await allRecords<{ start: string; done: number[]; skipped?: number[] }>('plans');
  for (const p of plans) {
    const plan = content.plans.find((x) => x.id === p.id);
    if (!plan || !p.data.start) continue;
    // The start is written as a UTC date, so a day of slack keeps an evening start from missing that evening's reading.
    const startDay = addDays(Number(p.data.start.replace(/-/g, '')), -1);
    const read = new Set<string>();
    for (const r of records) {
      const d = r.data;
      if (r.id[0] === 'c' && d.day >= startDay) read.add(`${d.book}:${d.ch}`);
      if (r.id[0] === 'r' && dayOf(d.at) >= startDay) read.add(`${d.book}:${d.ch}`);
    }
    const done = new Set(p.data.done ?? []);
    let changed = false;
    plan.days.forEach((refs, i) => {
      if (done.has(i) || p.data.skipped?.includes(i)) return;
      const ok = refs.every((ref) => {
        const pr = parseRef(ref);
        if (!pr) return false;
        const b = bookByNumber(vBook(pr.start));
        return !!b && read.has(`${b.id}:${vChapter(pr.start)}`);
      });
      if (ok) {
        done.add(i);
        changed = true;
      }
    });
    if (changed) await patchRecord('plans', p.id, { done: [...done].sort((a, b) => a - b) });
    if (done.size >= plan.days.length) await putRecordIfNew('activity', activityId.planDone(p.id), { at: Date.now() });
  }
}

/** A plan ticked by hand: when its last day is done, it earns its seal. */
export function planTicked(planId: string, doneCount: number, days: number) {
  if (doneCount >= days) return logActs([{ id: activityId.planDone(planId), data: { at: Date.now() } }]);
  return Promise.resolve(null);
}

// ---------------------------------------------------------------- keeping the log whole

/**
 * Work that follows sync rather than a tap: seals earned from records that arrived from another device,
 * and today's goal when two devices together met it. Nothing here celebrates.
 */
export function reconcile(): Promise<void> {
  return serial(async () => {
    const snap = await snapshot();
    if (snap.prefs.goal > 0 && snap.view.todayChapters >= snap.prefs.goal && !snap.records.some((r) => r.id === activityId.goal(snap.today))) {
      await putRecordIfNew('activity', activityId.goal(snap.today), { ...stamp(), goal: snap.prefs.goal });
    }
    const missing = [...snap.view.earned].filter((id) => !snap.awarded.has(id));
    await giveAwards(missing);
  });
}

/**
 * The one-time backfill: starting records from what a person already did before the game existed.
 * Sessions finished in built-in studies, verses already on the 30-day step, answers already practiced,
 * and the first use of each tool. Past chapter reading cannot be recovered; people can mark books by hand.
 * Safe to run twice: every id is fixed.
 */
export function backfill(): Promise<void> {
  return serial(async () => {
    const prefsData = await getRecord<Partial<GamePrefs>>('prefs', 'game');
    if (prefsData?.backfilledAt) return;
    const content = await loadContent().catch(() => null);
    if (!content) return;
    const acts: Act[] = [];
    const t = (tool: string, at: number) => acts.push({ id: activityId.tool(tool), data: { at, bf: 1 } });
    const progress = await allRecords<{ done: number[]; at?: number }>('progress');
    for (const p of progress) {
      const st = content.studies.find((s) => s.id === p.id);
      if (!st) continue; // a study someone wrote: its depth and author are not on this device
      for (const n of p.data.done ?? []) {
        acts.push({ id: activityId.session(st.id, n), data: { study: st.id, n, of: st.sessions.length, depth: st.depth, minutes: st.sessions[n]?.minutes ?? st.minutes, own: false, at: p.data.at ?? Date.now(), bf: 1 } });
      }
    }
    const memory = await allRecords<{ ref: string; box: number; added?: number }>('memory');
    for (const m of memory) {
      if (m.data.box >= 5) acts.push({ id: activityId.heart(m.id), data: { card: m.id, ref: m.data.ref, at: m.updatedAt, bf: 1 } });
    }
    if (memory.length) t('memory-add', Math.min(...memory.map((m) => m.data.added ?? m.updatedAt)));
    const practiced = await allRecords<{ at: number }>('practice');
    for (const a of practiced) acts.push({ id: activityId.answer(a.id), data: { answer: a.id, at: a.data.at ?? a.updatedAt, bf: 1 } });
    const first = async (collection: 'highlights' | 'notes' | 'bookmarks' | 'followups' | 'plans', tool: string, filter: (d: any) => boolean = () => true) => {
      const list = (await allRecords(collection)).filter((r) => filter(r.data));
      if (list.length) t(tool, Math.min(...list.map((r) => r.updatedAt)));
      return list;
    };
    await first('highlights', 'highlight');
    await first('notes', 'note');
    await first('bookmarks', 'bookmark', (d) => !!d.v);
    await first('followups', 'later');
    await first('followups', 'followup-done', (d) => !!d.done);
    const plans = await first('plans', 'plan');
    for (const p of plans) {
      const plan = content.plans.find((x) => x.id === p.id);
      if (plan && (p.data as { done?: number[] }).done?.length === plan.days.length) acts.push({ id: activityId.planDone(p.id), data: { at: p.updatedAt, bf: 1 } });
    }
    for (const a of acts) await putRecordIfNew('activity', a.id, a.data);
    await patchRecord('prefs', 'game', { backfilledAt: Date.now() });
  });
}

/** Clear my reading history: the log, the points and the seals. Older records that arrive later are ignored. */
export async function clearHistory() {
  const now = Date.now();
  loggedOnce.clear();
  await patchRecord('prefs', 'game', { clearedAt: now });
  for (const r of await allRecords('activity')) await deleteRecord('activity', r.id);
  for (const r of await allRecords('awards')) await deleteRecord('awards', r.id);
}

export async function setGamePrefs(patch: Partial<GamePrefs>) {
  await patchRecord('prefs', 'game', patch);
}

// ---------------------------------------------------------------- the server's switch

let serverLevels = true;
export function setServerLevels(on: boolean | undefined) {
  serverLevels = on !== false;
}
export function serverOn() {
  return serverLevels;
}

// ---------------------------------------------------------------- cards

export type Card =
  | { kind: 'level'; id: number; from: number; to: number; stage: StageDef | null; progress: number; books: number; ready: boolean }
  | { kind: 'seals'; id: number; seals: string[]; ready: boolean };

let cards: Card[] = [];
let held = 0;
let nextCard = 1;
const cardSubs = new Set<() => void>();
const emitCards = () => cardSubs.forEach((f) => f());

function queueCards(e: GameEvent) {
  const ready = held === 0;
  if (e.after.level > e.before.level) {
    cards = [...cards, {
      kind: 'level', id: nextCard++, from: e.before.level, to: e.after.level,
      stage: e.after.stage.id !== e.before.stage.id ? e.after.stage : null, progress: e.after.progress, books: e.after.books, ready,
    }];
  }
  if (e.seals.length) {
    // Seals earned at once share one card.
    const waiting = cards.find((c): c is Extract<Card, { kind: 'seals' }> => c.kind === 'seals' && !c.ready);
    if (waiting) cards = cards.map((c) => (c === waiting ? { ...waiting, seals: [...waiting.seals, ...e.seals] } : c));
    else cards = [...cards, { kind: 'seals', id: nextCard++, seals: e.seals, ready }];
  }
  emitCards();
}

/**
 * Scripture is never interrupted: while a chapter is open, cards wait. Returns the release, which lets them show
 * once nothing else holds them. Going on to the next chapter takes its new hold in the same moment the old one is
 * released, so the release waits a tick and the cards wait on.
 */
export function holdCards(): () => void {
  held++;
  let done = false;
  return () => {
    if (done) return;
    done = true;
    held = Math.max(0, held - 1);
    setTimeout(() => {
      if (held > 0 || cards.every((c) => c.ready)) return;
      cards = cards.map((c) => (c.ready ? c : { ...c, ready: true }));
      emitCards();
    }, 0);
  };
}
export function dismissCard(id: number) {
  cards = cards.filter((c) => c.id !== id);
  emitCards();
}
export function clearCards() {
  cards = [];
  emitCards();
}
/** On sign-out: nothing of one person's game stays in memory for the next. */
export function resetGame() {
  loggedOnce.clear();
  clearCards();
}
export function useCards(): Card[] {
  return useSyncExternalStore((f) => (cardSubs.add(f), () => cardSubs.delete(f)), () => cards);
}

// Anyone who wants to know an act was logged, such as the reader's line after a chapter.
const loggedSubs = new Set<(e: GameEvent) => void>();
function emitLogged(e: GameEvent) {
  loggedSubs.forEach((f) => f(e));
}
export function onLogged(f: (e: GameEvent) => void) {
  loggedSubs.add(f);
  return () => void loggedSubs.delete(f);
}
