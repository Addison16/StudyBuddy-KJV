import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { cites, sections } from './build-timeline';
import { ageOf, fmtYear, type Timeline } from '../shared/src/timeline';

const here = dirname(fileURLToPath(import.meta.url));

describe('reading the Annals', () => {
  it('reads year headings, including ones the OCR misread', () => {
    const s = sections('la AM, 710 JP, 4004 BC\n text \n2513b AM, 3223 JP, 1491 BC\n4028 AM, 4738 JP, 25 AD');
    expect(s.map((x) => [x.am, x.year])).toEqual([[1, -4004], [2513, -1491], [4028, 25]]);
  });
  it('reads references, with chapter ranges and a book carried on', () => {
    const c = cites('assistant. Ac 7:30,35 Ex 3-4:1,18 and Ex 4:18,31 18:1,6 then IKi 6:1 and {Lu 2:8-20}');
    expect(c.map((x) => `${x.book} ${x.ch}`)).toEqual(['ACT 7', 'EXO 3', 'EXO 4', 'EXO 4', 'EXO 18', '1KI 6', 'LUK 2']);
  });
});

describe('the timeline', () => {
  it('names years and ages as Ussher did', () => {
    expect(fmtYear(-4004)).toBe('4004 BC');
    expect(fmtYear(33)).toBe('AD 33');
    expect(ageOf(1656).name).toBe('The first age');
    expect(ageOf(1657).name).toBe('The second age');
    expect(ageOf(4000).name).toBe('The seventh age');
  });
  const built = join(here, '../../apps/server/library/timeline.json');
  it.skipIf(!existsSync(built))('dates creation, the flood and the exodus by Ussher, in order', () => {
    const t = JSON.parse(readFileSync(built, 'utf8')) as Timeline;
    const by = (title: string) => t.events.find((e) => e.title.includes(title))!;
    expect(by('creates the heaven').year).toBe(-4004);
    expect(by('flood begins').am).toBe(1656);
    expect(by('Red Sea').year).toBe(-1491);
    expect(by('Jesus is baptized').year).toBe(27);
    expect(by('Jesus is crucified').am).toBe(4036);
    expect(t.events.filter(e => e.year === 33).every(e => e.am === 4036)).toBe(true);
    expect(t.events.every(e => e.year !== 0)).toBe(true);
    for (let i = 1; i < t.events.length; i++) expect(t.events[i].am).toBeGreaterThanOrEqual(t.events[i - 1].am);
  });
});
