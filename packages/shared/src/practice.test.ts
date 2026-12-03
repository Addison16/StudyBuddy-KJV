import { describe, expect, it } from 'vitest';
import { BOOK_BY_ID } from './books';
import { bare, buildRound, isRight, mergeBank, seededRandom, splitEnding, type PracticeVerse } from './practice';

const bank: PracticeVerse[] = [
  { ref: 'John 3:16', text: 'For God so loved the world, that he gave his only begotten Son, that whosoever believeth in him should not perish, but have everlasting life.' },
  { ref: 'Psalm 23:1', text: 'The LORD is my shepherd; I shall not want.' },
  { ref: 'Romans 3:23', text: 'For all have sinned, and come short of the glory of God;' },
  { ref: 'Romans 6:23', text: 'For the wages of sin is death; but the gift of God is eternal life through Jesus Christ our Lord.' },
  { ref: 'Philippians 4:13', text: 'I can do all things through Christ which strengtheneth me.' },
  { ref: 'Psalm 119:105', text: 'Thy word is a lamp unto my feet, and a light unto my path.' },
  { ref: 'Matthew 6:33', text: 'But seek ye first the kingdom of God, and his righteousness; and all these things shall be added unto you.' },
  { ref: 'John 14:6', text: 'Jesus saith unto him, I am the way, the truth, and the life: no man cometh unto the Father, but by me.' },
  { ref: 'Isaiah 26:3', text: 'Thou wilt keep him in perfect peace, whose mind is stayed on thee: because he trusteth in thee.' },
  { ref: 'Micah 6:8', text: 'He hath shewed thee, O man, what is good; and what doth the LORD require of thee, but to do justly, and to love mercy, and to walk humbly with thy God?' },
];
const glossary = [
  { word: 'charity', meaning: 'love', ref: '1 Corinthians 13:4' },
  { word: 'conversation', meaning: 'way of life', ref: 'Philippians 1:27' },
  { word: 'quick', meaning: 'alive', ref: 'Hebrews 4:12' },
  { word: 'let', meaning: 'hinder', ref: '2 Thessalonians 2:7' },
  { word: 'prevent', meaning: 'go before', ref: '1 Thessalonians 4:15' },
  { word: 'meat', meaning: 'food', ref: 'Genesis 1:29' },
  { word: 'suffer', meaning: 'allow', ref: 'Matthew 19:14' },
];

describe('practice rounds', () => {
  it('builds five questions for every game, with four different choices and one right answer', () => {
    for (const game of ['words', 'finish', 'where'] as const) {
      for (let r = 0; r < 50; r++) {
        const qs = buildRound(game, { glossary, bank }, `t${r}`);
        expect(qs).toHaveLength(5);
        for (const q of qs) {
          expect(q.options).toHaveLength(4);
          expect(new Set(q.options).size).toBe(4);
          expect(q.answer).toHaveLength(1);
          expect(isRight(q, q.answer)).toBe(true);
          expect(isRight(q, [(q.answer[0] + 1) % 4])).toBe(false);
        }
      }
    }
  });

  it('asks a different verse in each question of a round', () => {
    for (let r = 0; r < 50; r++) {
      const refs = buildRound('where', { glossary, bank }, `w${r}`).map((q) => q.ref);
      expect(new Set(refs).size).toBe(5);
    }
  });

  it('gives each word its own meaning', () => {
    const qs = buildRound('words', { glossary, bank }, 'words');
    for (const q of qs) expect(glossary.find((g) => g.word === q.prompt)!.meaning).toBe(q.options[q.answer[0]]);
  });

  it('ends a verse the way the verse ends', () => {
    for (let r = 0; r < 50; r++) {
      for (const q of buildRound('finish', { glossary, bank }, `f${r}`)) {
        const v = bank.find((b) => b.ref === q.ref)!;
        const right = q.options[q.answer[0]];
        expect(bare(v.text).endsWith(right)).toBe(true);
        expect(q.prompt.replace(' …', ' ') + right).toBe(bare(v.text));
        // Wrong endings come from other verses, and none is the right one.
        for (const o of q.options) if (o !== right) expect(bank.some((b) => b.ref !== q.ref && bare(b.text).endsWith(o))).toBe(true);
      }
    }
  });

  it('skips verses too short to finish', () => {
    expect(splitEnding('Jesus wept.')).toBeNull();
    expect(splitEnding('The LORD is my shepherd; I shall not want.')!.ending.split(' ').length).toBeGreaterThanOrEqual(3);
  });

  it('puts books in Bible order', () => {
    for (let r = 0; r < 50; r++) {
      for (const q of buildRound('order', { glossary, bank }, `o${r}`)) {
        expect(q.options).toHaveLength(4);
        const names = q.answer.map((i) => q.options[i]);
        const ns = names.map((n) => Object.values(BOOK_BY_ID).find((b) => b.name === n)!.n);
        expect([...ns].sort((a, b) => a - b)).toEqual(ns);
        expect(isRight(q, q.answer)).toBe(true);
        expect(isRight(q, [...q.answer].reverse())).toBe(false);
      }
    }
  });

  it('builds the same round from the same seed', () => {
    expect(buildRound('finish', { glossary, bank }, 'same')).toEqual(buildRound('finish', { glossary, bank }, 'same'));
    expect(buildRound('finish', { glossary, bank }, 'same')).not.toEqual(buildRound('finish', { glossary, bank }, 'other'));
    const r = seededRandom('x');
    for (let i = 0; i < 1000; i++) {
      const x = r();
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThan(1);
    }
  });

  it('adds a person’s own memory verses to the bank once', () => {
    const own = [{ ref: 'John 3:16', text: 'x' }, { ref: 'John 11:35', text: 'Jesus wept.' }];
    const merged = mergeBank(bank, own);
    expect(merged).toHaveLength(bank.length + 1);
    expect(merged.find((v) => v.ref === 'John 3:16')!.text).toBe(bank[0].text);
  });
});
