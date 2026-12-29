import { closeHistory } from '@tiptap/pm/history';
import type { Node } from '@tiptap/pm/model';
import type { EditorState } from '@tiptap/pm/state';

type Run = { from: number; to: number; text: string };

/** Keep positions and marks on this device. An empty selection means the whole note. */
export function noteSnapshot({ doc, selection }: EditorState) {
  const from = selection.empty ? 0 : selection.from;
  const to = selection.empty ? doc.content.size : selection.to;
  const runs: Run[] = [];
  doc.nodesBetween(from, to, (node, pos) => {
    if (node.type.name === 'blockquote' || node.type.spec.code) return false;
    if (!node.isText || node.marks.some(m => m.type.spec.code || m.type.name === 'link')) return;
    const start = Math.max(from, pos);
    const part = node.text!.slice(start - pos, to - pos);
    const text = part.trim();
    if (text) {
      const left = start + part.indexOf(text);
      runs.push({ from: left, to: left + text.length, text });
    }
  });
  return { doc, from, to, runs };
}

export type Snapshot = ReturnType<typeof noteSnapshot>;
export const excerpt = (doc: Node, from: number, to: number) => doc.textBetween(from, to, '\n', '\n');

// Work backwards so earlier offsets stay valid. Never parse a model's reply as HTML.
// Building the transaction for preview does not dispatch it or trigger autosave.
export function noteTransaction(state: EditorState, original: Snapshot, parts: string[]) {
  if (state.doc !== original.doc) throw new Error('Your note changed. Make a new suggestion for the current wording.');
  if (parts.length !== original.runs.length || parts.some(p => typeof p !== 'string' || !p.trim())) {
    throw new Error('The suggestion was incomplete. Your note is unchanged.');
  }
  const tr = closeHistory(state.tr);
  for (let i = parts.length - 1; i >= 0; i--) {
    const { from, to, text } = original.runs[i];
    if (text === parts[i]) continue;
    const marks = original.doc.nodeAt(from)!.marks;
    tr.replaceWith(from, to, state.schema.text(parts[i], marks));
  }
  return tr;
}
