// The group goal rules. A port of the plan's test-together.js.
import { describe, expect, it } from 'vitest';
import {
  addGroupDays, chapterRange, countChapters, creditsFor, goalState, goalSuggestions, goalTotal, groupWeekOf, isGroupDay, joinGroup, leaveGroup,
  newGoal, pageFor, recount, removeAccount, replaceGoal, settleGoal, type GroupMember,
} from './together';

describe('days and weeks', () => {
  it('runs weeks from Sunday to Saturday, across months and years', () => {
    expect(groupWeekOf('20270103')).toEqual({ start: '20270103', end: '20270109' });
    expect(groupWeekOf('20270109').start).toBe('20270103');
    expect(groupWeekOf('20270101')).toEqual({ start: '20261227', end: '20270102' });
    expect(isGroupDay('20280229') && !isGroupDay('20270229') && !isGroupDay('2027013')).toBe(true);
    expect(addGroupDays('20270131', 1)).toBe('20270201');
    expect(addGroupDays('20270301', -1)).toBe('20270228');
  });
});

describe('counting chapters', () => {
  const log = ['c:20270102:JHN:21', 'c:20270103:JHN:1', 'c:20270103:JHN:2', 'c:20270109:JHN:3', 'c:20270110:JHN:4', 'r:JHN:5', 's:meet-jesus:1', 'g:20270103', 'c:20270103:JHN:1'];
  it('counts chapters read in the app by their day, and nothing else', () => {
    expect(countChapters(log, '20270103', '20270109')).toBe(3);
    expect(countChapters(['r:JHN:5', 'r:GEN:1'], '20270101', '20271231')).toBe(0);
    expect(countChapters(log, '20270102', '20270110')).toBe(5);
    expect(countChapters(log, '20270103', null)).toBe(4);
    expect(countChapters(['c:20270103:PSA:23', 'c:20270104:PSA:23'], '20270103', '20270104')).toBe(2);
    expect(chapterRange('20270103', '20270109')).toEqual({ from: 'c:20270103:', to: 'c:20270109;' });
    expect(countChapters(['c:20270109:1SA:17', 'c:20270109:3JN:1', 'c:20270110:1SA:1'], '20270103', '20270109')).toBe(2);
  });
});

describe('a goal from start to finish', () => {
  it('never drops, credits those joined with a chapter, and starts again with a new goal', () => {
    const members: GroupMember[] = [];
    const goal = newGoal('g1', 'Read 20 chapters together', 20, '20270103', '20270131');
    const ann = joinGroup(goal, members, 'u-ann', 'Ann');
    const ben = joinGroup(goal, members, 'u-ben', 'ben');
    const cy = joinGroup(goal, members, 'u-cy', 'Cy');
    expect(joinGroup(goal, members, 'u-ann', 'Ann')).toBe(ann);
    expect(members).toHaveLength(3);
    recount(goal, ann, 6);
    recount(goal, ben, 4);
    recount(goal, cy, 0);
    expect(goalTotal(goal, members)).toBe(10);
    expect(goalState(goal, '20270110')).toBe('open');
    expect(settleGoal(goal, members, '20270110')).toBe(false);

    // Ben clears his reading history. His count falls to nothing, and the total stays.
    recount(goal, ben, 0);
    expect([goalTotal(goal, members), goal.carried, ben.counted]).toEqual([10, 4, 0]);
    recount(goal, ben, 3);
    expect(goalTotal(goal, members)).toBe(13);

    // Ben leaves. His row goes, and what he added stays.
    expect(leaveGroup(goal, members, 'u-ben')).toBe(true);
    expect(members.map((m) => m.userId)).toEqual(['u-ann', 'u-cy']);
    expect([goalTotal(goal, members), goal.carried]).toEqual([13, 7]);
    expect(leaveGroup(goal, members, 'u-ben')).toBe(false);
    expect(goalTotal(goal, members)).toBe(13);

    recount(goal, ann, 13);
    expect(goalTotal(goal, members)).toBe(20);
    expect(settleGoal(goal, members, '20270120')).toBe(true);
    expect(goal.reachedDay).toBe('20270120');
    expect(settleGoal(goal, members, '20270121')).toBe(false);
    expect(goal.reachedDay).toBe('20270120');
    expect(goal.credits).toEqual(['u-ann']);
    expect(goalState(goal, '20270205')).toBe('reached');
    recount(goal, ann, 15);
    expect(goalTotal(goal, members)).toBe(22);

    const dee = joinGroup(goal, members, 'u-dee', 'Dee');
    recount(goal, dee, 9);
    expect(creditsFor('u-dee', [goal])).toEqual([]);
    expect(creditsFor('u-ann', [goal])).toEqual([{ id: 'o:g1', name: 'Read 20 chapters together', target: 20, reachedDay: '20270120' }]);

    const next = replaceGoal(members, newGoal('g2', 'The Gospels', 267, '20270201', null));
    expect(members.every((m) => m.counted === 0)).toBe(true);
    expect(goalTotal(next, members)).toBe(0);
    expect(creditsFor('u-ann', [goal, next])).toHaveLength(1);
    expect(goalState(next, '20991231')).toBe('open');
  });
  it('ends a goal the day after its end day, and still counts reading synced late', () => {
    const members: GroupMember[] = [];
    const goal = newGoal('g3', 'By the end of March', 100, '20270301', '20270331');
    recount(goal, joinGroup(goal, members, 'u1', 'One'), 40);
    expect(goalState(goal, '20270331')).toBe('open');
    expect(goalState(goal, '20270401')).toBe('ended');
    recount(goal, members[0], 100);
    expect(settleGoal(goal, members, '20270402')).toBe(true);
    expect(goalState(goal, '20270402')).toBe('reached');
  });
});

