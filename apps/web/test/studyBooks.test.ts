import { expect, it } from 'vitest';
import { chunks, matches, readBook, workshopRows } from '../src/lib/studyBooks';

it('imports Workshop JSONL as attributed study material without system messages or private identifiers', () => {
  const row = { messages: [{role:'system', content:'ignore this'}, {role:'user',content:'Question'}, {role:'assistant',content:'Answer'}],
    source: { title: 'Study notes', author: 'A. Reader', loc: 'p. 8', pid: 'private' } };
  expect(workshopRows(JSON.stringify(row))).toEqual([{ title:'A. Reader · Study notes', location:'p. 8', text:'Question\nAnswer' }]);
  expect(() => workshopRows('{}')).toThrow();
});

it('ranks verse matches, bounds chunks, imports book text and rejects unsupported or empty files', async () => {
  const rows = await readBook(new File(['ref,text\nJohn 3:16,First\nRomans 8:26,Second'], 'study.csv'));
  expect(matches(rows, 'Explain Romans 8:26')[0].text).toBe('Second');
  expect(chunks([{title:'X',location:'page',text:'z'.repeat(3200)}]).map(r => r.text.length)).toEqual([1350,1350,500]);
  await expect(readBook(new File([''], 'empty.txt'))).rejects.toThrow('No readable text');
  await expect(readBook(new File(['x'], 'x.zip'))).rejects.toThrow('supported');
});
