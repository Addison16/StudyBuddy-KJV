import { axis, civil } from './chronology';
import { recordRate } from './worldPopulation';

// UN DESA World Population Prospects 2024. World, both sexes, medium projection,
// July 1. Keep the reference totals fixed when the reader's local date changes.
export const worldSource = 'https://population.un.org/dataportal/data/indicators/49/locations/900/start/2025/end/2026/table/pivotbyvariant?df=40580d19-85eb-4c39-ba86-2ca37b89d818';
export const censusSource = 'https://www.census.gov/data/tables/time-series/demo/international-programs/historical-est-worldpop.html';
export const world2025 = 8_231_613_070;
export const target = 8_300_678_396;
export const recentRate = (target - world2025) / world2025;
export const minYears = 2100;
export const maxYears = 6000;
export const departure = -2348; // Genesis 8:18 in the app's Ussher timeline.

// Low and high published estimates, in millions, from the U.S. Census Bureau's
// Historical Estimates of World Population. Midpoints are for illustration only.
const ranges: [number, number, number][] = [[1, 170, 400], [1000, 254, 345], [1800, 813, 1125], [1950, 2400, 2558]];
export type Comparison = 'recent' | 'records' | 'history' | 'custom';

export function population(start: 6 | 8, years: number, end: number, mode: Comparison, custom: number) {
  if (!Number.isInteger(years) || years < minYears || years > maxYears) throw new RangeError('Invalid duration');
  if (!Number.isFinite(custom) || custom < 0 || custom > 0.015) throw new RangeError('Invalid annual rate');
  const origin = axis(end) - years;
  const yearAt = (elapsed: number) => civil(origin + Math.round(elapsed));
  const change = Math.log(target / start);
  const slope = change / years;
  const required = Math.expm1(slope);
  const steady = (t: number) => start * Math.exp(t * slope);
  const points = ranges.filter(([year]) => year > origin && year < end)
    .map(([year, low, high]) => ({ year, low, high, value: (low + high) * 500_000 }));
  points.push({ year: end, low: 0, high: 0, value: target });
  let from = { elapsed: 0, value: start as number };
  const intervals = points.map(p => {
    const elapsed = axis(p.year) - origin;
    const pace = Math.log(p.value / from.value) / (elapsed - from.elapsed);
    const part = { ...p, elapsed, pace, from };
    from = { elapsed, value: p.value };
    return part;
  });
  const rate = mode === 'custom' ? custom : mode === 'records' ? recordRate : recentRate;
  const reach = mode === 'history' ? years : rate === 0 ? Infinity : change / Math.log1p(rate);
  function compare(t: number) {
    if (mode !== 'history') return t >= reach ? target : start * Math.exp(t * Math.log1p(rate));
    const p = intervals.find(i => t <= i.elapsed);
    return p ? p.from.value * Math.exp((t - p.from.elapsed) * p.pace) : target;
  }
  return { start, years, end, mode, yearAt, steady, compare, intervals, required, doubling: Math.LN2 / slope, rate, reach };
}

export type Growth = ReturnType<typeof population>;

// Reserve room for both endpoints and AD 1 before adding round dates.
export function ticks(model: Growth, width: number) {
  const { years, end, yearAt } = model;
  const first = yearAt(0);
  const dates = [first, end];
  function add(year: number) {
    if (year <= first || year >= end) return;
    if (dates.every(d => Math.abs(axis(d) - axis(year)) * width / years >= (year === 1 ? 55 : 70))) dates.push(year);
  }
  add(1);
  const step = [250, 500, 1000, 2000, 5000].find(n => n * width / years >= 70) ?? 10000;
  for (let n = step; n < Math.max(-first, end); n += step) {
    add(-n);
    add(n);
  }
  return dates.sort((a, b) => a - b).map(year => ({ year, elapsed: axis(year) - axis(first) }));
}
