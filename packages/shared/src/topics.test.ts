import { expect, it } from 'vitest';
import { parseRef } from './refs';
import { editDistance, suggestRefs, suggestWords, TOPICS, topicFor } from './topics';

it('every topic opens real KJV passages, and no word belongs to two topics', () => {
  const words = TOPICS.flatMap((t) => t.words);
  expect(new Set(words).size).toBe(words.length);
  for (const t of TOPICS) for (const r of t.refs) expect(parseRef(r), `${t.title}: ${r}`).not.toBeNull();
});

it('hears the same question asked in different ways', () => {
  for (const q of ['anxiety', 'Anxiety ', 'Bible verses about anxiety', 'what does the bible say about anxiety?', "I'm anxious", 'I’m feeling anxious'])
    expect(topicFor(q)?.title, q).toBe('Anxiety and worry');
  expect(topicFor('how to be saved')?.title).toBe('How to be saved');
  for (const q of ['I want to die', 'thinking about suicide', 'i want to kill myself tonight']) expect(topicFor(q)?.care, q).toContain('988');
  // Ordinary verse searches are left alone.
  for (const q of ['run the race', 'faith without works', 'god is love', '', 'the']) expect(topicFor(q), q).toBeUndefined();
});

it('suggests the reference a mistyped one meant', () => {
  expect(suggestRefs('Jhon 3:16')).toEqual(['John 3:16']);
  expect(suggestRefs('Phillipians 4:13')).toEqual(['Philippians 4:13']);
  expect(suggestRefs('Palms 23')).toEqual(['Psalms 23']);
  expect(suggestRefs('Revalations 21:4')).toEqual(['Revelation 21:4']);
  expect(suggestRefs('Corinthians 13:4')).toEqual(['1 Corinthians 13:4', '2 Corinthians 13:4']);
  expect(suggestRefs('John 3:99')).toEqual(['John 3']);
  expect(suggestRefs('John 3:16')).toEqual([]);
  expect(suggestRefs('love 5')).toEqual([]);
});

it('suggests the word a misspelled one meant', () => {
  expect(editDistance('jhon', 'john')).toBe(1);
  const words = new Map([['forgiveness', 7], ['forgiven', 40], ['righteousness', 300], ['shepherd', 40]]);
  expect(suggestWords('forgivness', words)[0]).toBe('forgiveness');
  expect(suggestWords('rightousness', words)).toEqual(['righteousness']);
  expect(suggestWords('sheperd', words)).toEqual(['shepherd']);
  expect(suggestWords('xylophone', words)).toEqual([]);
});
