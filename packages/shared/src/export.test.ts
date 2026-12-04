import { describe, expect, it } from 'vitest';
import { buildExport, exportMarkdown, markWords } from './export';
import { vid } from './refs';

const TEXT: Record<number, string> = {
  [vid(43, 3, 16)]: 'For God so loved the world, that he gave his only begotten Son, that whosoever believeth in him should not perish, but have everlasting life.',
  [vid(1, 1, 1)]: 'In the beginning God created the heaven and the earth.',
  [vid(43, 14, 13)]: 'And whatsoever ye shall ask in my name, that will I do, that the Father may be glorified in the Son.',
};
const verse = (s: number, e?: number) => (e && e !== s ? `${TEXT[s]} …` : TEXT[s] ?? '');
const date = (t: number) => new Date(t).toISOString().slice(0, 10);

describe('exporting my study', () => {
  const e = buildExport({
    name: 'Ruth',
    notes: [
      { v: vid(43, 3, 16), text: 'The whole gospel in one verse.', tags: ['gospel'], createdAt: Date.UTC(2026, 0, 2) },
      { v: vid(1, 1, 1), text: 'God was there first.', createdAt: Date.UTC(2026, 0, 3) },
      { v: vid(1, 1, 2), text: '   ', createdAt: 0 },
    ],
    highlights: [
      { v: vid(43, 3, 16), from: 4, to: 7, text: 'God', color: 'sun' },
      { v: vid(43, 3, 16), from: 100, to: 116, text: 'everlasting life', color: 'sun' },
      { v: vid(1, 1, 1), color: 'sky' },
      { v: vid(1, 1, 3), color: null },
    ],
    bookmarks: [{ v: vid(1, 1, 1) }],
    prayers: [
      { text: 'For my sister', ref: 'John 14:13', createdAt: Date.UTC(2026, 1, 1), answeredAt: Date.UTC(2026, 2, 1), answer: 'She came home.' },
      { text: 'For the church', createdAt: Date.UTC(2026, 1, 5) },
    ],
    verse,
    parse: (r) => (r === 'John 14:13' ? { start: vid(43, 14, 13), end: vid(43, 14, 13) } : null),
    date,
    now: Date.UTC(2026, 11, 4),
  });

  it('puts notes and highlights in Bible order and leaves out empty ones', () => {
    expect(e.sections.map((s) => s.id)).toEqual(['notes', 'highlights', 'bookmarks', 'prayers']);
    expect(e.sections[0].items.map((i) => i.title)).toEqual(['Genesis 1:1', 'John 3:16']);
    expect(e.sections[1].items.map((i) => i.title)).toEqual(['Genesis 1:1', 'John 3:16']);
  });

  it('shows marked words inside the verse', () => {
    expect(e.sections[1].items[1].quote).toContain('For **God** so loved');
    expect(e.sections[1].items[1].quote).toContain('have **everlasting life**.');
    expect(e.sections[1].items[1].meta).toBe('marked words, yellow');
  });

  it('lists open prayers before answered ones, with the verse and the answer', () => {
    const p = e.sections[3].items;
    expect(p.map((i) => i.title)).toEqual(['For the church', 'For my sister']);
    expect(p[1].quote).toContain('whatsoever ye shall ask');
    expect(p[1].body).toBe('Answered: She came home.');
  });

  it('writes Markdown with quotes, notes and dates', () => {
    const md = exportMarkdown(e);
    expect(md).toMatch(/^# Ruth's Bible study\n/);
    expect(md).toContain('### John 3:16\n\n> For God so loved');
    expect(md).toContain('The whole gospel in one verse.\n\n_2026-01-02 · #gospel_');
    expect(md).not.toMatch(/\n{3,}/);
  });

  it('finds marked words that moved', () => {
    expect(markWords('In the beginning God created', [{ from: 0, to: 3, text: 'God' }])).toBe('In the beginning **God** created');
  });

  it('marks the occurrence that was marked, and joins overlapping marks', () => {
    const t = 'And God said, Let there be light: and there was light.';
    const last = t.lastIndexOf('light');
    expect(markWords(t, [{ from: last, to: last + 5, text: 'light' }])).toBe('And God said, Let there be light: and there was **light**.');
    expect(markWords(t, [{ from: 27, to: 32, text: 'light' }, { from: last, to: last + 5, text: 'light' }])).toBe('And God said, Let there be **light**: and there was **light**.');
    expect(markWords('In the beginning God', [{ from: 0, to: 6, text: 'In the' }, { from: 3, to: 16, text: 'the beginning' }])).toBe('**In the beginning** God');
  });
});
