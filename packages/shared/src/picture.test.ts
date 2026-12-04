import { describe, expect, it } from 'vitest';
import { fitText, wrapWords } from './picture';

// A pretend font in which every letter is half as wide as the text size.
const measure = (s: string, size: number) => s.length * size * 0.5;

describe('laying out a verse on a picture', () => {
  it('wraps words without breaking any', () => {
    expect(wrapWords('For God so loved the world'.split(' '), 10, (s) => s.length)).toEqual(['For God so', 'loved the', 'world']);
  });

  it('uses the largest size that fits', () => {
    const short = fitText('Jesus wept.', { w: 800, h: 800 }, measure, { max: 120, min: 20, leading: 1.4 });
    const long = fitText('For God so loved the world, that he gave his only begotten Son, that whosoever believeth in him should not perish, but have everlasting life.', { w: 800, h: 800 }, measure, { max: 120, min: 20, leading: 1.4 });
    expect(short.size).toBe(120);
    expect(long.size).toBeLessThan(short.size);
    expect(long.lines.length * long.lead).toBeLessThanOrEqual(800);
    for (const l of long.lines) expect(measure(l, long.size)).toBeLessThanOrEqual(800);
  });

  it('cuts a passage too long for the smallest size, and says so with an ellipsis', () => {
    const text = Array.from({ length: 400 }, () => 'word').join(' ');
    const r = fitText(text, { w: 400, h: 200 }, measure, { max: 60, min: 20, leading: 1.5 });
    expect(r.size).toBe(20);
    expect(r.lines.length).toBe(6);
    expect(r.lines.at(-1)!.endsWith('…')).toBe(true);
  });
});
