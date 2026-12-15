import { existsSync, readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { APOCRYPHA, firstWritingsVerse, WRITINGS, WRITINGS_PACK, type BiblePack, type WritingsPack } from '../shared/src/index';
import { guides, studyRows } from '../../apps/web/src/lib/writings';

const path = (id: string) => new URL(`../../apps/server/library/${id}.json.gz`, import.meta.url);
const read = (id: string) => JSON.parse(gunzipSync(readFileSync(path(id))).toString('utf8'));

describe.skipIf(!existsSync(path(WRITINGS_PACK)))('built study-only texts', () => {
  const pack = existsSync(path(WRITINGS_PACK)) ? read(WRITINGS_PACK) as WritingsPack : {};
  it('keeps complete original spelling readings apart from the 66 books', () => {
    for (const id of ['av1611', 'dra']) {
      const bible = read(id) as BiblePack;
      expect(Object.keys(bible.text)).toHaveLength(66);
      expect(WRITINGS.some(book => book.id in bible.text)).toBe(false);
    }
    expect(APOCRYPHA.flatMap(b => pack[b.id].flat())).toHaveLength(5705);
    expect(pack.TOB[11][8]).toContain('shall purge away all sinne');
    expect(pack.SIR[2][29]).toContain('almes maketh an attonement');
    expect(pack['2MA'][11][43]).toContain('pray for the dead');
    expect(pack.ESG.map(c => c.length)).toEqual([10,12,6,18,19,16,24]);
    expect(pack.ESG[0][0]).toContain('Mardocheus');
    expect(pack.ESG[4][0]).toContain('QUeene Esther');
    expect(pack.ENO[0][8]).toMatch(/^9\. And behold!/);
    expect(pack.ENO[21].join(' ')).toContain('to receive them till the day');
    expect(pack.JUB[5][31]).toContain('three hundred and sixty-four');
    expect(pack.JSH[87][63]).toContain('the sun stood still');
  });
  it('has all chapters and the exact passages used in the guides', () => {
    for (const b of WRITINGS) {
      const chapters = pack[b.id];
      expect(chapters, b.name).toHaveLength(b.chapters);
      expect(new Set(chapters.map(ch => ch.join(' '))).size).toBe(b.chapters);
      const [ch, start, end] = guides[b.id].passage;
      const passage = studyRows(b, chapters);
      expect(passage.length, b.name).toBeGreaterThan(0);
      if (start) {
        expect(start).toBeGreaterThanOrEqual(firstWritingsVerse(b, ch));
        expect(passage, b.name).toHaveLength((end ?? start) - start + 1);
      }
    }
  });
});
