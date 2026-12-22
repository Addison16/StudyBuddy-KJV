import { describe, expect, it } from 'vitest';
import { axis } from '../src/atlas/chronology';
import { departure, maxYears, minYears, population, recentRate, target, ticks } from '../src/atlas/population';

describe('population after the Flood', () => {
  const model = population(6, 4500, 2026, 'recent', 0);
  it('uses the dated UN reference totals for net compound growth', () => {
    expect(recentRate).toBeCloseTo(0.00839025418, 10);
    expect(model.required).toBeCloseTo(0.0046882542, 10);
    expect(model.required).toBeLessThan(recentRate);
    expect(model.doubling).toBeCloseTo(148.19, 2);
    expect(model.steady(0)).toBe(6);
    expect(model.steady(model.doubling)).toBeCloseTo(12);
    expect(model.steady(4500)).toBeCloseTo(target, 3);
    expect(model.reach).toBeCloseTo(2519.12, 2);
    expect(model.yearAt(model.reach)).toBe(45);
    expect(model.compare(4500)).toBe(target);
  });

  it('distinguishes a rolling duration from a fixed BC year and skips year zero', () => {
    expect([0, 2474, 2475, 4500].map(model.yearAt)).toEqual([-2475, -1, 1, 2026]);
    expect(population(6, 4500, 2027, 'recent', 0).yearAt(0)).toBe(-2474);
    for (const end of [2026, 2027]) {
      const fixed = population(6, axis(end) - axis(departure), end, 'recent', 0);
      expect(fixed.yearAt(0)).toBe(-2348);
      expect(fixed.yearAt(fixed.years)).toBe(end);
    }
  });

  it('recalculates for eight survivors, short durations and zero growth', () => {
    const eight = population(8, 4500, 2026, 'custom', 0);
    expect(eight.required).toBeCloseTo(0.0046240272, 10);
    expect(eight.compare(4500)).toBe(8);
    expect(eight.reach).toBe(Infinity);
    expect(population(6, minYears, 2026, 'recent', 0).required).toBeGreaterThan(recentRate);
    const slow = population(8, maxYears, 2026, 'custom', 0.0001);
    expect(slow.compare(maxYears)).toBeCloseTo(8 * 1.0001 ** maxYears, 6);
    expect(slow.reach).toBeGreaterThan(maxYears);
    expect(() => population(6, 0, 2026, 'recent', 0)).toThrow(RangeError);
    expect(() => population(8, 4500, 2026, 'custom', NaN)).toThrow(RangeError);
  });

  it('joins historical midpoints and distinguishes them from the steady calculation', () => {
    const m = population(6, 4500, 2026, 'history', 0);
    expect(m.intervals.map(i => i.year)).toEqual([1, 1000, 1800, 1950, 2026]);
    expect(Math.round(m.steady(2475))).toBe(639264);
    expect(m.compare(2475)).toBeCloseTo(285_000_000, 3);
    for (const p of m.intervals) {
      expect(m.compare(p.elapsed)).toBeCloseTo(p.value, 3);
      expect(m.compare(p.from.elapsed)).toBeCloseTo(p.from.value, 3);
    }
  });

  it('fits distinct calendar labels between the endpoints on small screens', () => {
    for (const width of [175, 276, 710]) {
      const labels = ticks(model, width);
      expect(labels[0].elapsed).toBe(0);
      expect(labels.at(-1)?.elapsed).toBe(model.years);
      expect(labels.some(l => l.year === 1)).toBe(true);
      for (let i = 1; i < labels.length; ++i) {
        expect((labels[i].elapsed - labels[i - 1].elapsed) * width / model.years).toBeGreaterThanOrEqual(55);
      }
    }
  });
});
