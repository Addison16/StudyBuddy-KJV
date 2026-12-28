import { describe, expect, it } from 'vitest';
import { auditQuotes, matchesKjv, renderStudyReply } from './study';

const three = 'Let the husband render unto the wife due benevolence: and likewise also the wife unto the husband.';
const four = 'The wife hath not power of her own body, but the husband: and likewise also the husband hath not power of his own body, but the wife.';
const texts = new Map([[46007003, three], [46007004, four], [43011035, 'Jesus wept.'],
  [19110001, 'The LORD said unto my Lord, Sit thou at my right hand, until I make thine enemies thy footstool.']]);
const read = (id: number) => texts.get(id);
const render = (raw: string) => renderStudyReply(raw, read);
const ref = '1Cor 7:4';
const marker = '[[KJV:1 Corinthians 7:4]]';

describe('KJV quotation checks', () => {
  it('matches whole words, restores KJV capitalization and keeps a short excerpt short', () => {
    const excerpt = render('“The husband hath not power of his own body” (1Cor 7:4)');
    expect(excerpt).toMatchObject({ matched: 1, inserted: 0, warnings: [], corrected: [] });
    expect(excerpt.text).toBe('“the husband hath not power of his own body” (1Cor 7:4)');
    expect(render('“THE LORD said unto my lord” (Psalm 110:1)').text).toContain('The LORD said unto my Lord');
    expect(render('“Lord” (Psalm 110:1)').text).toContain('“Lord”');
    expect(matchesKjv('jesus WEPT', 'Jesus wept.')).toBe(true);
    expect(matchesKjv('he', 'the')).toBe(false);
    expect(matchesKjv('Jesus … wept', 'Jesus wept.')).toBe(false);
    expect(matchesKjv('Gods', 'God’s')).toBe(false);
  });

  it.each([
    '1Cor 7:4\n> 4 ' + four,
    '1Cor 7:4\n> 4 “' + four + '”',
    '1Cor 7:4\n> ' + four.replace(' and likewise', '\n> and likewise'),
    '> **[4]** ' + four + ' — 1 Corinthians 7:4 (KJV)',
    '“4. ' + four + '” (1 Cor. 7:4, KJV)',
    '1 Corinthians 7:4 (KJV) reads: "' + four.toLowerCase() + '"',
    '> 1Cor 7:4 — ' + four,
  ])('understands numbered or formatted text: %s', raw => {
    const r = render(raw);
    expect(r).toMatchObject({ inserted: 0, matched: 1, warnings: [] });
    expect(r.text).toContain(four);
  });

  it('allows numbers only at the matching verse boundary', () => {
    expect(render('“3 ' + three + ' 4 ' + four + '” (1 Cor 7:3-4)').matched).toBe(1);
    for (const bad of ['5 ' + four, 'The wife 4 hath not power', '4', '4 the husband hath not power']) {
      expect(render('“' + bad + '” (' + ref + ')').matched).toBe(0);
    }
  });

  it.each([
    marker, '> ' + marker, '“' + marker + '”', ref + '\n> ' + marker, ref + ' “' + marker + '”',
    '> **' + ref + '** — ' + marker, '> “' + marker + '” (' + ref + ')', marker + ' (' + ref + ')',
    '> [[kjv:1Cor 7:4]]',
  ])('renders a marker once and never verifies its syntax as Bible text: %s', raw => {
    const r = render(raw);
    expect(r).toMatchObject({ inserted: 1, matched: 0, warnings: [], corrected: [] });
    expect(r.text.split(four)).toHaveLength(2);
    expect(r.text.match(/7:4/g)).toHaveLength(1);
    expect(r.text).not.toMatch(/\[\[|““|””|withheld/);
  });

  it('replaces a misquote from the reader and keeps the explanation and reference', () => {
    const bad = 'The wife has no authority over her own body.';
    for (const line of [ref + ' says “' + bad + '”', '> ' + bad + ' (' + ref + ')', '“' + bad + '” — ' + ref]) {
      const r = render(line + '\n\nPaul is writing about married life.');
      expect(r).toMatchObject({ matched: 0, inserted: 1, corrected: ['1 Corinthians 7:4'], warnings: [] });
      expect(r.text).toContain(four);
      expect(r.text).not.toContain(bad);
      expect(r.text).toContain('7:4');
      expect(r.text).toContain('\n\nPaul is writing about married life.');
    }
  });

  it.each([
    'John 11:35\n> Jesus wept.\n\n1Cor 7:4\n> ' + four,
    'John 11:35\n> Jesus wept.\n1Cor 7:4\n> ' + four,
    '> John 11:35 — Jesus wept.\n> 1 Corinthians 7:4 — ' + four,
    '“Jesus wept.” (John 11:35) “' + four + '” (1Cor 7:4)',
  ])('keeps separate citations paired with the right quotation: %s', raw => {
    const r = render(raw);
    expect(r).toMatchObject({ matched: 2, inserted: 0, warnings: [] });
    expect(r.text).toContain('Jesus wept.');
    expect(r.text).toContain(four);
  });

  it('leaves plain references and labeled explanations alone', () => {
    const answer = 'Read 1Cor 7:4.\n\nParaphrase: “Each spouse has obligations to the other.” (1Cor 7:4)';
    expect(render(answer)).toMatchObject({ text: answer, matched: 0, inserted: 0, warnings: [] });
    const comment = ' — Paul is writing about married life.';
    expect(render('> “Inaccurate” (1Cor 7:4)' + comment).text).toBe('> “' + four + '” (1Cor 7:4)' + comment);
    expect(render('> ' + marker + comment).text).toBe('> “' + four + '” (1 Corinthians 7:4)' + comment);
  });

  it('keeps markers independent from surrounding sentences and adjacent markers', () => {
    const result = render('Read John 11:35.\n' + marker + '\nJohn 11:35 is a different passage.');
    expect(result).toMatchObject({ inserted: 1, warnings: [] });
    expect(result.text).toContain(four);
    const both = render('John 11:35\n> [[KJV:John 11:35]]\n1Cor 7:4\n> ' + marker);
    expect(both).toMatchObject({ inserted: 2, matched: 0, warnings: [] });
    expect(both.text).toContain('Jesus wept.');
    expect(both.text).toContain(four);
  });

  it('reports mismatches in pasted replies without claiming a correction or a match', () => {
    const audit = auditQuotes('“He cried.” (John 11:35)', read);
    expect(audit.matched).toBe(0);
    expect(audit.warnings.join()).toContain('John 11:35');
    expect(audit.text).not.toContain('Jesus wept.');
    expect(auditQuotes('> 4 ' + four.toLowerCase() + ' (' + ref + ')', read).matched).toBe(1);
  });

  it('does not supply text for an unknown, unavailable or conflicting citation', () => {
    for (const raw of ['“Wrong” (John 11:99)', 'John 11:36 says “Wrong”', '[[KJV:John 11:99]]',
      'John 11:35\n> ' + marker, 'John 11:35 says “Wrong” (1Cor 7:4)']) {
      const r = render(raw);
      expect(r, raw).toMatchObject({ inserted: 0, matched: 0, corrected: [] });
      expect(r.text).not.toMatch(/Wrong|Jesus wept|The wife hath|\[\[/);
      expect(r.warnings.length).toBeGreaterThan(0);
    }
  });

  it('shares the five-verse and twelve-insertion limits between corrections and markers', () => {
    const long = renderStudyReply('“Wrong” (John 3:1-6)', () => 'A verse.');
    expect(long.inserted).toBe(0);
    expect(long.text).toContain('withheld');
    expect(long.warnings.length).toBeGreaterThan(0);
    const mixed = render((marker + '\n\n“Wrong” (John 11:35)\n\n').repeat(10));
    expect(mixed.inserted).toBe(12);
    expect(mixed.corrected).toHaveLength(6);
    expect(mixed.warnings.length).toBeGreaterThan(0);
    expect(mixed.text).not.toContain('Wrong');
  });
});
