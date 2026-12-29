import { useEffect, useRef, useState, type RefObject } from 'react';
import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Placeholder from '@tiptap/extension-placeholder';
import { Bold, Italic, Link2, List, ListOrdered, Quote, Trash2 } from 'lucide-react';
import { noteReference, notePassages, type NoteRange, newId, vVerse } from '@sb/shared';
import { bibleNow, passageVerses } from '../lib/library';
import { deleteRecord, editingNote, putRecord, useRecord } from '../lib/sync';
import { userDb } from '../lib/db';
import { toast } from '../components/ui';
import { logFirst } from '../lib/game';
import { safeNoteHtml, type Note } from './ReaderTools';
import { NoteWritingHelp } from '../components/NoteWritingHelp';

export type NoteClose = () => Promise<boolean>;

export default function NoteEditor({ target, onClose, inline, closeRef }: {
  target: NoteRange & { id?: string };
  onClose: () => void;
  inline?: boolean;
  closeRef: RefObject<NoteClose | null>;
}) {
  const [id] = useState(() => target.id ?? newId());
  const [db] = useState(userDb);
  const existing = useRecord<Note>('notes', id);
  const [tags, setTags] = useState('');
  const [followup, setFollowup] = useState(false);
  const [failure, setFailure] = useState(false);
  const loaded = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const draft = useRef<Note | null>(null);
  const pending = useRef<Note | null>(null);
  const tail = useRef(Promise.resolve(true));
  const deleting = useRef(false);
  const [selection, setSelection] = useState<NoteRange>(target);
  const ref = noteReference(selection);
  const b = bibleNow();
  const verses = b ? notePassages(selection).flatMap(run => passageVerses(b, run, 12)).slice(0, 12) : [];
  const editor = useEditor({
    extensions: [StarterKit.configure({ heading: { levels: [3] }, link: { openOnClick: false } }), Placeholder.configure({ placeholder: 'Write what you see, what it means, or what you will do.' })],
    content: '',
    editable: false,
    immediatelyRender: true,
    editorProps: { attributes: { 'aria-label': `Note on ${ref}` } },
    onUpdate: ({ editor: instance }) => schedule({ html: instance.getHTML(), text: instance.getText().trim() }),
  });

  useEffect(() => {
    if (loaded.current || existing === undefined || !editor) return;
    loaded.current = true;
    draft.current = existing ?? { v: target.v, end: target.end, verses: target.verses, html: '', text: '', createdAt: Date.now() };
    if (existing) {
      editor.commands.setContent(safeNoteHtml(existing.html), { emitUpdate: false });
      setTags((existing.tags ?? []).join(', '));
      setFollowup(!!existing.followup);
    }
    editor.setEditable(true, false);
    editor.commands.focus('end', { scrollIntoView: false });
  }, [existing, editor]);

  // Capture each change synchronously. No callback reads from a destroyed editor.
  function schedule(patch: Partial<Note>) {
    if (!draft.current || deleting.current) return;
    pending.current = draft.current = { ...draft.current, ...patch };
    editingNote(id, true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => void flush(), 350);
  }

  function flush(): Promise<boolean> {
    clearTimeout(timer.current);
    const snapshot = pending.current;
    if (!snapshot || deleting.current) return tail.current;
    pending.current = null;
    tail.current = tail.current.then(async () => {
      try {
        await db.transaction('rw', db.records, db.outbox, async () => {
          const previous = await db.records.get(['notes', id]);
          if (!snapshot.text && !target.id && !previous) return;
          const old = previous?.data?.followup;
          if (old && old !== snapshot.followup) {
            const row = await db.records.get(['followups', old]);
            if (row?.data?.noteId === id) await deleteRecord('followups', old, db);
          }
          await putRecord('notes', id, snapshot, db);
          if (snapshot.followup && snapshot.text) {
            const ref = noteReference(snapshot);
            const row = await db.records.get(['followups', snapshot.followup]);
            const reminder = !row?.deleted && row?.data?.noteId === id ? row.data : null;
            if (snapshot.followup !== old || !previous?.data?.text || (reminder && reminder.ref !== ref)) {
              await putRecord('followups', snapshot.followup, {
                done: false, createdAt: Date.now(), ...reminder,
                text: `Come back to my note on ${ref}`, ref, noteId: id,
              }, db);
            }
          }
        });
        if (snapshot.text && db === userDb()) {
          void logFirst('note');
          if (snapshot.followup) void logFirst('later');
        }
        setFailure(false);
        return true;
      } catch {
        if (draft.current === snapshot) pending.current = snapshot;
        setFailure(true);
        toast('Note could not be saved on this device.', { label: 'Retry', run: () => void flush() });
        return false;
      } finally {
        if (draft.current === snapshot && !pending.current) editingNote(id, false);
      }
    });
    return tail.current;
  }

  async function close() {
    if (!await flush() || pending.current) return false;
    onClose();
    return true;
  }
  useEffect(() => {
    closeRef.current = close;
    const save = () => void flush();
    window.addEventListener('pagehide', save);
    document.addEventListener('visibilitychange', save);
    return () => {
      closeRef.current = null;
      window.removeEventListener('pagehide', save);
      document.removeEventListener('visibilitychange', save);
      save();
    };
  }, [id]);

  function resolve(other?: Note) {
    if (other && editor) {
      editor.commands.setContent(safeNoteHtml(other.html), { emitUpdate: false });
      setTags((other.tags ?? []).join(', '));
      schedule({ html: editor.getHTML(), text: editor.getText().trim(), tags: other.tags ?? [] });
    }
    schedule({ _conflict: undefined });
    void flush();
  }

  async function remove() {
    clearTimeout(timer.current);
    deleting.current = true;
    pending.current = null;
    editingNote(id, false);
    await tail.current;
    try {
      const removed = await db.transaction('rw', db.records, db.outbox, async () => {
        const note = await db.records.get(['notes', id]);
        if (!note?.data || note.deleted) return;
        const linked = await db.records.where('collection').equals('followups')
          .filter(r => !r.deleted && r.data?.noteId === id).toArray();
        for (const r of linked) await deleteRecord('followups', r.id, db);
        await deleteRecord('notes', id, db);
        return [note, ...linked];
      });
      onClose();
      if (removed) toast('Note deleted.', { label: 'Undo', run: () => {
        void db.transaction('rw', db.records, db.outbox, async () => {
          for (const r of removed) await putRecord(r.collection, r.id, r.data!, db);
        }).catch(() => toast('Could not restore the note.'));
      } });
    } catch {
      deleting.current = false;
      if (draft.current) schedule({});
      toast('Could not delete the note. Please try again.');
    }
  }
  function toggleFollowup(on: boolean) {
    setFollowup(on);
    schedule({ followup: on ? newId() : null });
    void flush();
  }

  const btn = (label: string, Icon: typeof Bold, active: boolean, run: () => void) => (
    <button type="button" className={`icon-btn ${active ? 'active' : ''}`} aria-label={label} aria-pressed={active} onMouseDown={(e) => e.preventDefault()} onClick={run}>
      <Icon />
    </button>
  );

  return (
    <div style={inline ? { paddingTop: 12 } : undefined}>
      {inline && (
        <div className="row between mb">
          <h2>Note</h2>
          <button className="btn small" onClick={() => void close()}>Done</button>
        </div>
      )}
      {failure && <div role="alert" className="error-box">Keep this note open. Saving failed. <button className="btn small" onClick={() => void flush()}>Retry</button></div>}
      <blockquote className="pinned"  aria-label={`The verse: ${ref}`}>
        <span className="ref">{ref}</span>
        {verses.map((v) => (
          <span key={v.id}>{verses.length > 1 && <sup className="vnum">{vVerse(v.id)}</sup>}{v.text} </span>
        ))}
      </blockquote>
      {!target.id && selection.verses && (
        <button type="button" className="btn small mb" onClick={() => {
          setSelection({ ...selection, verses: undefined });
          schedule({ verses: undefined });
        }}>Include verses in between</button>
      )}
      {existing?._conflict && (
        <div className="note-box mb">
          <strong>Two versions.</strong> This note was changed on two devices at once. The other version is kept here:
          <div className="prose mt" dangerouslySetInnerHTML={{ __html: safeNoteHtml(existing._conflict.data.html) }} />
          <div className="row mt">
            <button className="btn small" onClick={() => resolve(existing._conflict!.data)}>Use that one</button>
            <button className="btn small ghost" onClick={() => resolve()}>Keep this one</button>
          </div>
        </div>
      )}
      <div className="editor">
        <div className="editor-bar" role="toolbar" aria-label="Formatting">
          {editor && (
            <>
              {btn('Bold', Bold, editor.isActive('bold'), () => editor.chain().focus().toggleBold().run())}
              {btn('Italic', Italic, editor.isActive('italic'), () => editor.chain().focus().toggleItalic().run())}
              {btn('Bulleted list', List, editor.isActive('bulletList'), () => editor.chain().focus().toggleBulletList().run())}
              {btn('Numbered list', ListOrdered, editor.isActive('orderedList'), () => editor.chain().focus().toggleOrderedList().run())}
              {btn('Quote', Quote, editor.isActive('blockquote'), () => editor.chain().focus().toggleBlockquote().run())}
              {btn('Link', Link2, editor.isActive('link'), () => {
                const url = prompt('Link address');
                if (url) editor.chain().focus().setLink({ href: url }).run();
              })}
            </>
          )}
        </div>
        <EditorContent editor={editor} />
        {editor && <NoteWritingHelp editor={editor} />}
      </div>
      <label className="field mt">
        <span>Tags</span>
        <input className="input" value={tags} onChange={(e) => { setTags(e.target.value); schedule({ tags: e.target.value.split(',').map(t => t.trim()).filter(Boolean) }); }} placeholder="prayer, promises" />
        <small>Separate tags with commas. Find tagged notes in My Study.</small>
      </label>
      <label className="setting">
        <span><span className="label">Follow up later</span><br /><span className="hint">Write a note to add a reminder on Home.</span></span>
        <input type="checkbox" className="switch" checked={followup} onChange={(e) => void toggleFollowup(e.target.checked)} />
      </label>
      <div className="row between mt">
        <button className="btn ghost danger" onClick={() => void remove()}><Trash2 /> Delete</button>
        {!inline && <button className="btn primary" onClick={() => void close()}>Done</button>}
      </div>
    </div>
  );
}
