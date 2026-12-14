import { describe, expect, it } from 'vitest';
import { formatPassage, parseRef, vid } from '@sb/shared';
import { parseCommentary } from '../src/lib/parseCommentary';
import { documents, historyEvents, patriarchs } from '../src/lib/history';
import { moveMap } from '../src/components/PlaceMap';

describe('private commentary imports', () => {
  it('preserves commas, multiline fields and plain text that looks like markup', () => {
    const p = parseCommentary('\uFEFFref,text\r\n"John 3:16-18","look, ""here""\n<script>literal</script>"\r\nJohn 3:17,second note');
    expect(p.notes.map(format => formatPassage(format))).toEqual(['John 3:16-18', 'John 3:17']);
    expect(p.notes[0].text).toBe('look, "here"\n<script>literal</script>');
  });
  it('accepts exported arrays, a named collection, TSV and paste', () => {
    for (const data of ['[{"ref":"John 3:16","text":"A"}]', '{"notes":[{"reference":"John 3:16","note":"A"}]}',
      'Reference\tNote\nJohn 3:16\tA', 'John 3:16 | A']) {
      expect(parseCommentary(data).notes[0]).toMatchObject({ start: vid(43,3,16), end: vid(43,3,16), text: 'A' });
    }
  });
  it('reports malformed, empty and non-KJV rows and never falls back to verse one', () => {
    const p = parseCommentary('ref,text\nJohn 3:16,ok\nJohn 3,chapter\nJohn 3:37,no\nJohn 3:16,\nBad,row,here');
    expect(p.skipped).toBe(4);
    expect(p.notes).toHaveLength(1);
    expect(() => parseCommentary('John 3:16,"unclosed')).toThrow();
    expect(() => parseCommentary('%PDF-1.5')).toThrow();
    expect(() => parseCommentary('{"notes":[{"ref":"John 3:16","end":"Mark 1:1","text":"wrong"}]}')).toThrow();
  });
  it('uses the source work to match Logia references to KJV numbering', () => {
    const p = parseCommentary(['work,start,end,text',
      'spurgeon-psalms,PSA.3.9,PSA.3.9,one',
      'spurgeon-psalms,PSA.51.10,PSA.51.10,two',
      'spurgeon-psalms,PSA.68.1,PSA.68.1,three',
      'keil-genesis,GEN.32.23,GEN.32.33,four',
      'jfb-genesis,GEN.32.1,GEN.32.1,five',
      'calvin,JHN.3.16,JHN.3.17,six',
    ].join('\n'));
    expect(p.notes.map(n => formatPassage(n))).toEqual([
      'Psalms 3:8', 'Psalms 51:8', 'Psalms 68:1', 'Genesis 32:22-32', 'Genesis 32:1', 'John 3:16-17',
    ]);
  });
});

it('gives every historical entry a source, a signed year and a valid passage if linked', () => {
  for (const entry of [...documents, ...historyEvents]) {
    expect(entry.year).not.toBe(0);
    expect(new URL(entry.href).protocol).toBe('https:');
    if (entry.ref) expect(parseRef(entry.ref), entry.ref).not.toBeNull();
  }
  expect(documents.every(d => d.topic && d.method !== 'Historical event')).toBe(true);
  expect(patriarchs.every(p => parseRef(p.ref))).toBe(true);
  expect(patriarchs.at(-1)!.start + 600).toBe(1656);
});

it('pans and zooms around the two moving fingers without slipping at the zoom limit', () => {
  const world = { x: 0, y: 0, w: 100, h: 100 };
  const view = { x: 10, y: 10, w: 20, h: 30 };
  const start = { x: .25, y: .4 }, end = { x: .6, y: .6 };
  const moved = moveMap(view, world, start, end, .5);
  expect(moved.x + end.x * moved.w).toBeCloseTo(15);
  expect(moved.y + end.y * moved.h).toBeCloseTo(22);
  const limit = moveMap(moved, world, end, end, .001);
  expect(moveMap(limit, world, end, end, .2)).toEqual(limit);
});
