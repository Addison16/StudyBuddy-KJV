import { expect, it } from 'vitest';
import { localDate, verseDay } from './day';

const at = (iso: string) => verseDay(Date.parse(iso));

it('changes at 4:30 AM Central, not in the evening', () => {
  const evening = at('2026-12-22T19:00:00-06:00');
  expect(at('2026-12-22T04:30:00-06:00')).toBe(evening);
  expect(at('2026-12-22T23:59:00-06:00')).toBe(evening);
  expect(at('2026-12-23T04:29:59-06:00')).toBe(evening);
  expect(at('2026-12-23T04:30:00-06:00')).toBe(evening + 1);
});

it('stays at 4:30 by the clock through daylight saving time', () => {
  // The clocks move at 2 AM on 14 March and 7 November 2027.
  for (const [before, after] of [
    ['2027-03-14T04:29:00-05:00', '2027-03-14T04:30:00-05:00'],
    ['2027-07-04T04:29:00-05:00', '2027-07-04T04:30:00-05:00'],
    ['2027-11-07T04:29:00-06:00', '2027-11-07T04:30:00-06:00'],
  ]) expect(at(after)).toBe(at(before) + 1);
});

it('writes the date on the device calendar', () => {
  expect(localDate(new Date(2026, 0, 5, 23, 30))).toBe('2026-01-05');
});
