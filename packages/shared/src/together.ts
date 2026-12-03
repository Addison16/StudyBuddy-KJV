// The group page: one shared goal, counted in chapters, and a list of who joined, sorted by name.
// A port of the tested reference in the plan (studybuddy/levels/model/together.js). Plain functions over plain data,
// so the server can load its three tables, apply these rules and save the result.
//
// A day here is eight digits as text, YYYYMMDD, in the reader's own time zone with the 3 AM rule already applied.
// A chapter read in the app is a log record whose id is c:<day>:<book>:<chapter>. It counts once for each person each day.
import { levelOf, stageOf } from './game';

export interface GroupGoal {
  id: string;
  name: string;
  /** A number of chapters. */
  target: number;
  startDay: string;
  endDay: string | null;
  /** What people who left, or cleared their history, had added. The total never drops. */
  carried: number;
  /**
   * For each person who left this goal with chapters counted, the number they left with. Only joinGroup reads it,
   * so coming back cannot add the same chapters twice. On the server it is a small table of its own, never sent to anyone.
   */
  left: Record<string, number>;
  reachedDay: string | null;
  /** Who was credited when the goal was reached. */
  credits: string[];
}
export interface GroupMember { userId: string; name: string; counted: number; points: number }
export type GoalState = 'open' | 'reached' | 'ended';
export interface GroupPage {
  joined: boolean;
  people: number;
  goal: { id: string; name: string; target: number; total: number; startDay: string; endDay: string | null; reachedDay: string | null; state: GoalState } | null;
  /** Only for people who have joined: four facts a person, and nothing else. */
  members?: { name: string; level: number; stage: string; weekChapters: number }[];
}
export interface GroupCredit { id: string; name: string; target: number; reachedDay: string }

// ---------------------------------------------------------------- days

function toDate(day: string) {
  return Date.UTC(Number(day.slice(0, 4)), Number(day.slice(4, 6)) - 1, Number(day.slice(6, 8)));
}
function fromDate(ms: number) {
  const d = new Date(ms), p = (n: number) => (n < 10 ? '0' : '') + n;
  return `${d.getUTCFullYear()}${p(d.getUTCMonth() + 1)}${p(d.getUTCDate())}`;
}
export function addGroupDays(day: string, k: number): string {
  return fromDate(toDate(day) + k * 86_400_000);
}
export function isGroupDay(day: string): boolean {
  return /^\d{8}$/.test(day) && fromDate(toDate(day)) === day;
}
/** The week a day falls in. Weeks run Sunday to Saturday. */
export function groupWeekOf(day: string): { start: string; end: string } {
  const start = addGroupDays(day, -new Date(toDate(day)).getUTCDay());
  return { start, end: addGroupDays(start, 6) };
}

// ---------------------------------------------------------------- counting chapters

/**
 * The ids of chapters read from startDay to endDay, as a range the records table can scan: id >= from and id < to.
 * A semicolon is the character after a colon, so "to" closes the last day. With no end day the range runs on.
 */
export function chapterRange(startDay: string, endDay: string | null): { from: string; to: string } {
  return { from: `c:${startDay}:`, to: `c:${endDay || '99999999'};` };
}
/** How many chapters a person's log holds for a span of days. ids: the ids of their live activity records. */
export function countChapters(ids: Iterable<string>, startDay: string, endDay: string | null): number {
  const r = chapterRange(startDay, endDay);
  const seen = new Set<string>();
  for (const id of ids) if (id >= r.from && id < r.to) seen.add(id);
  return seen.size;
}

// ---------------------------------------------------------------- the goal

export function newGoal(id: string, name: string, target: number, startDay: string, endDay: string | null): GroupGoal {
  return { id, name, target, startDay, endDay: endDay || null, carried: 0, left: {}, reachedDay: null, credits: [] };
}
/** What the group has read toward the goal. It never goes down. */
export function goalTotal(goal: GroupGoal, members: GroupMember[]): number {
  return members.reduce((sum, m) => sum + m.counted, goal.carried);
}
/** A goal is ended only when its end day has passed unreached. today is the viewer's own day. */
export function goalState(goal: GroupGoal, today: string): GoalState {
  if (goal.reachedDay) return 'reached';
  if (goal.endDay && today > goal.endDay) return 'ended';
  return 'open';
}
/** Bring one member's count up to date. If it fell, because they cleared their history, the difference moves into carried. */
export function recount(goal: GroupGoal, member: GroupMember, live: number) {
  if (live < member.counted) goal.carried += member.counted - live;
  member.counted = live;
}
const has = (map: Record<string, number>, key: string) => Object.prototype.hasOwnProperty.call(map, key);
/**
 * A person joins. goal is null when none is set. Their chapters since the goal began are added when they are next counted.
 * A person who left this goal earlier starts again from the number they left with, and the same amount comes out of carried.
 * So coming back does not move the total, and no chapter is counted twice.
 */
