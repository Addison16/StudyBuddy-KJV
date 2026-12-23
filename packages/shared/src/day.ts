/** The verse for today changes at 4:30 in the morning, US Central time (daylight saving included), for everyone. */
export const VERSE_DAY = { timeZone: 'America/Chicago', startsAt: 4 * 60 + 30 };

const central = new Intl.DateTimeFormat('en-US', {
  timeZone: VERSE_DAY.timeZone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric',
});

/** The number of the day the verse for today belongs to. It goes up by one at each 4:30 AM Central. */
export function verseDay(now: number): number {
  const p = Object.fromEntries(central.formatToParts(now).map((x) => [x.type, Number(x.value)]));
  const day = Date.UTC(p.year, p.month - 1, p.day) / 86_400_000;
  // Compare clock times, not elapsed hours, so the change stays at 4:30 on the days the clocks move.
  return p.hour * 60 + p.minute < VERSE_DAY.startsAt ? day - 1 : day;
}

/** The date on this device's own calendar, as YYYY-MM-DD. (toISOString gives the date in London.) */
export function localDate(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
