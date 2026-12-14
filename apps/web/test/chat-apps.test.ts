import { expect, it } from 'vitest';
import { chatApps, replyRefs, studyPrompt } from '../src/lib/chat-apps';

it('keeps the question out of URLs and includes only the selected KJV verses in the prompt', () => {
  expect(studyPrompt('   ')).toBe('');
  const prompt = studyPrompt(' Why? ', 'John 3:16, 18', (p) => [{ id: p.start, text: 'Selected text' }]);
  expect(prompt).toContain('John 3:16  Selected text');
  expect(prompt).toContain('John 3:18  Selected text');
  expect(prompt).not.toContain('John 3:17');
  expect(prompt.endsWith('Why?')).toBe(true);
  expect(chatApps.map((app) => app.url)).toEqual(['https://chatgpt.com/', 'https://claude.ai/new', 'https://grok.com/']);
});

it('keeps the reference when no Bible pack is loaded and bounds long selections', () => {
  expect(studyPrompt('Explain', 'John 3:16')).toContain('John 3:16 (KJV)');
  const prompt = studyPrompt('Explain', 'John 3', (p, max) =>
    Array.from({ length: max }, (_, i) => ({ id: p.start + i, text: 'sample verse' })));
  expect(prompt).toContain('exceeds 20');
  expect(prompt).not.toContain('sample verse');
});

it('links recognized references, flags impossible ones and treats pasted replies as text', () => {
  const found = replyRefs('John 3:16, John 3:16, John 3:90. <b>Mark 1:1</b>');
  expect(found.map((r) => r.text)).toEqual(['John 3:16', 'John 3:90', 'Mark 1:1']);
  expect(found[0].passage).toBeTruthy();
  expect(found[1].passage).toBeNull();
});
