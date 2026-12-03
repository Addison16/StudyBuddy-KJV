// Practice rounds: how the four games make their questions, and how a round is scored.
// A port of the tested reference in the plan (studybuddy/levels/model/rounds.js). Plain data in, plain data out.
// Every random choice comes from the rand() passed in, so a test can replay any round.
// No question is written by hand or by AI. Each one is cut from content the app already has,
// and the content build runs these same functions over the app's own text.
import { ROUND_QUESTIONS, type PracticeGame } from './game-data';

export const ROUND_CHOICES = 4;
export const ROUND_POINTS_RIGHT = 2;
/** Rounds a day that earn points. */
export const SCORED_ROUNDS = 3;
/** Rounds a day that are written to the log at all. */
export const LOGGED_ROUNDS = 20;
export const ROUND_GAMES: PracticeGame[] = ['words', 'order', 'finish', 'where'];
export const ORDER_KINDS = ['wide', 'wide', 'half', 'half', 'near'] as const;
export type OrderKind = (typeof ORDER_KINDS)[number];
/** A verse shorter than this many words is not used in Finish the verse. */
export const FINISH_MIN_WORDS = 8;
/** A passage longer than this many words is shown by one verse only. */
export const LONG_PASSAGE = 50;

/** A word helper entry: the old word, its plain meaning, and a verse it appears in. */
export type GlossaryEntry = [word: string, meaning: string, ref?: string];
/** A passage in the verse pool, verse by verse. mine marks the person's own memory verses. */
export interface PoolPassage { ref: string; verses: string[]; mine?: boolean }
export interface RoundData { glossary: GlossaryEntry[]; pool: PoolPassage[]; met?: string[] }

export type RoundQuestion =
  | { game: 'words'; word: string; ref?: string; right: string; choices: string[]; answer: number }
  | { game: 'order'; kind: OrderKind; books: number[]; right: number[] }
  | { game: 'finish'; ref: string; stem: string; right: string; choices: string[]; answer: number }
  | { game: 'where'; text: string; right: string; choices: string[]; answer: number };

// ---------------------------------------------------------------- small tools

/** A small seeded generator (mulberry32). rand() returns a number from 0 up to, not including, 1. */
export function roundRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function shuffle<T>(list: readonly T[], rand: () => number): T[] {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    const t = a[i];
    a[i] = a[j];
    a[j] = t;
  }
  return a;
}
function sample<T>(list: readonly T[], n: number, rand: () => number): T[] {
  return shuffle(list, rand).slice(0, n);
}
function range(a: number, z: number): number[] {
  const out: number[] = [];
  for (let i = a; i <= z; i++) out.push(i);
  return out;
}
const byNumber = (a: number, b: number) => a - b;

/** Lower case, letters and digits only, single spaces. The content build compares quotes the same way. */
const normCache = new Map<string, string>();
export function normText(s: string): string {
  let n = normCache.get(s);
  if (n === undefined) {
    n = s.toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
    normCache.set(s, n);
  }
  return n;
}
/** One line of plain text. Some copies of the text carry a paragraph mark, which is dropped. */
export function cleanText(s: string): string {
  return s.replace(/¶/g, ' ').replace(/\s+/g, ' ').trim();
}
export function textWords(s: string): string[] {
  return cleanText(s).split(' ');
}

/** Put the right answer among the others. */
function mix(right: string, others: string[], rand: () => number) {
  const choices = shuffle([right, ...others], rand);
  return { choices, answer: choices.indexOf(right) };
}

// ---------------------------------------------------------------- Word match
// The question is an old word. The choices are four plain meanings from the word helper.

const STOP = new Set(('with from that this into your their them they have been being were will when what which also very more most some such than then ' +
  'over upon used word someone something another other made make give given kind like away down about often here there').split(' '));
