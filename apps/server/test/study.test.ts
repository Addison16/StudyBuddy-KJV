import { beforeAll, expect, it, vi } from 'vitest';
import { defaultStudy, matchesKjv, renderStudyReply, type StudySettings } from '@sb/shared';
import { questions } from '../bench/questions';
import { loadLibrary, library } from '../src/library';
import { retrieve } from '../src/ai/retrieval';
import { answerStudy, studySchema } from '../src/ai/study';

beforeAll(() => loadLibrary());
const ctx = { userId: 'test', allowNotes: false };
const deep: StudySettings = { ...defaultStudy, depth: 'deep' };
const render = (text: string) => renderStudyReply(text, library.verse);

it('retrieves the expected KJV passage for 100 prompts before any model invocation', async () => {
  const cases = questions();
  expect(cases).toHaveLength(100);
  for (const item of cases) {
    const { report } = await retrieve(item.question, {}, defaultStudy, ctx);
    expect(report.passages, item.question).toContain(item.id);
  }
});

it('finds definitions, contrasts, context, Strong’s and explicitly selected commentaries', async () => {
  const faith = await retrieve('What is faith?', {}, deep, ctx);
  expect(faith.report.passages[0]).toBe(58011001);
  expect(faith.context).toContain('G4102');
  expect(faith.context).toContain('Hebrews 11:2');
  expect(faith.report.sourcesRead.join()).not.toContain('John Gill');
  const compared = await retrieve('Compare Romans 8:26 and Romans 8:34', {}, deep, ctx);
  expect(compared.context).toContain('Romans 8:26');
  expect(compared.context).toContain('Romans 8:34');
  expect(compared.report.passages).toContain(library.related(45008026)[0][0]);
  const genesis = await retrieve('Genesis 1:1', {}, { ...deep, sources: ['genekim', 'scofield', 'gill', 'mhcc'] }, ctx);
  expect(genesis.report.sourcesRead.join()).toMatch(/Gene Kim.*Scofield.*John Gill.*Matthew Henry/);
  expect(genesis.report.warnings.join()).toMatch(/commentator/i);
  const missing = await retrieve('John 3:16', {}, { ...deep, sources: ['genekim'] }, ctx);
  expect(missing.report.warnings.join()).toContain('No Dr. Gene Kim entry');
});

it('bounds passages, shows gaps, and never substitutes a topical guess for a nonexistent verse', async () => {
  const large = await retrieve('Psalm 119 and Jude 1:3', {}, defaultStudy, ctx);
  expect(large.report.passages).toHaveLength(40);
  expect(large.report.passages).toContain(65001003);
  expect(large.report.warnings.join()).toContain('shortened');
  const bad = await retrieve('Explain love in John 3:99', {}, defaultStudy, ctx);
  expect(bad.report.passages).toEqual([]);
  expect(bad.report.warnings.join()).toContain('not a valid');
  expect((await retrieve('What about that?', {}, defaultStudy, ctx, [], 'John 3:16')).report.passages).toContain(43003016);
});

it('expands abbreviated references in questions without stealing a numbered book prefix', async () => {
  const selection = await retrieve('Compare John 3:16, 18-19 and 4:1 with 1 John 4:8.', {}, defaultStudy, ctx);
  expect(selection.report.passages.sort((a, b) => a - b)).toEqual([43003016, 43003018, 43003019, 43004001, 62004008]);
  const numbered = await retrieve('Compare John 3:16 and 1 John 4:8.', {}, defaultStudy, ctx);
  expect(numbered.report.passages).toEqual([43003016, 62004008]);
});

it('inserts exact text, refuses invalid or oversized requests, and limits expansion', () => {
  expect(render('[[KJV:John 11:35]]')).toMatchObject({ text: '“Jesus wept.” (John 11:35)', inserted: 1 });
  expect(render('[[KJV:John 11:34-35]]').text).toContain('Jesus wept.');
  expect(render('[[KJV:John 3:99]] [[KJV:Psalm 119]]').inserted).toBe(0);
  expect(render('[[KJV:Genesis 1:1]] '.repeat(200)).inserted).toBe(12);
  expect(render('This is from Matthew 80:1.').warnings.join()).toContain('not found');
});

