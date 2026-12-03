// Practice rounds: four small games of five questions, built only from what is already in the app.
// No question is written by hand or by AI. The content build runs these same builders over every verse
// in the bank and checks each answer against the KJV text.
import { BOOKS, type Book } from './books';
import { ROUND_QUESTIONS, type PracticeGame } from './game-data';

/** A verse in the practice bank: its reference and its KJV text. */
export interface PracticeVerse { ref: string; text: string }
export interface GlossaryWord { word: string; meaning: string; ref?: string }

export interface Question {
  game: PracticeGame;
  /** The word, the verse with its ending missing, or the verse to place. */
  prompt: string;
  /** Four choices. For Books in order, the books to put in order, shuffled. */
  options: string[];
  /** The right choice. For Books in order, the options' indexes in Bible order. */
  answer: number[];
  /** The verse to show with the answer. */
  ref?: string;
  verse?: string;
}

// ---------------------------------------------------------------- seeded shuffling

/** A small seeded random source, so a round can be rebuilt and tests are repeatable. */
export function seededRandom(seed: string): () => number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffle<T>(list: readonly T[], rand: () => number): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const same = (a: string, b: string) => plainOf(a) === plainOf(b);
function plainOf(s: string) {
  return s.toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
}

/** Put the right choice among three others at a random place. */
function choices(right: string, wrong: string[], rand: () => number): { options: string[]; answer: number[] } {
  const options = shuffle([right, ...wrong.slice(0, 3)], rand);
  return { options, answer: [options.indexOf(right)] };
}

/** Three wrong choices from a pool: none the same as the right one, and none the same as each other. */
function pickWrong(right: string, pool: string[], rand: () => number): string[] {
  const out: string[] = [];
  for (const p of shuffle(pool, rand)) {
    if (out.length === 3) break;
    if (!p || same(p, right) || out.some((o) => same(o, p))) continue;
    out.push(p);
  }
  return out;
}

// ---------------------------------------------------------------- Word match

export function wordQuestions(glossary: GlossaryWord[], rand: () => number, n = ROUND_QUESTIONS): Question[] {
  const meanings = glossary.map((g) => g.meaning);
  return shuffle(glossary, rand).slice(0, n).map((g) => ({
    game: 'words',
    prompt: g.word,
    ...choices(g.meaning, pickWrong(g.meaning, meanings, rand), rand),
    ref: g.ref,
  }));
}

// ---------------------------------------------------------------- Books in order

/** Four books from a stretch of twelve, so the order is learnable rather than a guess across the whole Bible. */
export function orderQuestions(rand: () => number, n = ROUND_QUESTIONS, books: readonly Book[] = BOOKS): Question[] {
  const out: Question[] = [];
  for (let q = 0; q < n; q++) {
    const start = Math.floor(rand() * (books.length - 12));
    const picked = shuffle(books.slice(start, start + 12), rand).slice(0, 4);
    const options = picked.map((b) => b.name);
    const answer = [...picked].sort((a, b) => a.n - b.n).map((b) => picked.indexOf(b));
    out.push({ game: 'order', prompt: 'Put these books in Bible order.', options, answer });
  }
  return out;
}

// ---------------------------------------------------------------- Finish the verse

/** The words of a verse, with the ending split off: three to five words, never the whole verse. */
export function splitEnding(text: string, rand: () => number = () => 0.5): { start: string; ending: string; words: number } | null {
  const words = text.trim().split(/\s+/);
  if (words.length < 7) return null;
  const k = 3 + Math.floor(rand() * 3);
  return { start: words.slice(0, -k).join(' '), ending: words.slice(-k).join(' '), words: k };
}

/** An ending as a choice, without the closing stop, so punctuation gives nothing away. */
export const bare = (s: string) => s.replace(/[.,;:!?]+$/, '');

export function finishQuestions(bank: PracticeVerse[], rand: () => number, n = ROUND_QUESTIONS): Question[] {
  const out: Question[] = [];
  for (const v of shuffle(bank, rand)) {
    if (out.length === n) break;
    const cut = splitEnding(v.text, rand);
    if (!cut) continue;
    const pool = bank.filter((o) => o.ref !== v.ref).map((o) => {
      const w = o.text.trim().split(/\s+/);
      return w.length >= cut.words + 3 ? bare(w.slice(-cut.words).join(' ')) : '';
    });
    const wrong = pickWrong(bare(cut.ending), pool, rand);
    if (wrong.length < 3) continue;
    out.push({ game: 'finish', prompt: `${cut.start} …`, ...choices(bare(cut.ending), wrong, rand), ref: v.ref, verse: v.text });
  }
  return out;
}

// ---------------------------------------------------------------- Where is it found

export function whereQuestions(bank: PracticeVerse[], rand: () => number, n = ROUND_QUESTIONS): Question[] {
  const out: Question[] = [];
  for (const v of shuffle(bank, rand)) {
    if (out.length === n) break;
    const pool = bank.filter((o) => !same(o.text, v.text)).map((o) => o.ref);
    const wrong = pickWrong(v.ref, pool, rand);
    if (wrong.length < 3) continue;
    out.push({ game: 'where', prompt: v.text, ...choices(v.ref, wrong, rand), ref: v.ref, verse: v.text });
  }
  return out;
}

// ---------------------------------------------------------------- a round

export function buildRound(game: PracticeGame, from: { glossary: GlossaryWord[]; bank: PracticeVerse[] }, seed: string): Question[] {
  const rand = seededRandom(seed);
  switch (game) {
    case 'words': return wordQuestions(from.glossary, rand);
    case 'order': return orderQuestions(rand);
    case 'finish': return finishQuestions(from.bank, rand);
    case 'where': return whereQuestions(from.bank, rand);
  }
}

/** Whether a reply is right. For Books in order the reply is the options' indexes in the order tapped. */
export function isRight(q: Question, reply: number[]): boolean {
  return reply.length === q.answer.length && reply.every((x, i) => x === q.answer[i]);
}

/** Merge verse lists by reference, keeping the first text for each. */
export function mergeBank(...lists: PracticeVerse[][]): PracticeVerse[] {
  const seen = new Set<string>();
  const out: PracticeVerse[] = [];
  for (const l of lists) for (const v of l) {
    if (!v.text || seen.has(v.ref)) continue;
    seen.add(v.ref);
    out.push(v);
  }
  return out;
}