const keyCache = new Map<string, Set<string>>();
/** The words of a meaning that carry it, cut to four letters so "humble" and "humbled" count as one. */
function keys(meaning: string): Set<string> {
  let out = keyCache.get(meaning);
  if (!out) {
    out = new Set();
    for (const w of normText(meaning).split(' ')) if (w.length >= 4 && !STOP.has(w)) out.add(w.slice(0, 4));
    keyCache.set(meaning, out);
  }
  return out;
}
/** to: "to hate or detest". a: "a dwelling place". x: anything else. A choice of another shape would give the answer away. */
export function meaningShape(meaning: string): 'to' | 'a' | 'x' {
  if (/^to /.test(meaning) && !/^to (where|what|which|whom|this|that|the|a|an|you|here|there)\b/.test(meaning)) return 'to';
  return /^(a|an|the) /.test(meaning) ? 'a' : 'x';
}
/** The ending of the old word itself: -eth verbs, -ed, -ing, -ly, plurals. Words of one form make fairer choices for each other. */
export function wordForm(word: string): string {
  if (/eth$/.test(word) && word.length > 5) return 'eth';
  if (/ed$/.test(word) && word.length > 4) return 'ed';
  if (/ing$/.test(word) && word.length > 5) return 'ing';
  if (/ly$/.test(word) && word.length > 4) return 'ly';
  if (/[^su]s$/.test(word) && word.length > 4) return 's';
  return '';
}
/** True when entry b would be an unfair wrong choice for entry a: the same word family, or a meaning too close. */
export function tooClose(a: GlossaryEntry, b: GlossaryEntry): boolean {
  const wa = a[0], wb = b[0];
  if (normText(a[1]) === normText(b[1])) return true;
  if (wa.indexOf(wb) === 0 || wb.indexOf(wa) === 0) return true; // abase and abased, afore and aforetime
  if (wa.length >= 5 && wb.length >= 5 && wa.slice(0, 5) === wb.slice(0, 5)) return true;
  const na = ` ${normText(a[1])} `, nb = ` ${normText(b[1])} `;
  if (na.includes(` ${wb} `) || nb.includes(` ${wa} `)) return true; // "anathema: accursed" beside the word accursed
  const ka = keys(a[1]), kb = keys(b[1]);
  for (const k of ka) if (kb.has(k)) return true;
  return false;
}
/** Every entry that may stand beside entry i as a wrong choice, nearest in length first. */
export function wordCandidates(glossary: GlossaryEntry[], i: number): { twin: number[]; same: number[]; rest: number[] } {
  const a = glossary[i], want = meaningShape(a[1]), f = wordForm(a[0]);
  const twin: number[] = [], same: number[] = [], rest: number[] = [];
  glossary.forEach((b, j) => {
    if (j === i || tooClose(a, b)) return;
    if (meaningShape(b[1]) !== want) rest.push(j);
    else if (f && wordForm(b[0]) === f) twin.push(j);
    else same.push(j);
  });
  const near = (x: number, y: number) => Math.abs(glossary[x][1].length - a[1].length) - Math.abs(glossary[y][1].length - a[1].length) || x - y;
  twin.sort(near);
  same.sort(near);
  rest.sort(near);
  // twin: the same shape of meaning and the same form of word. same: the same shape only. rest: everything else that is fair.
  return { twin, same: twin.concat(same), rest };
}
export function wordQuestion(glossary: GlossaryEntry[], i: number, rand: () => number): RoundQuestion | null {
  const a = glossary[i], c = wordCandidates(glossary, i);
  // Draw from the twelve nearest in length that have the same shape. Fill from the rest only if the shape is rare.
  let from = c.same.slice(0, 12);
  if (from.length < ROUND_CHOICES - 1) from = from.concat(c.rest.slice(0, 12 - from.length));
  const others: number[] = [];
  const seen = new Set([normText(a[1])]);
  for (const j of shuffle(from, rand)) {
    const m = glossary[j][1];
    if (others.length < ROUND_CHOICES - 1 && !seen.has(normText(m)) && !others.some((k) => tooClose(glossary[k], glossary[j]))) {
      seen.add(normText(m));
      others.push(j);
    }
  }
  if (others.length < ROUND_CHOICES - 1) return null;
  const m = mix(a[1], others.map((j) => glossary[j][1]), rand);
  return { game: 'words', word: a[0], ref: a[2], right: a[1], choices: m.choices, answer: m.answer };
}

// ---------------------------------------------------------------- Books in order
// The question is four books, by number. The answer is the same four in Bible order.
// A round goes from easy to hard: two questions far apart, two inside one testament, one among neighbours.

