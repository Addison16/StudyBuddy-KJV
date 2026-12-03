// The practice round rules, checked against the app's real lists. A port of the plan's test-rounds.js.
// The fixture holds the word helper, the memory sets, the verses of the day and the 63 passages with their KJV text.
import { describe, expect, it } from 'vitest';
import data from './fixtures/rounds-data.json';
import { BOOKS } from './books';
import { activityId, fold, type LogRecord } from './game';
import {
  ROUND_GAMES, chapterOfRef, cleanText, cutVerse, finishPool, finishQuestion, isRoundRight, makeRound, meaningShape, nextRoundNumber, normText,
  orderQuestion, roundPoints, roundRng, shownText, textWords, tooClose, whereQuestion, whereText, wordCandidates, wordQuestion,
  type GlossaryEntry, type PoolPassage, type RoundQuestion,
} from './rounds';

const G = data.GLOSSARY as GlossaryEntry[];
const PASSAGES = data.PASSAGES as Record<string, string[]>;
const pool: PoolPassage[] = Object.keys(PASSAGES).map((ref) => ({ ref, verses: PASSAGES[ref] }));
const uniq = (list: unknown[]) => new Set(list).size === list.length;
type Q<K extends RoundQuestion['game']> = Extract<RoundQuestion, { game: K }>;

describe('the lists', () => {
  it('holds 427 words, five sets of 32 verses, 40 verses of the day and 63 passages', () => {
    expect(G).toHaveLength(427);
    expect(data.SETS).toHaveLength(5);
    expect(data.SETS.reduce((a, s) => a + s.refs.length, 0)).toBe(32);
    expect(data.VERSE_OF_DAY).toHaveLength(40);
    expect(pool).toHaveLength(63);
    expect(BOOKS[0].name).toBe('Genesis');
    expect(BOOKS[65].name).toBe('Revelation');
  });
});

describe('Word match', () => {
  it('makes a fair question from every word, six times over', () => {
    let nulls = 0, wrongCount = 0, dup = 0, noRight = 0, close = 0, shapeMix = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const rand = roundRng(1000 + seed);
      G.forEach((e, i) => {
        const q = wordQuestion(G, i, rand) as Q<'words'> | null;
        if (!q) return void nulls++;
        if (q.choices.length !== 4) wrongCount++;
        if (!uniq(q.choices.map(normText))) dup++;
        if (q.choices[q.answer] !== e[1] || q.choices.filter((c) => normText(c) === normText(e[1])).length !== 1) noRight++;
        q.choices.forEach((c, k) => {
          if (k === q.answer) return;
          const other = G.find((x) => x[1] === c)!;
          if (tooClose(e, other)) close++;
          if (meaningShape(c) !== meaningShape(e[1])) shapeMix++;
        });
      });
    }
    expect({ nulls, wrongCount, dup, noRight, close, shapeMix }).toEqual({ nulls: 0, wrongCount: 0, dup: 0, noRight: 0, close: 0, shapeMix: 0 });
    expect(Math.min(...G.map((_, i) => wordCandidates(G, i).same.length))).toBeGreaterThanOrEqual(12);
  });
  it('never offers two words of one family or one meaning together', () => {
    const g = (w: string) => G.find((e) => e[0] === w)!;
    expect(tooClose(g('abase'), g('abased'))).toBe(true);
    expect(tooClose(g('afore'), g('ere'))).toBe(true);
    expect(tooClose(g('apparel'), g('raiment'))).toBe(true);
    expect(tooClose(g('anathema'), g('accursed'))).toBe(true);
    expect(tooClose(g('abhor'), g('apparel'))).toBe(false);
    expect(meaningShape('to hate or detest')).toBe('to');
    expect(meaningShape('to where')).toBe('x');
    expect(meaningShape('a dwelling place')).toBe('a');
  });
});

describe('Books in order', () => {
  it('gives four different books, never already in order, of the kind asked', () => {
    const bad = { wide: 0, half: 0, near: 0 };
    let inOrder = 0, notFour = 0;
    for (let seed = 1; seed <= 400; seed++) {
      const rand = roundRng(seed);
      for (const kind of ['wide', 'half', 'near'] as const) {
        const q = orderQuestion(kind, rand) as Q<'order'>, s = q.right;
        if (s.length !== 4 || !uniq(s) || [...q.books].sort((a, b) => a - b).join() !== s.join()) notFour++;
        if (q.books.join() === s.join()) inOrder++;
        if (s.some((n) => n < 1 || n > 66)) notFour++;
        if (kind === 'wide' && !(s[1] - s[0] >= 8 && s[2] - s[1] >= 8 && s[3] - s[2] >= 8)) bad.wide++;
        if (kind === 'half' && !((s[3] <= 39 || s[0] >= 40) && s[3] - s[0] >= 6)) bad.half++;
        if (kind === 'near' && !(s[3] - s[0] <= 5)) bad.near++;
      }
    }
    expect({ notFour, inOrder, ...bad }).toEqual({ notFour: 0, inOrder: 0, wide: 0, half: 0, near: 0 });
  });
  it('goes far, far, testament, testament, neighbours, and is right in Bible order', () => {
    const round = makeRound('order', { glossary: [], pool: [] }, roundRng(3)) as Q<'order'>[];
    expect(round.map((q) => q.kind).join()).toBe('wide,wide,half,half,near');
    expect(isRoundRight(round[0], round[0].right)).toBe(true);
    expect(isRoundRight(round[0], round[0].books)).toBe(false);
  });
});