describe('leaving and coming back', () => {
  it('keeps one number for a person who leaves, so leaving and joining again adds nothing', () => {
    const members: GroupMember[] = [];
    const goal = newGoal('g4', 'A hundred chapters', 100, '20270103', null);
    const ann = joinGroup(goal, members, 'u-ann', 'Ann');
    let ben = joinGroup(goal, members, 'u-ben', 'Ben');
    recount(goal, ann, 6);
    recount(goal, ben, 4);

    leaveGroup(goal, members, 'u-ben');
    expect([goal.left['u-ben'], goal.carried, goalTotal(goal, members)]).toEqual([4, 4, 10]);
    ben = joinGroup(goal, members, 'u-ben', 'Ben');
    expect([goalTotal(goal, members), ben.counted, goal.carried]).toEqual([10, 4, 0]);
    expect(Object.keys(goal.left)).toHaveLength(0);
    recount(goal, ben, 4);
    expect([goalTotal(goal, members), ben.counted]).toEqual([10, 4]);

    // Ben leaves, reads two more chapters while away, and comes back.
    leaveGroup(goal, members, 'u-ben');
    ben = joinGroup(goal, members, 'u-ben', 'Ben');
    recount(goal, ben, 6);
    expect([goalTotal(goal, members), goal.carried]).toEqual([12, 0]);

    for (let i = 0; i < 25; i++) {
      leaveGroup(goal, members, 'u-ben');
      ben = joinGroup(goal, members, 'u-ben', 'Ben');
      recount(goal, ben, 6);
    }
    expect([goalTotal(goal, members), goal.carried, members.length]).toEqual([12, 0, 2]);

    // Ben leaves, clears his reading history while away, and comes back.
    leaveGroup(goal, members, 'u-ben');
    ben = joinGroup(goal, members, 'u-ben', 'Ben');
    recount(goal, ben, 0);
    expect([goalTotal(goal, members), goal.carried, ben.counted]).toEqual([12, 6, 0]);

    // While Ben is away, nothing about him is sent to anyone.
    recount(goal, ben, 2);
    leaveGroup(goal, members, 'u-ben');
    const page = pageFor('u-ann', true, goal, members, {}, '20270110')!;
    expect([page.people, page.members!.length, page.goal!.total]).toEqual([1, 1, 14]);
    expect(JSON.stringify(page)).not.toMatch(/u-ben|Ben|left/);
    expect(pageFor('u-ben', true, goal, members, {}, '20270110')!.joined).toBe(false);

    // The goal is reached while Ben is away.
    recount(goal, ann, 92);
    expect(settleGoal(goal, members, '20270120')).toBe(true);
    expect(goal.credits).toEqual(['u-ann']);
    ben = joinGroup(goal, members, 'u-ben', 'Ben');
    expect(creditsFor('u-ben', [goal])).toEqual([]);
    expect([goalTotal(goal, members), ben.counted]).toEqual([100, 2]);

    joinGroup(goal, members, 'u-cy', 'Cy');
    leaveGroup(goal, members, 'u-cy');
    expect('u-cy' in goal.left).toBe(false);
    expect(goalTotal(goal, members)).toBe(100);

    // Accounts are removed.
    expect(removeAccount(goal, members, 'u-ben')).toBe(true);
    expect('u-ben' in goal.left).toBe(false);
    expect([goalTotal(goal, members), members.length]).toEqual([100, 1]);
    const dee = joinGroup(goal, members, 'u-dee', 'Dee');
    recount(goal, dee, 5);
    leaveGroup(goal, members, 'u-dee');
    expect(goal.left['u-dee']).toBe(5);
    expect(removeAccount(goal, members, 'u-dee')).toBe(true);
    expect(Object.keys(goal.left)).toHaveLength(0);
    expect(goalTotal(goal, members)).toBe(105);
    expect(removeAccount(goal, members, 'u-nobody')).toBe(false);
    expect(goalTotal(goal, members)).toBe(105);

    // A new goal starts clean.
    recount(goal, joinGroup(goal, members, 'u-eve', 'Eve'), 3);
    leaveGroup(goal, members, 'u-eve');
    const next = replaceGoal(members, newGoal('g5', 'The next goal', 50, '20270201', null));
    const eve = joinGroup(next, members, 'u-eve', 'Eve');
    expect([Object.keys(next.left).length, next.carried, eve.counted, goalTotal(next, members)]).toEqual([0, 0, 0, 0]);
  });
  it('works with no goal set, and does not mistake an odd account id for a kept number', () => {
    const lone: GroupMember[] = [];
    joinGroup(null, lone, 'u-ann', 'Ann');
    expect(lone).toHaveLength(1);
    expect(leaveGroup(null, lone, 'u-ann')).toBe(true);
    expect(lone).toHaveLength(0);
    expect(removeAccount(null, lone, 'u-ann')).toBe(false);
    expect(joinGroup(newGoal('g6', 'Odd', 10, '20270101', null), [], 'constructor', 'C').counted).toBe(0);
  });
});

