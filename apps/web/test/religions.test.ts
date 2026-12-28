import { describe, expect, it } from 'vitest';
import { isValidVerse, parseRef } from '@sb/shared';
import { byChurchId } from '../src/atlas/churchHistory';
import { faithSources, findMilestones, groupForChurch, groups, milestones, questions, traditions } from '../src/atlas/religions';

describe('world religions and KJV comparisons', () => {
  it('keeps the world chronology distinct from church descent and searches both year labels', () => {
    expect(new Set(traditions.map(item => item.id)).size).toBe(traditions.length);
    for (const [index, item] of milestones.entries()) {
      expect(item.year).not.toBe(0);
      if (index) expect(item.year).toBeGreaterThanOrEqual(milestones[index - 1].year);
      expect(faithSources[item.source]).toBeDefined();
      expect(byChurchId.has(item.faith.id)).toBe(false);
    }
    expect(findMilestones('622 CE').map(m => m.year)).toEqual([622]);
    expect(findMilestones('1500 BCE')).toEqual(findMilestones('1500 BC'));
    expect(findMilestones('1500 BC')[0].year).toBe(-1500);
    expect(findMilestones('Karbala').map(m => m.year)).toEqual([680]);
    expect(findMilestones('Bahai')).toHaveLength(2);
  });

  it('pairs every tradition with teaching, argument, sources and readable passages', () => {
    expect(new Set(groups.map(item => item.id)).size).toBe(groups.length);
    expect(new Set(questions.map(item => item.question.id)).size).toBe(questions.length);
    for (const faith of traditions) {
      expect(groups.some(g => g.id === faith.id && g.questions.length > 0)).toBe(true);
      expect(faith.dates.length).toBeGreaterThan(0);
      for (const key of faith.sources) expect(faithSources[key]).toBeDefined();
    }
    for (const [title, url] of Object.values(faithSources)) {
      expect(title.trim()).toBeTruthy();
      expect(new URL(url).protocol).toBe('https:');
    }
    for (const { group, question } of questions) {
      if (group.church) {
        expect(byChurchId.has(group.id)).toBe(true);
        expect(groupForChurch(group.id)).toBe(group);
      }
      expect(question.teaching && question.reason && question.excerpt).toBeTruthy();
      expect(question.sources.length).toBeGreaterThan(0);
      expect(question.refs.length).toBeGreaterThan(1);
      for (const key of question.sources) expect(faithSources[key]).toBeDefined();
      for (const ref of [question.verse, ...question.refs]) {
        const passage = parseRef(ref)!;
        expect(passage, ref).toBeTruthy();
        expect(isValidVerse(passage.start) && isValidVerse(passage.end), ref).toBe(true);
      }
    }
    expect(questions.find(item => item.question.id === 'islam-cross')?.question.evidence).toContain('Tacitus');
  });
});