const OT = 39, ALL = 66;
export function orderQuestion(kind: OrderKind, rand: () => number): RoundQuestion {
  let set: number[];
  let tries = 0;
  for (;;) {
    if (kind === 'wide') {
      set = sample(range(1, ALL), 4, rand).sort(byNumber);
      if (set[1] - set[0] >= 8 && set[2] - set[1] >= 8 && set[3] - set[2] >= 8) break;
    } else if (kind === 'half') {
      set = (rand() < OT / ALL ? sample(range(1, OT), 4, rand) : sample(range(OT + 1, ALL), 4, rand)).sort(byNumber);
      if (set[3] - set[0] >= 6) break; // not all inside one short run
    } else {
      const s = 1 + Math.floor(rand() * (ALL - 5));
      set = sample(range(s, s + 5), 4, rand).sort(byNumber);
      break;
    }
    if (++tries > 500) throw new Error(`no set of books for ${kind}`);
  }
  let shown = set;
  for (let i = 0; i < 20 && shown.join() === set.join(); i++) shown = shuffle(set, rand); // never shown already in order
  return { game: 'order', kind, books: shown, right: set };
}

// ---------------------------------------------------------------- Finish the verse
// The question is a verse with its last words left out. The choices are four endings.

/** The text a question shows for a passage: the whole passage, or only its last verse when the passage is long. */
export function shownText(verses: string[]): string {
  const all = verses.join(' ');
  return textWords(all).length > LONG_PASSAGE ? verses[verses.length - 1] : all;
}
const JOINING = new Set('the a an of to in on for and but or nor with by from unto upon my thy his her our your their thine mine this that these those'.split(' '));
/**
 * Cut a verse into the part shown and the ending to recall.
 * The cut falls at a comma, colon, semicolon, full stop or question mark, and leaves an ending of three to eight words.
 * When several places fit, the one whose ending is nearest five words wins. When none fits, the last third of the verse is the ending,
 * moved back a word or two so that it does not start just after "the", "of" or another small joining word.
 */
export function cutVerse(text: string): { stem: string; ending: string } | null {
  const w = textWords(text), n = w.length;
  let best = -1;
  if (n < FINISH_MIN_WORDS) return null;
  for (let i = 4; i <= n - 3; i++) {
    const len = n - i;
    if (len > 8 || !/[,;:.?!]$/.test(w[i - 1])) continue;
    if (best < 0 || Math.abs(len - 5) < Math.abs(n - best - 5)) best = i;
  }
  if (best < 0) {
    best = n - Math.max(3, Math.min(6, Math.round(n / 3)));
    // Do not leave a small joining word hanging at the end of the part shown: "upon the name of the ____" becomes "upon the name ____".
    while (best > 4 && n - best < 8 && JOINING.has(w[best - 1].toLowerCase())) best--;
  }
  return { stem: w.slice(0, best).join(' '), ending: w.slice(best).join(' ') };
}
export interface FinishCut { ref: string; stem: string; ending: string; n: number }
/** The passages that can be cut, each with its stem and ending. */
export function finishPool(pool: PoolPassage[]): FinishCut[] {
  const out: FinishCut[] = [];
  for (const p of pool) {
    const c = cutVerse(shownText(p.verses));
    if (c) out.push({ ref: p.ref, stem: c.stem, ending: c.ending, n: textWords(c.ending).length });
  }
  return out;
}
export function finishQuestion(cut: FinishCut[], i: number, rand: () => number): RoundQuestion | null {
  const a = cut[i];
  const seen = new Set([normText(a.ending)]);
  const others: string[] = [];
  // Wrong endings come from other verses, nearest in length first, so no choice stands out by its size.
  const from = cut
    .filter((b, j) => j !== i && normText(b.ending) !== normText(a.ending))
    .sort((x, y) => Math.abs(x.n - a.n) - Math.abs(y.n - a.n) || (x.ref < y.ref ? -1 : 1))
    .slice(0, 10);
  for (const b of shuffle(from, rand)) {
    if (others.length < ROUND_CHOICES - 1 && !seen.has(normText(b.ending))) {
      seen.add(normText(b.ending));
      others.push(b.ending);
    }
  }
  if (others.length < ROUND_CHOICES - 1) return null;
  const m = mix(a.ending, others, rand);
  return { game: 'finish', ref: a.ref, stem: a.stem, right: a.ending, choices: m.choices, answer: m.answer };
}