describe('Finish the verse', () => {
  const cut = finishPool(pool);
  const by = (ref: string) => cut.find((c) => c.ref === ref)!;
  it('cuts 60 of the 63 passages, leaving out only the three shortest commandments', () => {
    expect(cut).toHaveLength(60);
    expect(pool.filter((p) => !cut.some((c) => c.ref === p.ref)).map((p) => p.ref).sort()).toEqual(['Exodus 20:13', 'Exodus 20:14', 'Exodus 20:15']);
  });
  it('joins the part shown and the ending back into the exact text, with endings of three to eight words', () => {
    for (const c of cut) {
      const p = pool.find((x) => x.ref === c.ref)!;
      expect(`${c.stem} ${c.ending}`).toBe(cleanText(shownText(p.verses)));
      expect(c.n).toBeGreaterThanOrEqual(3);
      expect(c.n).toBeLessThanOrEqual(8);
      expect(textWords(c.stem).length).toBeGreaterThanOrEqual(4);
    }
  });
  it('cuts well-known verses where a reader would', () => {
    expect(by('John 3:16').ending).toBe('but have everlasting life.');
    expect(by('Psalm 23:1').ending).toBe('I shall not want.');
    expect(by('Romans 10:13').ending).toBe('of the Lord shall be saved.');
    expect(by('Matthew 6:33').ending).toBe('these things shall be added unto you.');
    expect(shownText(PASSAGES['Exodus 20:8-11'])).toBe(PASSAGES['Exodus 20:8-11'][3]);
    expect(by('Exodus 20:8-11').ending).toBe('and hallowed it.');
    expect(shownText(PASSAGES['Proverbs 3:5-6'])).toBe(PASSAGES['Proverbs 3:5-6'].join(' '));
    expect(cutVerse('Thou shalt not kill.')).toBeNull();
    expect(cutVerse('Jesus wept.')).toBeNull();
  });
  it('offers four different endings of about the same length', () => {
    let nulls = 0, dup = 0, noRight = 0, spread = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const rand = roundRng(2000 + seed);
      cut.forEach((c, i) => {
        const q = finishQuestion(cut, i, rand) as Q<'finish'> | null;
        if (!q) return void nulls++;
        if (q.choices.length !== 4 || !uniq(q.choices.map(normText))) dup++;
        if (q.choices[q.answer] !== c.ending) noRight++;
        const n = q.choices.map((x) => textWords(x).length);
        if (Math.max(...n) - Math.min(...n) > 4) spread++;
      });
    }
    expect({ nulls, dup, noRight, spread }).toEqual({ nulls: 0, dup: 0, noRight: 0, spread: 0 });
  });
});

describe('Where is it found', () => {
  it('offers four references from four different chapters', () => {
    let nulls = 0, bad = 0, noRight = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const rand = roundRng(3000 + seed);
      pool.forEach((p, i) => {
        const q = whereQuestion(pool, i, rand) as Q<'where'> | null;
        if (!q) return void nulls++;
        if (q.choices.length !== 4 || !uniq(q.choices.map(chapterOfRef))) bad++;
        if (q.choices[q.answer] !== p.ref) noRight++;
      });
    }
    expect({ nulls, bad, noRight }).toEqual({ nulls: 0, bad: 0, noRight: 0 });
  });
  it('shows a long passage by its first verse', () => {
    expect(whereText(PASSAGES['Exodus 20:8-11'])).toBe('Remember the sabbath day, to keep it holy. ...');
    expect(whereText(PASSAGES['John 3:16']).endsWith('but have everlasting life.')).toBe(true);
  });
});

