// The group page on this device. A joined device asks for the group when the app opens, after it sends new reading,
// and when the page is shown. When the server reports a goal reached with this person credited, the device writes
// one log record, o:<goal>, which earns With one accord.
import { useSyncExternalStore } from 'react';
import type { GroupCredit, GroupPage } from '@sb/shared';
import { get, post } from './api';
import { logActs, setGamePrefs, todayNum } from './game';

export type Group = GroupPage & { credits: GroupCredit[] };

let group: Group | null = null;
let error: unknown = null;
const subs = new Set<() => void>();
let version = 0;
const emit = () => {
  version++;
  subs.forEach((f) => f());
};

let inflight: Promise<Group | null> | null = null;
/** Ask the server for the group page. Returns null when it is off or cannot be reached. */
export function loadGroup(): Promise<Group | null> {
  if (inflight) return inflight;
  inflight = get<Group>(`/group?day=${todayNum()}`)
    .then(async (g) => {
      group = g;
      error = null;
      emit();
      if (g.credits.length) {
        const at = Date.now();
        await logActs(g.credits.map((c) => ({ id: c.id, data: { goal: c.id.slice(2), name: c.name, target: c.target, reachedDay: c.reachedDay, at } })));
      }
      return g;
    })
    .catch((e) => {
      error = e;
      emit();
      return null;
    })
    .finally(() => {
      inflight = null;
    });
  return inflight;
}

let later: ReturnType<typeof setTimeout> | undefined;
/** After new reading, wait for it to reach the server, then ask again. */
export function loadGroupSoon(ms = 6000) {
  clearTimeout(later);
  later = setTimeout(() => void loadGroup(), ms);
}

export async function joinGroup() {
  await post('/group/join');
  await setGamePrefs({ joined: true });
  await loadGroup();
}
export async function leaveGroup() {
  await post('/group/leave');
  await setGamePrefs({ joined: false });
  await loadGroup();
}

export function useGroup(): { group: Group | null; error: unknown } {
  useSyncExternalStore((f) => (subs.add(f), () => subs.delete(f)), () => version);
  return { group, error };
}
export function clearGroup() {
  group = null;
  error = null;
  emit();
}

/** A day of eight digits as a date people read, such as 3 January 2027. */
export function dayLabel(day: string | null | undefined) {
  if (!day) return '';
  const d = new Date(Date.UTC(Number(day.slice(0, 4)), Number(day.slice(4, 6)) - 1, Number(day.slice(6, 8))));
  return d.toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
}