// ---------------------------------------------------------------- Where is it found
// The question is a verse. The choices are four references.

export function chapterOfRef(ref: string): string {
  return ref.replace(/:.*$/, '');
}
/** The text shown: the whole passage, or its first verse and three dots when the passage is long. */
export function whereText(verses: string[]): string {
  const all = cleanText(verses.join(' '));
  return textWords(all).length > LONG_PASSAGE ? `${cleanText(verses[0])} ...` : all;
}
export function whereQuestion(pool: PoolPassage[], i: number, rand: () => number): RoundQuestion | null {
  const a = pool[i];
  const used = new Set([chapterOfRef(a.ref)]);
  const others: string[] = [];
  // No two choices come from one chapter, so nobody has to tell Psalm 23:2 from Psalm 23:3.
  for (const b of shuffle(pool, rand)) {
    const ch = chapterOfRef(b.ref);
    if (others.length < ROUND_CHOICES - 1 && !used.has(ch)) {
      used.add(ch);
      others.push(b.ref);
    }
  }
  if (others.length < ROUND_CHOICES - 1) return null;
  const m = mix(a.ref, others, rand);
  return { game: 'where', text: whereText(a.verses), right: a.ref, choices: m.choices, answer: m.answer };
}

// ---------------------------------------------------------------- a round

/** Up to three of the five come from the person's own list (words met, or their memory verses). The rest come from everything. */
function choose(all: number[], mine: number[], rand: () => number): number[] {
  const own = sample(mine.filter((i) => all.includes(i)), 3, rand);
  const rest = sample(all.filter((i) => !own.includes(i)), ROUND_QUESTIONS - own.length, rand);
  return shuffle(own.concat(rest), rand);
}
/**
 * Five questions for one game. pool holds the built-in memory sets, the verses of the day and the person's own memory verses (mine: true).
 * Returns fewer than five only if the lists are too small.
 */
export function makeRound(game: PracticeGame, data: RoundData, rand: () => number): RoundQuestion[] {
  const out: RoundQuestion[] = [];
  const keep = (q: RoundQuestion | null) => q && out.push(q);
  if (game === 'order') return ORDER_KINDS.map((k) => orderQuestion(k, rand));
  if (game === 'words') {
    const met = new Set(data.met ?? []);
    const all = range(0, data.glossary.length - 1);
    for (const i of choose(all, all.filter((i) => met.has(data.glossary[i][0])), rand)) keep(wordQuestion(data.glossary, i, rand));
    return out;
  }
  if (game === 'finish') {
    const cut = finishPool(data.pool);
    const mine = new Set(data.pool.filter((p) => p.mine).map((p) => p.ref));
    const all = range(0, cut.length - 1);
    for (const i of choose(all, all.filter((i) => mine.has(cut[i].ref)), rand)) keep(finishQuestion(cut, i, rand));
    return out;
  }
  if (game === 'where') {
    const all = range(0, data.pool.length - 1);
    for (const i of choose(all, all.filter((i) => data.pool[i].mine), rand)) keep(whereQuestion(data.pool, i, rand));
    return out;
  }
  throw new Error(`unknown game ${game as string}`);
}

/** Is this answer right? For Books in order the answer is the four books, by number, as the person placed them. */
export function isRoundRight(q: RoundQuestion, given: number | number[]): boolean {
  if (q.game === 'order') return Array.isArray(given) && given.join() === q.right.join();
  return given === q.answer;
}

// ---------------------------------------------------------------- scoring and the log

/** Points for one finished round: two for each right answer. Five right is ten points. */
export function roundPoints(right: number): number {
  return Math.min(ROUND_QUESTIONS, Math.max(0, right)) * ROUND_POINTS_RIGHT;
}
/**
 * The number of the next finished round of a day, or null when the day already has twenty.
 * taken: the ids of round records this device already holds. The id is p:<day>:<number>.
 */
export function nextRoundNumber(day: number, taken: Iterable<string>): number | null {
  const ids = new Set(taken);
  let n = 1;
  while (ids.has(`p:${day}:${n}`)) n++;
  return n > LOGGED_ROUNDS ? null : n;
}
