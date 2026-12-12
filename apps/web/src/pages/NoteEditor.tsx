import { useEffect, useRef, useState, type RefObject } from 'react';
import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Placeholder from '@tiptap/extension-placeholder';
import { Bold, Italic, Link2, List, ListOrdered, Quote, Trash2 } from 'lucide-react';
import { formatPassage, newId, vVerse } from '@sb/shared';
import { bibleNow, passageVerses } from '../lib/library';
import { deleteRecord, editingNote, getRecord, putRecord, useRecord } from '../lib/sync';
import { userDb } from '../lib/db';
import { toast } from '../components/ui';
import { logFirst } from '../lib/game';
import { safeNoteHtml, type Note } from './ReaderTools';

export type NoteClose = () => Promise<boolean>;

export default function NoteEditor({ target, onClose, inline, closeRef }: {
  target: { v: number; end: number; id?: string };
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
  const ref = formatPassage({ start: target.v, end: target.end });
  const b = bibleNow();
  const verses = b ? passageVerses(b, { start: target.v, end: target.end }, 12) : [];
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
    draft.current = existing ?? { v: target.v, end: target.end, html: '', text: '', createdAt: Date.now() };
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
        if (snapshot.text || target.id || (await db.records.get(['notes', id]))) {
          await putRecord('notes', id, snapshot, db);
          if (snapshot.text && db === userDb()) void logFirst('note');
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
    const cur = await getRecord<Note>('notes', id);
    await deleteRecord('notes', id);
    onClose();
    if (cur) toast('Note deleted.', { label: 'Undo', run: () => void putRecord('notes', id, cur, db) });
  }
  function toggleFollowup(on: boolean) {
    setFollowup(on);
    const old = draft.current?.followup;
    const fid = on ? newId() : null;
    if (fid) {
      void putRecord('followups', fid, { text: `Come back to my note on ${ref}`, ref, noteId: id, done: false, createdAt: Date.now() });
      void logFirst('later');
    } else if (old) void deleteRecord('followups', old);
    schedule({ followup: fid });
    void flush();
  }

  const btn = (label: string, Icon: typeof Bold, active: boolean, run: () => void) => (
    <button type="button" className={`icon-btn ${active ? 'active' : ''}`} aria-label={label} aria-pressed={active} onMouseDown={(e) => e.preventDefault()} onClick={run}>
      <Icon />
    </button>
  );

  return (
    <div className={inline ? 'sheet-body' : ''} style={inline ? { paddingTop: 16 } : undefined}>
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
      </div>
      <label className="field mt">
        <span>Tags</span>
        <input className="input" value={tags} onChange={(e) => { setTags(e.target.value); schedule({ tags: e.target.value.split(',').map(t => t.trim()).filter(Boolean) }); }} placeholder="prayer, promises" />
        <small>Separate tags with commas. Find tagged notes in My Study.</small>
      </label>
      <label className="setting">
        <span><span className="label">Follow up later</span><br /><span className="hint">Shows this note on Home until you mark it done.</span></span>
        <input type="checkbox" className="switch" checked={followup} onChange={(e) => void toggleFollowup(e.target.checked)} />
      </label>
      <div className="row between mt">
        <button className="btn ghost danger" onClick={() => void remove()}><Trash2 /> Delete</button>
        {!inline && <button className="btn primary" onClick={() => void close()}>Done</button>}
      </div>
    </div>
  );
}
