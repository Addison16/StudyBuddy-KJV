import { expect, it } from 'vitest';
import { findContent } from '../src/lib/findContent';
import { plainError, type Content } from '../src/lib/library';

const content = {
  studies: [
    { id: 'psalms', title: 'The Psalms', promise: 'Pray them.', tags: [], sessions: [{ title: 'Green pastures', blocks: [{ type: 'teach', text: 'The LORD is a shepherd. A shepherd leads.' }] }] },
    { id: 'pastor', title: 'The good shepherd', promise: 'John 10.', tags: [], sessions: [] },
  ],
  answers: [{ id: 'why', question: 'Why is there suffering?', sentence: 'Because of sin.', bible: [], thinking: ['Grief is real.'], evidence: [], pushbacks: [], say: '' }],
} as unknown as Content;

it('finds studies and answers by their words, titles first', () => {
  expect(findContent(content, 'shepherd').map((r) => r.id)).toEqual(['pastor', 'psalms']);
  expect(findContent(content, 'grief').map((r) => r.to)).toEqual(['/answers/why']);
  expect(findContent(content, 'green shepherd').map((r) => r.id)).toEqual(['psalms']);
  expect(findContent(content, 'teach')).toEqual([]);
  expect(findContent(content, '"')).toEqual([]);
});

it('finds a comparison by its group and with either kind of apostrophe or none', () => {
  const comparison = {
    ...content,
    studies: [{ ...content.studies[0], title: 'Jehovah’s Witnesses and the KJV' }],
    answers: [{ ...content.answers[0], group: 'Comparing beliefs', question: "What do Jehovah's Witnesses teach?" }],
  };
  for (const query of ["Jehovah's Witnesses", 'Jehovah’s Witnesses', 'jehovahs witnesses', 'Jehovah Witnesses']) {
    expect(findContent(comparison, query)).toHaveLength(2);
  }
  expect(findContent(comparison, 'comparing beliefs').map(r => r.to)).toEqual(['/answers/why']);
});

it('puts download problems in plain words', () => {
  expect(plainError(new TypeError('Failed to fetch'))).toContain('could not reach the server');
  expect(plainError(new SyntaxError('Unexpected end of JSON input'))).not.toContain('JSON');
});
