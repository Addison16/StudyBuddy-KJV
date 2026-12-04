// The group page: one shared goal in chapters, and the list of people who joined, sorted by name.
// The counting rules are the shared ones in packages/shared/src/together.ts; this file loads the three tables,
// applies them and saves the result. Nothing here returns one person's numbers to anyone else unless both have joined,
// and with the group page off every route answers "not found".
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import {
  chapterRange, creditsFor, dayOf, fold, goalState, goalSuggestions, goalTotal, groupWeekOf, isGroupDay, joinGroup, leaveGroup, newGoal, newId, pageFor, recount,
  removeAccount, settleGoal, type GameContent, type GroupGoal, type GroupMember, type LogRecord,
} from '@sb/shared';
import { requireAdmin, requireUser } from '../auth';
import { all, one, run, tx } from '../db';
import { library } from '../library';
import { HttpError, audit, getSettings, notFound, now, parse } from '../util';

interface GoalRow { id: string; name: string; target: number; start_day: string; end_day: string | null; carried: number; reached_day: string | null; credits: string }
interface MemberRow { user_id: string; display_name: string; points: number; points_seq: number; counted: number }

/** The group page is on only when the admin turned it on and levels are on for the server. */
export function groupOn() {
  const s = getSettings();
  return s.levels.enabled && s.together.enabled;
}

const toGoal = (r: GoalRow, left: Record<string, number> = {}): GroupGoal => ({
  id: r.id, name: r.name, target: r.target, startDay: r.start_day, endDay: r.end_day, carried: r.carried, left, reachedDay: r.reached_day, credits: JSON.parse(r.credits),
});
function openGoal(): GroupGoal | null {
  const r = one<GoalRow>('SELECT * FROM group_goals WHERE closed_at IS NULL ORDER BY created_at DESC LIMIT 1');
  if (!r) return null;
  const left: Record<string, number> = {};
  for (const l of all<{ user_id: string; counted: number }>('SELECT user_id, counted FROM group_left WHERE goal_id = ?', r.id)) left[l.user_id] = l.counted;
  return toGoal(r, left);
}
/** Save the goal's numbers. withLeft also writes the numbers kept for people who left, which only joining and leaving change. */
function saveGoal(g: GroupGoal, withLeft = false) {
  run('UPDATE group_goals SET carried = ?, reached_day = ?, credits = ? WHERE id = ?', g.carried, g.reachedDay, JSON.stringify(g.credits), g.id);
  if (!withLeft) return;
  run('DELETE FROM group_left WHERE goal_id = ?', g.id);
  for (const [userId, counted] of Object.entries(g.left)) run('INSERT INTO group_left(goal_id, user_id, counted) VALUES(?, ?, ?)', g.id, userId, counted);
}
function loadMembers(): (GroupMember & { pointsSeq: number })[] {
  return all<MemberRow>('SELECT m.user_id, u.display_name, m.points, m.points_seq, m.counted FROM group_members m JOIN users u ON u.id = m.user_id').map((r) => ({
    userId: r.user_id, name: r.display_name, counted: r.counted, points: r.points, pointsSeq: r.points_seq,
  }));
}

/** Chapters a person read in the app over a span of days: one scan of their activity ids. */
function chaptersIn(userId: string, startDay: string, endDay: string | null): number {
  const r = chapterRange(startDay, endDay);
  return one<{ n: number }>(
    "SELECT COUNT(*) AS n FROM records WHERE user_id = ? AND collection = 'activity' AND deleted = 0 AND id >= ? AND id < ?", userId, r.from, r.to,
  )!.n;
}

let contentCache: GameContent | undefined;
function gameContent(): GameContent | undefined {
  if (contentCache) return contentCache;
  const c = library.content();
  if (!c) return undefined;
  contentCache = {
    studies: c.studies.map((s) => ({ id: s.id, depth: s.depth, sessions: s.sessions.length })),
    memorySets: c.memorySets.map((s) => ({ id: s.id, refs: s.refs })),
    answers: c.answers.filter((a) => (a.origin ?? 'builtin') === 'builtin').map((a) => a.id),
    words: c.glossary.map((g) => g.word),
  };
  return contentCache;
}

