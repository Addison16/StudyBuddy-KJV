import { existsSync, readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import type { OTTexts, OTSource } from '../shared/src/ot-texts';
import { verseCount } from '../shared/src/refs';
import { ageGreek, antiochene, robker } from '../../apps/web/src/lib/antiochene';
import { peshittaEnglish } from '../../apps/web/src/lib/peshitta';
import { readSource } from './ot-texts-lib';

const verse = (src: OTSource, b: string, c: number, n: string) => src[b][c].find(([v]) => v === n)?.[1];

describe('Ahaziah readings', () => {
  it('keeps all 61 verses per draft and the identity of each witness', () => {
    for (const text of [antiochene, peshittaEnglish]) {
      for (const [b, num, c] of [['2KI', 12, 8], ['2CH', 14, 21], ['2CH', 14, 22]] as const) {
        expect(text[b][c]).toHaveLength(verseCount(num, c));
        expect(text[b][c].every(([label, s], i) => label === String(i + 1) && !!s)).toBe(true);
      }
      for (const v of [verse(text, '2KI', 8, '26'), verse(text, '2CH', 22, '2')]) {
        expect(v).toContain('twenty-two years old');
        expect(v).toContain('one year in Jerusalem');
        expect(v).toContain(text === antiochene ? 'daughter of Ahab' : 'daughter of Omri');
      }
    }
    expect(verse(peshittaEnglish, '2CH', 22, '3')).toContain('son of Ahab’s sister');
    expect(ageGreek[14022002]).toMatch(/εἴκοσι καὶ δύο.*ἐνιαυτὸν ἕνα/);
    expect(new Set(robker.map(r => r[1])).size).toBe(16);
  });
  it('retains textual words, missing labels and lettered additions without merging footnotes', () => {
    const sample = String.raw`\id EST
\c 1
\v 1 text \add supplied\add*\f + \ft note\f*
\v 1b more
\v 3 third`;
    expect(readSource(sample)[1]).toEqual([['1', 'text supplied'], ['1b', 'more'], ['3', 'third']]);
    expect(() => readSource(sample + '\n\\v 3 duplicate')).toThrow();
  });
});

const pack = new URL('../../apps/server/library/ot-texts.json.gz', import.meta.url);
describe.skipIf(!existsSync(pack))('built offline comparison pack', () => {
  const data: OTTexts = existsSync(pack) && JSON.parse(gunzipSync(readFileSync(pack)).toString());
  it('keeps 39 books per source and preserves the competing readings', () => {
    for (const text of [data.jps, data.hebrew, data.brenton, data.greek, data.syriac]) expect(Object.keys(text)).toHaveLength(39);
    expect(verse(data.jps, '2CH', 22, '2')).toMatch(/Forty and two.*one year/);
    expect(verse(data.brenton, '2CH', 22, '2')).toMatch(/twenty years old.*one year/);
    expect(verse(data.greek, '2CH', 22, '2')).toMatch(/εἴκοσι Ὀχοζίας.*ἐνιαυτὸν ἕνα/);
    expect(verse(data.syriac, '2CH', 22, '2')).toMatch(/ܥܣܪܝܢ ܗܘܐ ܘܬܪܬܝܢ.*ܘܫܢܬܐ ܚܕܐ/);
    expect(verse(data.jps, '2KI', 8, '26')).toMatch(/Two and twenty/i);
    expect(verse(data.jps, '1KI', 22, '51')).toMatch(/Ahaziah.*two years/);
    expect(verse(data.brenton, '1KI', 22, '52')).toMatch(/Ochozias.*two years/);
  });
  it('links changed numbers and leaves omissions unpaired', () => {
    const { hebrew, brenton } = data.locations;
    expect(hebrew[11022051]).toBe('22:52');
    expect(brenton[11022051]).toBe('22:52');
    expect(hebrew[39004001]).toBe('3:19');
    expect(hebrew[19051001]).toBe('51:3');
    expect(data.syriac.PSA[51][0][0]).toBe('3');
    expect(brenton[19023001]).toBe('22:1');
    expect(brenton[16001001]).toBe('11:1');
    expect(brenton[17001001]).toBe('1:1s');
    expect(brenton[27003024]).toBe('3:91');
    expect(brenton[20030001]).toBeNull();
    expect(brenton[14022002]).toBeUndefined();
  });
});
