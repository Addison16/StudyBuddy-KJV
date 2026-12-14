import { useRef, useState } from 'react';
import { Download, FileUp, Trash2 } from 'lucide-react';
import { formatPassage } from '@sb/shared';
import { userDb } from '../lib/db';
import { MAX_BYTES, parseCommentary, WORKS, type Preview } from '../lib/parseCommentary';
import { removeLocal, saveLocal, useLocalSources } from '../lib/privateNotes';
import { toast } from './ui';

const sample = 'ref,text\r\nJohn 3:16,"My observation about this verse."\r\nJohn 3:17-18,"A note on two verses."\r\n';

export function PrivateNotes() {
  const db = userDb();
  const { list } = useLocalSources();
  const [preview, setPreview] = useState<Preview>();
  const [paste, setPaste] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [remove, setRemove] = useState('');
  const panel = useRef<HTMLDetailsElement>(null);
  const duplicate = list.find(s => s.title.toLowerCase() === preview?.title.trim().toLowerCase());

  async function read(file?: File) {
    setError('');
    setPreview(undefined);
    setBusy(true);
    try {
      if (file && !/\.(csv|tsv|txt|json)$/i.test(file.name)) throw new Error('Choose a CSV, TSV, TXT or JSON export. PDF, EPUB and protected books cannot be opened here.');
      if (file && file.size > MAX_BYTES) throw new Error('Choose one book or work at a time (up to 24 MB).');
      const text = file ? new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer()) : paste;
      setPreview(parseCommentary(text, file?.name));
    } catch (e) {
      setError(e instanceof TypeError ? 'Save the file as UTF-8 text and try again.' : (e as Error).message);
    } finally { setBusy(false); }
  }

  async function save() {
    if (!preview?.title.trim() || busy) return;
    setBusy(true);
    try {
      await saveLocal(db, { ...preview, title: preview.title.trim(), author: preview.author.trim() }, duplicate?.id);
      setPreview(undefined);
      setPaste('');
      if (panel.current) panel.current.open = false;
      toast(`Saved ${preview.notes.length} notes. Select a verse and open Reference.`);
    } catch { setError('Unable to save on this device. Check storage space and try again.'); }
    finally { setBusy(false); }
  }

  return <details ref={panel} className="local-import">
    <summary><FileUp size={17} aria-hidden />Import or manage notes{list.length ? ` (${list.length})` : ''}</summary>
    <div className="stack small">
      <p>Only for your account in this browser. Keep your original file. Clearing site data removes these notes. They stay out of sync, sharing, exports and AI.</p>
      <details>
        <summary>Where to download notes</summary>
        <ol>
          <li>Choose one commentary below or browse <a href="https://logia.faith/open-data/" target="_blank" rel="noreferrer">Logia’s open collection</a>. Pick a single CSV under “By commentary”.</li>
          <li>Save the CSV. On iPhone, press and hold the link and choose Download Linked File, or use Share → Save to Files.</li>
          <li>Return here, choose the saved file, check the preview and save. Tap a verse, then Reference → Notes from.</li>
        </ol>
        <div className="work-links">{WORKS.map(([slug, author, book]) =>
          <a key={slug} target="_blank" rel="noreferrer" href={`https://logia.faith/downloads/works/${slug}.csv`}>
            <Download size={15} aria-hidden />{author} · {book}
          </a>)}</div>
        <p>These are excerpts. Some authors use different verse numbers. Check the preview against your KJV. Built-in sets are also available under Settings → Offline.</p>
        <p>For a purchased book such as the <a href="https://kjv1611.org/products/bible-baptist-bookstore-ruckman-reference-bible-more-options-available" target="_blank" rel="noreferrer">Ruckman Reference Bible</a>, check with the seller for a permitted, verse-indexed text export before buying. A printed copy, receipt, PDF, protected ebook or app login cannot be imported. You can also enter your own study notes.</p>
      </details>
      {!preview ? <>
        <label className="field">Choose a notes file
          <input className="input" type="file" accept=".csv,.tsv,.txt,.json" disabled={busy}
            onChange={e => { const file = e.target.files?.[0]; e.target.value = ''; if (file) void read(file); }} />
        </label>
        <span className="tiny quiet">UTF-8 CSV, TSV, TXT or JSON · up to 24 MB and 50,000 rows. Use ref and text columns or a JSON array of objects with those fields.</span>
        <a download="StudyBuddy-notes.csv" href={`data:text/csv;charset=utf-8,${encodeURIComponent(sample)}`}>Download CSV template</a>
        <label className="field">Or paste notes, one per line
          <textarea className="input" rows={3} placeholder="John 3:16 | My observation" value={paste} onChange={e => setPaste(e.target.value)} />
        </label>
        <button className="btn small" disabled={!paste.trim() || busy} onClick={() => void read()}>Preview pasted notes</button>
      </> : <>
        <h4 role="status">{preview.notes.length.toLocaleString()} matched · {preview.skipped} skipped</h4>
        {preview.problems.map(p => <span className="tiny" key={p}>{p}</span>)}
        <label className="field">Source title<input className="input" maxLength={100} value={preview.title} onChange={e => setPreview({ ...preview, title: e.target.value })} /></label>
        <label className="field">Author (optional)<input className="input" maxLength={100} value={preview.author} onChange={e => setPreview({ ...preview, author: e.target.value })} /></label>
        {preview.notes.slice(0, 3).map((n, i) => <div className="note-box" key={i}><strong>{formatPassage(n)}</strong> {n.text.slice(0, 140)}{n.text.length > 140 && '…'}</div>)}
        {duplicate && <p role="alert">This replaces {duplicate.count} notes in “{duplicate.title}”. Choose a different title to keep both.</p>}
        <div className="row wrap">
          <button className="btn primary small" disabled={busy || !preview.title.trim()} onClick={() => void save()}>{duplicate ? 'Replace source' : 'Save on this device'}</button>
          <button className="btn small" disabled={busy} onClick={() => { setError(''); setPreview(undefined); }}>Cancel</button>
        </div>
      </>}
      {busy && <span role="status">Working on this device…</span>}
      {error && <div role="alert" className="error-box">{error}</div>}
      {list.map(s => <div className="row wrap" key={s.id}>
        <span className="grow">{s.title} · {s.count.toLocaleString()}</span>
        {remove === s.id ? <>
          <button className="btn small danger" onClick={() => void removeLocal(s.id).catch(() => setError('Unable to remove this source.'))}>Confirm removal</button>
          <button className="btn small" onClick={() => setRemove('')}>Cancel</button>
        </> : <button className="icon-btn" aria-label={`Remove ${s.title}`} onClick={() => setRemove(s.id)}><Trash2 /></button>}
      </div>)}
    </div>
  </details>;
}
