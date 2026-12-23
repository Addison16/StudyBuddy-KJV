import { expect, it } from 'vitest';
import { chatBlocks, chatRefs, formatPassage, type ChatPiece } from './index';

const refs = (text: string, at?: number) => chatRefs(text, { at }).map((r) => [text.slice(r.index, r.index + r.length), formatPassage(r.passage)]);
const linked = (pieces: ChatPiece[]): string[] => pieces.flatMap((p) => (p.type === 'ref' ? formatPassage(p.passage) : p.type === 'link' ? p.to : 'pieces' in p ? linked(p.pieces) : []));

it('links full references and the short forms that follow them', () => {
  expect(refs('See John 3:16, 18-19 and 4:1.')).toEqual([['John 3:16', 'John 3:16'], ['18-19', 'John 3:18-19'], ['4:1', 'John 4:1']]);
  expect(refs('In Romans 8:28 God works. Verse 30 and vv. 31-32 go on.')).toEqual([['Romans 8:28', 'Romans 8:28'], ['Verse 30', 'Romans 8:30'], ['vv. 31-32', 'Romans 8:31-32']]);
  expect(refs('John 3 is long. See verse 5.')).toEqual([['John 3', 'John 3'], ['verse 5', 'John 3:5']]);
});

it('does not take ordinary numbers or the next book for a verse', () => {
  expect(refs('John 3:16 and 1 John 4:8.').map((r) => r[1])).toEqual(['John 3:16', '1 John 4:8']);
  expect(refs('In Matthew 10:1, 12 disciples were called.').map((r) => r[1])).toEqual(['Matthew 10:1']);
  expect(refs('John 3:16 and 99.').map((r) => r[1])).toEqual(['John 3:16']);
  expect(refs('Verse 5 has no chapter.')).toEqual([]);
  expect(refs('Verse 5', 43003001)).toEqual([['Verse 5', 'John 3:5']]);
  expect(refs('John 3:99 is not real, nor is verse 4.')).toEqual([]);
});

it('draws lists and bold, and links only to pages of the app', () => {
  const blocks = chatBlocks('**Grace** in Ephesians 2:8.\n\n- *Faith*: verse 9\n- **Romans 5:1**\n\n1. Open [Meet Jesus](/studies/meet-jesus)\n2. Not [this](https://example.com) or [that](/admin)');
  expect(blocks.map((b) => b.type)).toEqual(['p', 'list', 'list']);
  expect(blocks.map((b) => (b.type === 'list' ? b.items.flatMap(linked) : linked(b.pieces)))).toEqual([['Ephesians 2:8'], ['Ephesians 2:9', 'Romans 5:1'], ['/studies/meet-jesus']]);
  const [first] = chatBlocks('Verse 5 says more.', 'John 3:16');
  expect(first.type === 'p' && linked(first.pieces)).toEqual(['John 3:5']);
});
