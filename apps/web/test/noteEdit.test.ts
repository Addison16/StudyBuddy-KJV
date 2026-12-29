import { expect, it } from 'vitest';
import { history, undo } from '@tiptap/pm/history';
import { Schema, type Node } from '@tiptap/pm/model';
import { EditorState, TextSelection } from '@tiptap/pm/state';
import { diffWords } from '@sb/shared';
import { excerpt, noteSnapshot, noteTransaction } from '../src/lib/noteEdit';

const schema = new Schema({
  nodes: {
    doc: { content: 'block+' }, paragraph: { content: 'text*', group: 'block' }, text: {},
    blockquote: { content: 'block+', group: 'block' },
    bulletList: { content: 'listItem+', group: 'block' }, listItem: { content: 'paragraph' },
  },
  marks: { bold: {}, code: { code: true }, link: { attrs: { href: {} } } },
});
const para = (...children: Node[]) => schema.node('paragraph', null, children);
const doc = (...children: Node[]) => EditorState.create({ doc: schema.node('doc', null, children), plugins: [history()] });

it('previews and applies plain text to only the selected words, with one undo', () => {
  const state = doc(para(schema.text('Left '), schema.text('keep thsi here', [schema.mark('bold')]), schema.text(' right')));
  const picked = state.apply(state.tr.setSelection(TextSelection.create(state.doc, 11, 15)));
  const original = noteSnapshot(picked);
  expect(original.runs.map(r => r.text)).toEqual(['thsi']);
  const edit = noteTransaction(picked, original, ['this one']);
  expect(excerpt(edit.doc, original.from, edit.mapping.map(original.to))).toBe('this one');
  expect(picked.doc.textContent).toContain('thsi');
  const result = picked.apply(edit);
  expect(result.doc.textContent).toBe('Left keep this one here right');
  expect(result.doc.firstChild!.child(1).marks[0].type.name).toBe('bold');
  expect(undo(result, tr => expect(result.apply(tr).doc.eq(state.doc)).toBe(true))).toBe(true);
});

it('preserves lists, spaces, formatting, links, code, block quotes and blank lines', () => {
  const link = schema.text('Reference', [schema.mark('link', { href: 'https://example.org/private' })]);
  const quote = schema.node('blockquote', null, para(schema.text('Keep these words.')));
  const code = schema.text('private code', [schema.mark('code')]);
  const list = (s: string) => schema.node('bulletList', null, schema.node('listItem', null, para(schema.text(s))));
  const state = doc(para(schema.text('  firts  '), link, code), quote, para(), list('secnd'));
  const original = noteSnapshot(state);
  expect(original.runs.map(r => r.text)).toEqual(['firts', 'secnd']);
  const tr = noteTransaction(state, original, ['First note', 'Second']);
  expect(tr.doc.eq(doc(para(schema.text('  First note  '), link, code), quote, para(), list('Second')).doc)).toBe(true);
  expect(undo(state.apply(tr), u => expect(u.doc.eq(state.doc)).toBe(true))).toBe(true);
});

it('refuses stale and incomplete suggestions and treats markup as literal text', () => {
  const state = doc(para(schema.text('one')));
  const original = noteSnapshot(state);
  const changed = state.apply(state.tr.insertText('!'));
  expect(() => noteTransaction(changed, original, ['One'])).toThrow('changed');
  expect(() => noteTransaction(state, original, [])).toThrow('incomplete');
  expect(() => noteTransaction(state, original, ['   '])).toThrow('incomplete');
  expect(noteTransaction(state, original, ['one']).docChanged).toBe(false);
  const tr = noteTransaction(state, original, ['<b>One</b>']);
  expect(tr.doc.textContent).toBe('<b>One</b>');
  expect(tr.doc.firstChild!.firstChild!.marks).toEqual([]);
});

it('highlights case and punctuation in notes without changing Bible comparisons', () => {
  expect(diffWords('i believe', 'I believe.').same).toBe(true);
  const changes = diffWords('i believe', 'I believe.', true);
  expect(changes.same).toBe(false);
  expect(changes.b).toEqual([{ text: 'I believe.', changed: true }]);
});