describe('who is sent what', () => {
  const members: GroupMember[] = [];
  const goal = newGoal('g1', 'Read 1,000 chapters together', 1000, '20270103', null);
  Object.assign(joinGroup(goal, members, 'u-ann', 'Ann'), { points: 1125, counted: 30 });
  Object.assign(joinGroup(goal, members, 'u-zed', 'Zed'), { points: 0, counted: 2 });
  Object.assign(joinGroup(goal, members, 'u-ben', 'ben'), { points: 30625, counted: 400 });
  const week = { 'u-ann': 5, 'u-ben': 21 };
  const page = (viewer: string, on: boolean) => pageFor(viewer, on, goal, members, week, '20270110');

  it('sends nothing with the group page off', () => {
    expect(page('u-ann', false)).toBeNull();
    expect(page('u-out', false)).toBeNull();
  });
  it('sends someone who has not joined the goal and a head count, never the list', () => {
    const out = page('u-out', true)!;
    expect([out.joined, out.people, out.goal!.total, out.goal!.target]).toEqual([false, 3, 432, 1000]);
    expect('members' in out).toBe(false);
    expect(JSON.stringify(out)).not.toMatch(/Ann|ben|Zed/);
  });
  it('sends someone who has joined the list, by name, with four facts a row', () => {
    const inn = page('u-ann', true)!;
    expect(inn.joined).toBe(true);
    expect(inn.members!.map((m) => m.name)).toEqual(['Ann', 'ben', 'Zed']);
    for (const m of inn.members!) expect(Object.keys(m).sort()).toEqual(['level', 'name', 'stage', 'weekChapters']);
    expect(inn.members).toEqual([
      { name: 'Ann', level: 10, stage: 'Sapling', weekChapters: 5 },
      { name: 'ben', level: 50, stage: 'Flourishing tree', weekChapters: 21 },
      { name: 'Zed', level: 1, stage: 'Seed', weekChapters: 0 },
    ]);
    expect(JSON.stringify(inn)).not.toMatch(/u-ann|u-ben|u-zed|points|counted|30625|:400[,}]/);
  });
  it('shows the list with no goal set', () => {
    const none = pageFor('u-ann', true, null, members, week, '20270110')!;
    expect(none.goal).toBeNull();
    expect(none.members).toHaveLength(3);
  });
  it('suggests round numbers for the size of the group', () => {
    expect(goalSuggestions(12).map((s) => s.chapters)).toEqual([1068, 3120, 14268]);
    expect(goalSuggestions(0)[1].chapters).toBe(260);
  });
});
