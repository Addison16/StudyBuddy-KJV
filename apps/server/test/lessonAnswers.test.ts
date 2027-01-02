import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { parseRef } from '@sb/shared';
import type { Content } from '../src/library';
import { checkStudyRefs, studySchema } from '../src/routes/studies';

const path = join(import.meta.dirname, '../library/content.json');

it.skipIf(!existsSync(path))('pairs each Dinx discussion with its KJV reading, practice answer and original timestamp', () => {
  const { studies, answers }: Content = JSON.parse(readFileSync(path, 'utf8'));
  const objections = ['John 14:28', 'Mark 13:32', 'John 17:3', 'Matthew 26:39', 'John 20:17', 'Mark 10:18'];
  const times = [69, 94, 121, 137, 153, 185];
  for (const id of ['does-jesus-have-to-be-god', 'questions-christians-hear']) {
    const study = studySchema.parse(studies.find(s => s.id === id));
    expect(checkStudyRefs(study)).toEqual([]);
    expect(study.sessions).toHaveLength(6);
    for (const [i, { blocks }] of study.sessions.entries()) {
      const matches = answers.filter(a => a.deeper.study === id && a.deeper.session === i + 1);
      expect(matches).toHaveLength(1);
      const [answer] = matches;
      expect(answer.say).toBeTruthy();
      expect(answer.pushbacks.length).toBeGreaterThan(0);
      expect(blocks.some(b => b.type === 'check' && b.explain)).toBe(true);
      expect(blocks.some(b => b.type === 'reflect')).toBe(true);
      const links = answer.evidence.filter(e => e.label === 'Commentary');
      expect(links.length).toBeGreaterThan(0);
      for (const link of links) {
        const time = link.source.match(/Dinx the Puppet · .+ · (\d+):(\d\d)$/);
        expect(time).toBeTruthy();
        const url = new URL(link.url!);
        expect(url.origin + url.pathname).toBe('https://www.youtube.com/watch');
        expect(url.searchParams.get('t')).toBe(Number(time![1]) * 60 + Number(time![2]) + 's');
      }
      if (id === 'does-jesus-have-to-be-god') {
        const verse = parseRef(objections[i])!.start;
        const includes = (ref: string) => {
          const range = parseRef(ref)!;
          return range.start <= verse && range.end >= verse;
        };
        expect(blocks.some(b => b.type === 'read' && includes(b.ref))).toBe(true);
        expect(answer.bible.some(b => includes(b.ref))).toBe(true);
        expect(links[0].url).toBe('https://www.youtube.com/watch?v=hRNK6ypze2U&t=' + times[i] + 's');
      }
    }
  }
});