describe('a round', () => {
  const all = { glossary: G, pool, met: [] };
  it('has five questions, asks nothing twice, and replays from its seed', () => {
    let five = 0, repeats = 0, same = 0;
    for (let seed = 1; seed <= 300; seed++) {
      for (const game of ROUND_GAMES) {
        const a = makeRound(game, all, roundRng(seed)), b = makeRound(game, all, roundRng(seed));
        if (a.length !== 5) five++;
        const key = (q: RoundQuestion) => (q.game === 'words' ? q.word : q.game === 'finish' ? q.ref : q.game === 'where' ? q.right : q.right.join());
        if (!uniq(a.map(key))) repeats++;
        if (JSON.stringify(a) !== JSON.stringify(b)) same++;
      }
    }
    expect({ five, repeats, same }).toEqual({ five: 0, repeats: 0, same: 0 });
  });
  it('asks at least three of the five from what is yours', () => {
    const met = ['abide', 'charity', 'verily', 'wist', 'quick', 'conversation', 'suffer', 'prevent'].filter((w) => G.some((e) => e[0] === w));
    expect(met.length).toBeGreaterThanOrEqual(3);
    for (let seed = 1; seed <= 200; seed++) {
      const q = makeRound('words', { glossary: G, pool, met }, roundRng(seed)) as Q<'words'>[];
      expect(q.filter((x) => met.includes(x.word)).length).toBeGreaterThanOrEqual(3);
    }
    const minePool = pool.map((p, i) => ({ ...p, mine: i < 4 }));
    for (let seed = 1; seed <= 200; seed++) {
      const q = makeRound('where', { glossary: G, pool: minePool }, roundRng(seed)) as Q<'where'>[];
      expect(q.filter((x) => minePool.slice(0, 4).some((p) => p.ref === x.right)).length).toBeGreaterThanOrEqual(3);
    }
    const oneMet = makeRound('words', { glossary: G, pool, met: ['abide'] }, roundRng(9)) as Q<'words'>[];
    expect(oneMet).toHaveLength(5);
    expect(oneMet.some((x) => x.word === 'abide')).toBe(true);
  });
  it('knows a right answer from a wrong one', () => {
    const q = makeRound('words', all, roundRng(11))[0] as Q<'words'>;
    expect(isRoundRight(q, q.answer)).toBe(true);
    expect(isRoundRight(q, (q.answer + 1) % 4)).toBe(false);
  });
});

describe('scoring and the log', () => {
  const DAY = 20270103;
  const noon = Date.UTC(2027, 0, 3, 18);
  const round = (day: number, n: number, game: string, right: number): LogRecord => ({ id: activityId.round(day, n), data: { day, game, right, at: noon }, updatedAt: noon });
  it('gives 0, 2, 4, 6, 8 or 10 points for a round', () => {
    expect([0, 1, 2, 3, 4, 5].map(roundPoints)).toEqual([0, 2, 4, 6, 8, 10]);
  });
  it('numbers rounds from one each day, twenty at most', () => {
    const ids: string[] = [];
    for (let i = 0; i < 25; i++) {
      const n = nextRoundNumber(DAY, ids);
      if (n) ids.push(activityId.round(DAY, n));
    }
    expect(ids).toHaveLength(20);
    expect(ids[4]).toBe('p:20270103:5');
    expect(nextRoundNumber(DAY, ids)).toBeNull();
    expect(nextRoundNumber(20270104, ids)).toBe(1);
  });
  it('pays the first three rounds of a day, and counts every round toward the seals', () => {
    const log = [1, 2, 3, 4, 5].map((n, i) => round(DAY, n, ROUND_GAMES[i % 4], 5));
    const v = fold(log, { today: DAY });
    expect(v.points).toBe(30);
    expect(v.rounds).toBe(5);
    expect(v.earned.has('practice-four')).toBe(true);
    const mixed = [round(DAY, 1, 'words', 4), round(DAY, 2, 'order', 0), round(20270104, 1, 'finish', 5), round(20270104, 4, 'where', 5)];
    expect(fold(mixed, { today: 20270104 }).points).toBe(8 + 0 + 10 + 0);
    expect(fold([...mixed].reverse(), { today: 20270104 }).points).toBe(18);
    expect(fold([...mixed, ...mixed], { today: 20270104 }).points).toBe(18);
  });
  it('needs ten rounds with all five right for Ten rounds right', () => {
    const ten = Array.from({ length: 10 }, (_, i) => round(DAY + Math.floor(i / 5), (i % 5) + 1, 'order', 5));
    expect(fold(ten, { today: DAY }).earned.has('practice-ten')).toBe(true);
    expect(fold(ten.slice(0, 9), { today: DAY }).earned.has('practice-ten')).toBe(false);
    expect(fold([...ten.slice(0, 9), round(20270105, 1, 'order', 4)], { today: DAY }).earned.has('practice-ten')).toBe(false);
  });
  it('lets two devices offline score three rounds a day at most', () => {
    const a = [1, 2, 3].map((n) => round(DAY, n, 'words', 5));
    const b = [1, 2, 3, 4].map((n) => round(DAY, n, 'order', 5));
    const merged = Object.values(Object.fromEntries([...a, ...b].map((r) => [r.id, r])));
    expect(merged).toHaveLength(4);
    expect(fold(merged, { today: DAY }).points).toBe(30);
  });
});