export function joinGroup(goal: GroupGoal | null, members: GroupMember[], userId: string, name: string): GroupMember {
  const found = members.find((x) => x.userId === userId);
  if (found) return found;
  const m: GroupMember = { userId, name, counted: 0, points: 0 };
  if (goal && has(goal.left, userId)) {
    m.counted = goal.left[userId];
    goal.carried -= m.counted;
    delete goal.left[userId];
  }
  members.push(m);
  return m;
}
/**
 * A person leaves. Their row goes at once. What they added stays in the total, unnamed.
 * One number is kept for them, apart from the list: the chapters they had counted. Only joinGroup reads it.
 */
export function leaveGroup(goal: GroupGoal | null, members: GroupMember[], userId: string): boolean {
  const i = members.findIndex((m) => m.userId === userId);
  if (i < 0) return false;
  if (goal && members[i].counted > 0) {
    goal.carried += members[i].counted;
    goal.left[userId] = members[i].counted;
  }
  members.splice(i, 1);
  return true;
}
/** An account is removed. The row goes, any number kept for that person goes, and what they added stays in the total. */
export function removeAccount(goal: GroupGoal | null, members: GroupMember[], userId: string): boolean {
  let was = leaveGroup(goal, members, userId);
  if (goal && has(goal.left, userId)) {
    delete goal.left[userId];
    was = true;
  }
  return was;
}
/**
 * Mark the goal reached the first time the total meets the target. Credit goes to each person joined at that moment
 * with at least one chapter counted. Returns true only on the call that marks it.
 */
export function settleGoal(goal: GroupGoal, members: GroupMember[], today: string): boolean {
  if (goal.reachedDay || goalTotal(goal, members) < goal.target) return false;
  goal.reachedDay = today;
  goal.credits = members.filter((m) => m.counted >= 1).map((m) => m.userId);
  return true;
}
/**
 * The admin sets a new goal. Every count starts again from nothing. Credits already given stay with the old goal.
 * The numbers kept for people who left belong to the old goal, so the server deletes them too.
 */
export function replaceGoal(members: GroupMember[], goal: GroupGoal): GroupGoal {
  for (const m of members) m.counted = 0;
  return goal;
}

// ---------------------------------------------------------------- what people are sent

const byName = (a: { name: string }, b: { name: string }) => {
  const x = a.name.toLowerCase(), y = b.name.toLowerCase();
  return x < y ? -1 : x > y ? 1 : 0;
};
/**
 * What one person is sent, or null when the group page is off (the server answers "not found").
 * week: chapters read this week by user id. The list goes only to people who have joined.
 */
export function pageFor(viewerId: string, enabled: boolean, goal: GroupGoal | null, members: GroupMember[], week: Record<string, number>, today: string): GroupPage | null {
  if (!enabled) return null;
  const joined = members.some((m) => m.userId === viewerId);
  const page: GroupPage = { joined, people: members.length, goal: null };
  if (goal) {
    page.goal = {
      id: goal.id, name: goal.name, target: goal.target, total: goalTotal(goal, members), startDay: goal.startDay, endDay: goal.endDay,
      reachedDay: goal.reachedDay, state: goalState(goal, today),
    };
  }
  if (joined) {
    page.members = members
      .map((m) => {
        const level = levelOf(m.points);
        return { name: m.name, level, stage: stageOf(level).name, weekChapters: week[m.userId] || 0 };
      })
      .sort(byName);
  }
  return page;
}
/** The goals a person has credit for. The device writes one log record, o:<goal id>, for each. */
export function creditsFor(userId: string, goals: GroupGoal[]): GroupCredit[] {
  return goals
    .filter((g) => g.reachedDay && g.credits.includes(userId))
    .map((g) => ({ id: `o:${g.id}`, name: g.name, target: g.target, reachedDay: g.reachedDay! }));
}
/** Round numbers the admin's form can offer for a group of a given size. */
export function goalSuggestions(people: number): { name: string; chapters: number }[] {
  const n = Math.max(1, people);
  return [
    { name: 'The four Gospels, once each', chapters: 89 * n },
    { name: 'The New Testament, once each', chapters: 260 * n },
    { name: 'The whole Bible, once each', chapters: 1189 * n },
  ];
}