it('checks adjacent quotations in both orders with exact words, including curly and straight quotes', () => {
  expect(render('“Jesus wept.” (John 11:35)').matched).toBe(1);
  expect(render('John 11:35 (KJV) — "Jesus wept."').matched).toBe(1);
  expect(render("John 11:35 says 'Jesus wept.'").matched).toBe(1);
  expect(render('“Money is the root of all evil” (1 Timothy 6:10)').text).not.toContain('Money is');
  expect(render('John 11:35\n> He cried')).toMatchObject({
    text: 'John 11:35\n> “Jesus wept.”', matched: 0, inserted: 1, corrected: ['John 11:35'], warnings: [],
  });
  expect(render('> He cried. (John 11:35)').text).toBe('> “Jesus wept.” (John 11:35)');
  expect(render('> Jesus wept. — John 11:35').matched).toBe(1);
  expect(render('> John 11:35 — Jesus wept.').matched).toBe(1);
  expect(render('> [[KJV:John 11:35]]').inserted).toBe(1);
  expect(render('“A long quotation without a citation”').warnings).toHaveLength(1);
  expect(matchesKjv('he', 'the')).toBe(false);
  expect(matchesKjv('Jesus … wept', 'Jesus wept.')).toBe(false);
});

it('uses the reader text for numbered verses, formatted requests and corrections in Ask', async () => {
  const verse = library.verse(46007004)!;
  expect(verse).toContain('The wife hath not power of her own body');
  const { context, report } = await retrieve('Explain 1Cor 7:4', {}, defaultStudy, ctx);
  expect(context).toContain(verse);
  const generate = vi.fn().mockResolvedValue({
    text: '1Cor 7:4\n> “[[KJV:1 Corinthians 7:4]]”\n\n“Incorrect wording” (1Cor 7:4)\n\nPaul is writing about married life.',
    stop: 'done', toolsUsed: [], tokensIn: 7, tokensOut: 3,
  });
  const result = await answerStudy(context, report, generate, vi.fn(), new AbortController().signal);
  expect(generate).toHaveBeenCalledTimes(1);
  expect(report).toMatchObject({ inserted: 2, matched: 0, corrected: ['1 Corinthians 7:4'], warnings: [] });
  expect(result.text.split(verse)).toHaveLength(3);
  expect(result.text).not.toContain('Incorrect wording');
  expect(result.text).toContain('Paul is writing about married life.');
  expect(render('> 4 ' + verse.toLowerCase() + ' (1Cor 7:4)')).toMatchObject({ matched: 1, inserted: 0, warnings: [] });
  const parenthesis = library.verse(4_012_003)!;
  expect(parenthesis.startsWith('(')).toBe(true);
  expect(render('“' + parenthesis.toLowerCase() + '” (Numbers 12:3)').text).toContain(parenthesis);
});

it('keeps review on the same harness, injects new cited text, counts both calls and discards the draft', async () => {
  const { context, report } = await retrieve('Genesis 1:1', {}, { ...deep, depth: 'research' }, ctx);
  const draft = { text: 'Draft claims John 11:35', stop: 'done' as const, toolsUsed: [], tokensIn: 7, tokensOut: 3 };
  const call = vi.fn().mockResolvedValueOnce(draft).mockResolvedValueOnce({ ...draft, text: '[[KJV:John 11:35]]' });
  const result = await answerStudy(context, report, call, vi.fn(), new AbortController().signal);
  expect(call).toHaveBeenCalledTimes(2);
  expect(call.mock.calls[1][1]).toContain('John 11:35  Jesus wept.');
  expect(call.mock.calls[1][2]).toBe(true);
  expect(result.text).not.toContain('Draft');
  expect(report.reviewed).toBe(true);
  expect(result.tokensIn).toBe(14);
  expect(result.tokensOut).toBe(6);
});

it('never retries a refusal and rejects unapproved sources or excessive private data', async () => {
  const { context, report } = await retrieve('Genesis 1:1', {}, { ...deep, depth: 'research' }, ctx);
  const generate = vi.fn().mockResolvedValue({ stop: 'refused', text: '' });
  await answerStudy(context, report, generate, vi.fn(), new AbortController().signal);
  expect(generate).toHaveBeenCalledTimes(1);
  expect(report.reviewed).toBe(false);
  expect(studySchema.safeParse({ sources: ['../file'] }).success).toBe(false);
  expect(studySchema.safeParse({ attachments: [{ title: 'n', location: '', text: 'x'.repeat(1601) }] }).success).toBe(false);
});

it('suggests a one-letter spelling difference without treating it as an exact quotation', async () => {
  const near = await retrieve('Where is “For God so lovved the world”?', {}, defaultStudy, ctx);
  expect(near.report.passages).toEqual([43003016]);
  expect(near.report.warnings.join()).toContain('differs by one letter');
  const corrected = render('“For God so lovved the world” (John 3:16)');
  expect(corrected.text).toContain(library.verse(43003016));
  expect(corrected.text).not.toContain('lovved');
  expect(corrected).toMatchObject({ matched: 0, corrected: ['John 3:16'] });
  const changed = await retrieve('Where is “For God so hated the world”?', {}, defaultStudy, ctx);
  expect(changed.report.passages).toEqual([]);
  const exact = await retrieve('Where is “For God so loved the world”?', {}, defaultStudy, ctx);
  expect(exact.report.warnings).toEqual([]);
});
