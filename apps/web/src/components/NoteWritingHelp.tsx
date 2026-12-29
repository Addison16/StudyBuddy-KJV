import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router';
import { useEditorState, type Editor } from '@tiptap/react';
import { Check, LoaderCircle, PenLine, SpellCheck, Undo2 } from 'lucide-react';
import { diffWords, type DiffPart } from '@sb/shared';
import { api, ApiError } from '../lib/api';
import { excerpt, noteSnapshot, noteTransaction, type Snapshot } from '../lib/noteEdit';
import { manage, usePlan } from '../lib/plan';
import { useMe } from '../lib/session';
import { Sheet } from './ui';
import '../styles/note-writing.css';

type Mode = 'proofread' | 'rewrite';
type Preview = {
  mode: Mode;
  selection: boolean;
  error?: string;
  suggestion?: { original: Snapshot; parts: string[]; before: DiffPart[]; after: DiffPart[]; unchanged: boolean };
};

function wording(parts: DiffPart[]) {
  return parts.map((p, i) => p.changed ? <mark key={i}>{p.text}</mark> : p.text);
}

export function NoteWritingHelp({ editor }: { editor: Editor }) {
  const { ai } = useMe();
  const plan = usePlan();
  const [choice, setChoice] = useState<string>();
  const [preview, setPreview] = useState<Preview>();
  const [undo, setUndo] = useState<Snapshot['doc']>();
  const request = useRef<AbortController | null>(null);
  const { selected, empty } = useEditorState({ editor, selector: ({ editor: e }) =>
    ({ selected: !e.state.selection.empty, empty: e.isEmpty }) });

  useEffect(() => {
    const changed = () => setUndo(undefined);
    editor.on('update', changed);
    return () => {
      editor.off('update', changed);
      request.current?.abort();
    };
  }, [editor]);

  if (ai.mode === 'off') return null;
  const connections = [
    ...(plan.active ? [{ id: 'plan-' + plan.active.id, label: 'ChatGPT · ' + plan.active.label, shared: false,
      target: { chatgptAccount: plan.active.id } }] : []),
    ...ai.providers.map(p => ({ id: p.id, label: p.label + (p.shared ? ' · Shared' : ' · Personal'), shared: p.shared,
      target: { providerId: p.id } })),
  ];
  const current = choice ? connections.find(c => c.id === choice)
    : connections.find(c => !c.shared) ?? connections[0];

  function dismiss() {
    request.current?.abort();
    request.current = null;
    setPreview(undefined);
  }

  async function suggest(mode: Mode) {
    if (!current || request.current || editor.isDestroyed || editor.view.composing) return;
    const original = noteSnapshot(editor.state);
    const info = { mode, selection: !editor.state.selection.empty };
    if (!original.runs.length) {
      setPreview({ ...info, error: 'Select some writing to edit. Block quotes, links and code stay as written.' });
      return;
    }
    const cancel = new AbortController();
    request.current = cancel;
    setPreview(info);
    try {
      const { parts } = await api<{ parts: string[] }>('/ai/note-edit', {
        body: { mode, parts: original.runs.map(run => run.text), ...current.target }, signal: cancel.signal,
      });
      if (cancel.signal.aborted || editor.isDestroyed) return;
      const tr = noteTransaction(editor.state, original, parts);
      const before = excerpt(original.doc, original.from, original.to);
      const after = excerpt(tr.doc, original.from, tr.mapping.map(original.to));
      // Bound the word comparison on very long selections, including skipped quotes.
      const diff = before.length + after.length < 5000 ? diffWords(before, after, true)
        : { a: [{ text: before }], b: [{ text: after }] };
      setPreview({ ...info, suggestion: { original, parts, before: diff.a, after: diff.b, unchanged: !tr.docChanged } });
    } catch (e) {
      if (cancel.signal.aborted) return;
      if (e instanceof ApiError && e.code === 'chatgpt_reconnect') plan.reload();
      setPreview({ ...info, error: (e as Error).message });
    } finally {
      if (request.current === cancel) request.current = null;
    }
  }

  const suggestion = preview?.suggestion;
  function apply() {
    if (!preview || !suggestion || editor.isDestroyed) return;
    try {
      const tr = noteTransaction(editor.state, suggestion.original, suggestion.parts);
      editor.view.dispatch(tr);
      setUndo(editor.state.doc);
      dismiss();
    } catch (e) {
      setPreview({ mode: preview.mode, selection: preview.selection, error: (e as Error).message });
    }
  }

  return <div className="note-writing">
    {undo && <div className="row between">
      <span className="small" role="status">Suggestion applied</span>
      <button className="btn small" type="button" onClick={() => {
        if (!editor.isDestroyed && editor.state.doc === undo) editor.commands.undo();
      }}><Undo2 aria-hidden />Undo edit</button>
    </div>}
    {!plan.online ? <span className="tiny quiet">AI writing help is available when you’re online.</span>
      : !connections.length ? <Link className="small" to={manage}>Connect AI to proofread or rewrite</Link>
      : <>
        <div className="note-writing-source">
          <strong>AI writing help</strong>
          {connections.length === 1 && current ? <span>{current.label}</span>
            : <select aria-label="Writing help connection" value={current?.id ?? ''} onChange={e => setChoice(e.target.value)}>
              {!current && <option disabled value="">Choose a connection</option>}
              {connections.map(c => <option key={c.id} value={c.id}>{c.label}</option>)}
            </select>}
        </div>
        <div className="note-writing-actions">
          <button type="button" className="btn small" disabled={!current || empty} aria-haspopup="dialog"
            onClick={() => void suggest('proofread')}><SpellCheck aria-hidden />Proofread</button>
          <button type="button" className="btn small" disabled={!current || empty} aria-haspopup="dialog"
            onClick={() => void suggest('rewrite')}><PenLine aria-hidden />Rewrite</button>
        </div>
        <p className="tiny quiet">{selected ? 'Only your selection goes to this AI.' : 'Select a phrase or send the whole note to this AI.'} Review before applying.</p>
      </>}
    {preview && createPortal(
      <Sheet open center title={(preview.mode === 'proofread' ? 'Proofread' : 'Rewrite') + (preview.selection ? ' selection' : ' note')} onClose={dismiss}>
        <div className="note-edit-preview">
          {preview.error ? <p role="alert">{preview.error}</p>
            : !suggestion ? <p className="row" role="status"><LoaderCircle className="ring-spin" aria-hidden />
              {preview.mode === 'proofread' ? 'Checking spelling and grammar…' : 'Smoothing the wording…'}</p>
            : suggestion.unchanged ? <p role="status">No changes suggested. Your wording is unchanged.</p>
            : <>
              <p className="small quiet" role="status">Check that the suggestion still says what you mean. Your note hasn’t changed yet.</p>
              <section><h3>Your wording</h3><p>{wording(suggestion.before)}</p></section>
              <section className="note-suggestion"><h3>Suggestion</h3><p>{wording(suggestion.after)}</p></section>
            </>}
          <div className="note-writing-actions">
            <button type="button" className="btn" onClick={dismiss}>{preview.error || suggestion?.unchanged ? 'Back to note' : suggestion ? 'Keep original' : 'Cancel'}</button>
            {suggestion && !suggestion.unchanged && <button type="button" className="btn primary" onClick={apply}><Check aria-hidden />Use suggestion</button>}
          </div>
        </div>
      </Sheet>, document.body)}
  </div>;
}