/** A member's points, folded from their log. Worked out again only after they have synced something new. */
function refreshPoints(m: GroupMember & { pointsSeq: number }, today: number) {
  const seq = one<{ seq: number }>('SELECT seq FROM user_seq WHERE user_id = ?', m.userId)?.seq ?? 0;
  if (seq === m.pointsSeq) return;
  const records = all<{ id: string; data: string; updated_at: number }>("SELECT id, data, updated_at FROM records WHERE user_id = ? AND collection = 'activity' AND deleted = 0", m.userId)
    .map((r): LogRecord => ({ id: r.id, data: JSON.parse(r.data), updatedAt: r.updated_at }));
  const prefs = one<{ data: string }>("SELECT data FROM records WHERE user_id = ? AND collection = 'prefs' AND id = 'game' AND deleted = 0", m.userId);
  const p = prefs ? (JSON.parse(prefs.data) as { clearedAt?: number; goal?: number }) : {};
  m.points = fold(records, { today, clearedAt: p.clearedAt, goal: p.goal ?? 1, content: gameContent() }).points;
  m.pointsSeq = seq;
}

function dayParam(req: FastifyRequest): string {
  const d = String((req.query as { day?: string }).day ?? '');
  return isGroupDay(d) ? d : String(dayOf(now()));
}

/**
 * Turning the game Off also takes a person off the group page. Their device leaves when it is next online, and the
 * server does the same as soon as their setting reaches it, so the list never shows someone who turned it off.
 * Only a setting changed after they joined counts, so joining just after turning it back on is not undone by a slow sync.
 */
function turnedOff(userId: string): boolean {
  const r = one<{ data: string; updated_at: number; joined_at: number }>(
    "SELECT r.data, r.updated_at, m.joined_at FROM records r JOIN group_members m ON m.user_id = r.user_id WHERE r.user_id = ? AND r.collection = 'prefs' AND r.id = 'game' AND r.deleted = 0",
    userId,
  );
  if (!r || r.updated_at < r.joined_at) return false;
  try {
    return (JSON.parse(r.data) as { mode?: string }).mode === 'off';
  } catch {
    return false;
  }
}

/** Count everyone for the open goal, take off anyone who turned the game Off, mark the goal reached if the total has met the target, and save. */
function bringUpToDate(today: string) {
  const goal = openGoal();
  const members = loadMembers();
  for (const m of members) {
    if (goal) recount(goal, m, chaptersIn(m.userId, goal.startDay, goal.endDay));
    refreshPoints(m, Number(today));
  }
  const off = members.filter((m) => turnedOff(m.userId)).map((m) => m.userId);
  for (const id of off) leaveGroup(goal, members, id);
  if (goal) settleGoal(goal, members, today);
  tx(() => {
    if (goal) saveGoal(goal, off.length > 0);
    for (const id of off) run('DELETE FROM group_members WHERE user_id = ?', id);
    for (const m of members) run('UPDATE group_members SET counted = ?, points = ?, points_seq = ? WHERE user_id = ?', m.counted, m.points, m.pointsSeq, m.userId);
  });
  return { goal, members };
}

/**
 * Count everyone first, so chapters a person synced since the page was last asked for are in their count when they go.
 * Otherwise a leaver's newest reading would be lost, and with an account removal its records go too.
 */
function countBeforeLeaving(userId: string, today: string) {
  if (one('SELECT 1 AS x FROM group_members WHERE user_id = ?', userId)) bringUpToDate(today);
}

/** Someone leaves. What they added stays in the total, and one number is kept so that joining again adds nothing. */
function leave(userId: string, today: string) {
  countBeforeLeaving(userId, today);
  const goal = openGoal();
  const members = loadMembers();
  if (!leaveGroup(goal, members, userId)) return;
  tx(() => {
    if (goal) saveGoal(goal, true);
    run('DELETE FROM group_members WHERE user_id = ?', userId);
  });
}

/** An account is about to be removed. What they added stays in the total, and no number is kept for them. */
export function leaveOnDelete(userId: string) {
  countBeforeLeaving(userId, String(dayOf(now())));
  const goal = openGoal();
  const members = loadMembers();
  if (!removeAccount(goal, members, userId)) return;
  tx(() => {
    if (goal) saveGoal(goal, true);
    run('DELETE FROM group_members WHERE user_id = ?', userId);
  });
}

export async function groupRoutes(app: FastifyInstance) {
  app.get('/api/v1/group', async (req) => {
    const u = requireUser(req);
    if (!groupOn()) throw notFound('The group page');
    const today = dayParam(req);
    const { goal, members } = bringUpToDate(today);
    const week = groupWeekOf(today);
    const counts: Record<string, number> = {};
    if (members.some((m) => m.userId === u.id)) for (const m of members) counts[m.userId] = chaptersIn(m.userId, week.start, week.end);
    const page = pageFor(u.id, true, goal, members, counts, today)!;
    const goals = all<GoalRow>('SELECT * FROM group_goals WHERE reached_day IS NOT NULL').map((r) => toGoal(r));
    return { ...page, credits: creditsFor(u.id, goals) };
  });

  app.post('/api/v1/group/join', async (req) => {
    const u = requireUser(req);
    if (!groupOn()) throw notFound('The group page');
    const goal = openGoal();
    const members = loadMembers();
    if (members.some((m) => m.userId === u.id)) return { ok: true };
    // Someone coming back starts from the number they left with, so the total does not move.
    const m = joinGroup(goal, members, u.id, u.displayName);
    tx(() => {
      if (goal) saveGoal(goal, true);
      run('INSERT INTO group_members(user_id, joined_at, counted) VALUES(?, ?, ?) ON CONFLICT(user_id) DO NOTHING', u.id, now(), m.counted);
    });
    return { ok: true };
  });

  app.post('/api/v1/group/leave', async (req) => {
    const u = requireUser(req);
    if (!groupOn()) throw notFound('The group page');
    leave(u.id, dayParam(req));
    return { ok: true };
  });

  // The admin's view: the goal, its total and a head count. Never a name.
  app.get('/api/v1/admin/group', async (req) => {
    requireAdmin(req);
    const today = dayParam(req);
    const { goal, members } = bringUpToDate(today);
    return {
      enabled: getSettings().together.enabled,
      levels: getSettings().levels.enabled,
      people: members.length,
      goal: goal ? { id: goal.id, name: goal.name, target: goal.target, total: goalTotal(goal, members), startDay: goal.startDay, endDay: goal.endDay, reachedDay: goal.reachedDay, state: goalState(goal, today) } : null,
      suggestions: goalSuggestions(members.length),
    };
  });

  const day = z.string().refine(isGroupDay, 'A day is eight digits, such as 20270103.');
  app.put('/api/v1/admin/group/goal', async (req) => {
    requireAdmin(req);
    const body = parse(
      z.object({
        name: z.string().trim().min(1).max(80),
        target: z.number().int().min(1).max(10_000_000),
        startDay: day,
        endDay: day.nullable().optional(),
        /** Start a new goal in place of the open one. Without it, the open goal is changed. */
        replace: z.boolean().optional(),
      }).refine((b) => !b.endDay || b.endDay >= b.startDay, 'The end day comes before the start day.'),
      req.body,
    );
    const cur = openGoal();
    const at = now();
    if (cur && !body.replace) {
      tx(() => {
        run('UPDATE group_goals SET name = ?, target = ?, start_day = ?, end_day = ? WHERE id = ?', body.name, body.target, body.startDay, body.endDay ?? null, cur.id);
        // A new start day changes what counts, so counting starts again from that day.
        if (cur.startDay !== body.startDay) {
          run('UPDATE group_goals SET carried = 0 WHERE id = ?', cur.id);
          run('UPDATE group_members SET counted = 0');
          run('DELETE FROM group_left WHERE goal_id = ?', cur.id);
        }
      });
      audit(req, 'group.goal_changed', { id: cur.id, name: body.name, target: body.target });
      return { id: cur.id };
    }
    const g = newGoal(newId(), body.name, body.target, body.startDay, body.endDay ?? null);
    tx(() => {
      if (cur) {
        run('UPDATE group_goals SET closed_at = ? WHERE id = ?', at, cur.id);
        run('DELETE FROM group_left WHERE goal_id = ?', cur.id);
      }
      run('INSERT INTO group_goals(id, name, target, start_day, end_day, created_at) VALUES(?, ?, ?, ?, ?, ?)', g.id, g.name, g.target, g.startDay, g.endDay, at);
      run('UPDATE group_members SET counted = 0');
    });
    audit(req, 'group.goal_set', { id: g.id, name: g.name, target: g.target });
    return { id: g.id };
  });

  app.delete('/api/v1/admin/group/goal', async (req) => {
    requireAdmin(req);
    const cur = openGoal();
    if (!cur) throw notFound('The goal');
    tx(() => {
      run('UPDATE group_goals SET closed_at = ? WHERE id = ?', now(), cur.id);
      run('DELETE FROM group_left WHERE goal_id = ?', cur.id);
    });
    audit(req, 'group.goal_ended', { id: cur.id, name: cur.name });
    return { ok: true };
  });

  // ---------------------------------------------------------------- prayer requests

  /** Whether this person may see and share prayer requests: the page is on and they joined it. */
  function prayerMember(userId: string) {
    if (!groupOn()) throw notFound('The group page');
    if (!one('SELECT 1 FROM group_members WHERE user_id = ?', userId)) throw new HttpError(403, 'not_joined', 'Join the group page to see and share prayer requests.');
  }

  app.get('/api/v1/group/prayers', async (req) => {
    const u = requireUser(req);
    prayerMember(u.id);
    const today = dayParam(req);
    const rows = all<{ id: string; user_id: string; display_name: string; text: string; ref: string | null; created_at: number; updated_at: number; answered_at: number | null; answer: string | null; prayed: number; mine_today: number }>(
      `SELECT p.*, u.display_name,
        (SELECT COUNT(DISTINCT user_id) FROM group_prayed WHERE prayer_id = p.id) AS prayed,
        (SELECT COUNT(*) FROM group_prayed WHERE prayer_id = p.id AND user_id = ? AND day = ?) AS mine_today
       FROM group_prayers p JOIN users u ON u.id = p.user_id JOIN group_members m ON m.user_id = p.user_id
       ORDER BY (p.answered_at IS NOT NULL), p.updated_at DESC LIMIT 200`,
      u.id, today,
    );
    return {
      prayers: rows.map((r) => ({
        id: r.id, name: r.display_name, mine: r.user_id === u.id, text: r.text, ref: r.ref, createdAt: r.created_at, answeredAt: r.answered_at, answer: r.answer, prayed: r.prayed, prayedToday: r.mine_today > 0,
      })),
    };
  });

  // Share one of my prayers, or update it. The id is the prayer's id in my own list, so changes follow it.
  app.put('/api/v1/group/prayers/:id', async (req) => {
    const u = requireUser(req);
    prayerMember(u.id);
    const { id } = req.params as { id: string };
    if (!/^[\w-]{6,60}$/.test(id)) throw notFound('That prayer');
    const body = parse(z.object({ text: z.string().trim().min(1).max(600), ref: z.string().trim().max(80).nullish(), answeredAt: z.number().int().nullish(), answer: z.string().trim().max(600).nullish() }), req.body);
    const owner = one<{ user_id: string }>('SELECT user_id FROM group_prayers WHERE id = ?', id);
    if (owner && owner.user_id !== u.id) throw notFound('That prayer');
    const at = now();
    run(
      `INSERT INTO group_prayers(id, user_id, text, ref, created_at, updated_at, answered_at, answer) VALUES(?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET text = excluded.text, ref = excluded.ref, updated_at = excluded.updated_at, answered_at = excluded.answered_at, answer = excluded.answer`,
      id, u.id, body.text, body.ref ?? null, at, at, body.answeredAt ?? null, body.answer ?? null,
    );
    return { ok: true };
  });

  // Stop sharing a prayer. Its writer can, and so can an admin.
  app.delete('/api/v1/group/prayers/:id', async (req) => {
    const u = requireUser(req);
    const { id } = req.params as { id: string };
    const row = one<{ user_id: string; text: string }>('SELECT user_id, text FROM group_prayers WHERE id = ?', id);
    if (!row) return { ok: true };
    if (row.user_id !== u.id && u.role !== 'admin') throw notFound('That prayer');
    run('DELETE FROM group_prayers WHERE id = ?', id);
    if (row.user_id !== u.id) audit(req, 'group.prayer_removed', { id });
    return { ok: true };
  });

  // "I prayed": once a day for each person, and never shown with names.
  app.post('/api/v1/group/prayers/:id/prayed', async (req) => {
    const u = requireUser(req);
    prayerMember(u.id);
    const { id } = req.params as { id: string };
    if (!one('SELECT 1 FROM group_prayers WHERE id = ?', id)) throw notFound('That prayer');
    run('INSERT INTO group_prayed(prayer_id, user_id, day) VALUES(?, ?, ?) ON CONFLICT DO NOTHING', id, u.id, dayParam(req));
    return { ok: true };
  });
}
