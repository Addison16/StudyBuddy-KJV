import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { BookOpenCheck, SlidersHorizontal } from 'lucide-react';
import {
  STUDY_DEPTHS, LENSES, COMMENTARIES, defaultStudy, formatVerse, newId,
  type StudyExcerpt, type StudyReport, type StudySettings,
} from '@sb/shared';
import { userDb } from '../lib/db';
import { setPrefs, usePrefs } from '../lib/prefs';
import { NOTES_GUIDANCE } from '../lib/notes';
import { bookAccept, matches, readBook } from '../lib/studyBooks';
import '../styles/study-controls.css';

type Attachment = StudyExcerpt & { key: string; correction?: boolean; repeat?: boolean };
const catalog = 'study-catalog:', book = 'study-book:', correction = 'study-correction:';

export function useStudyOptions() {
  const { shownNoteSets } = usePrefs();
  const [settings, set] = useState<StudySettings>(defaultStudy);
  const [selected, select] = useState<Attachment[]>([]);
  const visible = (id: string) => id !== 'scofield' || shownNoteSets?.includes(id);
  const payload = {
    ...settings, sources: settings.depth === 'standard' ? [] : settings.sources.filter(visible),
    attachments: selected.map(({ title, location, text }) => ({ title, location, text })),
  };
  return { settings, set, visible, selected, select, payload,
    clear: () => select([]), sent: () => select(items => items.filter(item => item.repeat)) };
}

type Options = ReturnType<typeof useStudyOptions>;
type Props = { options: Options; busy: boolean; question: string; passage?: string; provider: string };

export function StudyControls(props: Props) {
  const { settings, set, selected, visible } = props.options;
  const { aiNotes } = usePrefs();
  const [open, expand] = useState(false);
  useEffect(() => { if (props.busy) expand(false); }, [props.busy]);
  return <div className="study-controls small">
    <button className="study-toggle" type="button" disabled={props.busy} aria-expanded={open} onClick={() => expand(!open)}>
      <SlidersHorizontal size={15} aria-hidden />
      <span>KJV · {STUDY_DEPTHS[settings.depth]} · {LENSES[settings.lens]}{selected.length ? ` · ${selected.length} attached` : ''}</span>
    </button>
    {open && <fieldset disabled={props.busy} className="study-options stack">
      <legend className="sr-only">Bible study options</legend>
      <div className="study-choices">
        <label className="field">Study depth
          <select className="select" value={settings.depth} onChange={e => set({ ...settings, depth: e.target.value as StudySettings['depth'] })}>
            {Object.entries(STUDY_DEPTHS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </label>
        <label className="field">Perspective
          <select className="select" value={settings.lens} onChange={e => set({ ...settings, lens: e.target.value as StudySettings['lens'] })}>
            {Object.entries(LENSES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </label>
      </div>
      <p className="tiny quiet">{settings.depth === 'standard' ? 'Looks up the KJV and checks quoted wording.' :
        settings.depth === 'deep' ? 'Adds chapter context, related verses and your selected commentaries.' :
        'Adds a second review by the same model. This takes longer and may cost more. No live web search.'}</p>
      {settings.depth !== 'standard' && <>
        <strong>Compare commentaries</strong>
        <span className="tiny quiet">{NOTES_GUIDANCE}</span>
        <div className="study-choices">
          {(Object.keys(COMMENTARIES) as StudySettings['sources']).filter(visible).map(id =>
            <label key={id} className="row"><input type="checkbox" checked={settings.sources.includes(id)}
              onChange={e => set({ ...settings, sources: e.target.checked ? [...settings.sources, id] : settings.sources.filter(s => s !== id) })} />
              {COMMENTARIES[id]}</label>)}
        </div>
        {!visible('scofield') && <span className="tiny quiet">To include Scofield, first enable his notes in Settings.</span>}
      </>}
      <label className="row"><input type="checkbox" checked={aiNotes === true} onChange={e => setPrefs({ aiNotes: e.target.checked })} />
        Use my notes and highlights</label>
      <p className="tiny quiet">Sends {props.provider} the notes, highlights, bookmarks and study answers that fit your question. Prayers are never sent.</p>
      <PersonalStudy {...props} />
      <button className="btn small" type="button" onClick={() => expand(false)}>Done</button>
    </fieldset>}
  </div>;
}

function PersonalStudy({ options, provider, question, passage }: Props) {
  const db = userDb();
  const { selected, select } = options;
  const [source, choose] = useState('');
  const [search, filter] = useState(passage || question);
  const [topic, label] = useState(passage || '');
  const [note, edit] = useState('');
  const [reading, load] = useState(false);
  const [error, warn] = useState('');
  const books = useLiveQuery(() => db.meta.where('key').startsWith(catalog).toArray(), [db]) ?? [];
  const saved = useLiveQuery(() => db.meta.where('key').startsWith(correction).toArray(), [db]) ?? [];
  const found = useLiveQuery(async () => {
    if (!source) return [];
    const entry = await db.meta.get(book + source);
    return matches(entry?.value ?? [], search).map(row => ({ ...row, key: source }));
  }, [db, source, search]) ?? [];
  const include = (item: Attachment) => {
    const added = selected.some(x => x.key === item.key && x.text === item.text && x.location === item.location);
    return <button type="button" disabled={added || selected.length >= 3} className="btn small" onClick={() => select([...selected, item])}>
      {added ? 'Attached' : 'Attach once'}
    </button>;
  };
  async function importFile(file: File) {
    warn('');
    load(true);
    try {
      const rows = await readBook(file);
      const id = newId();
      await db.meta.bulkPut([{ key: catalog + id, value: file.name }, { key: book + id, value: rows }]);
      choose(id);
      filter(passage || question);
    } catch (e) {
      warn(e instanceof Error ? e.message : 'Unable to read the book. Check the file and device storage.');
    } finally { load(false); }
  }
  async function remove(key: string, id: string) {
    if (!confirm('Delete this saved item from this device?')) return;
    try {
      await db.meta.bulkDelete(key === catalog ? [key + id, book + id] : [key + id]);
      select(selected.filter(x => x.key !== id));
      if (key === catalog) choose('');
    } catch { warn('Could not remove this item.'); }
  }
  return <div className="study-personal stack">
    <p className="tiny quiet">Books and corrections stay in this account on this device. Attach up to three excerpts to send with this question to {provider}. Replies may repeat them in saved chat history.</p>
    {selected.map((item, i) => <div key={i} className="study-item">
      <strong>{item.title} · {item.location}</strong>
      <p>{item.text}</p>
      {item.correction && <label className="row">
        <input type="checkbox" checked={!!item.repeat} onChange={e => select(selected.map(x =>
          x === item ? { ...x, repeat: e.target.checked } : x))} />
        Include in each question until I close this chat
      </label>}
      <button type="button" className="btn small" onClick={() => select(selected.filter(x => x !== item))}>Remove attachment</button>
    </div>)}
    <details>
      <summary>Books and Workshop imports ({books.length})</summary>
      <div className="stack">
        <label className="field">Import a book you have permission to use
          <input type="file" disabled={reading} accept={bookAccept} onChange={e => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (file) void importFile(file);
          }} />
        </label>
        <span className="tiny quiet">Unlocked text PDF, EPUB, DOCX, TXT, Markdown, verse-indexed CSV, TSV, JSON or KJV Workshop JSONL · 16 MB</span>
        {reading && <div role="status">Reading on this device…</div>}
        {!!books.length && <label className="field">My books
          <select className="select" value={source} onChange={e => choose(e.target.value)}>
            <option value="">Choose a source</option>
            {books.map(b => <option value={b.key.slice(catalog.length)} key={b.key}>{b.value}</option>)}
          </select>
        </label>}
        {source && <>
          <label className="field">Find a passage or topic<input className="input" value={search} maxLength={500} onChange={e => filter(e.target.value)} /></label>
          {!found.length && <span>No matches. Try fewer words.</span>}
          {found.map((row, i) => <div key={i} className="study-item">
            <strong>{row.title} · {row.location}</strong><p>{row.text}</p>{include(row)}
          </div>)}
          <button type="button" className="btn small danger" onClick={() => void remove(catalog, source)}>Delete book</button>
        </>}
      </div>
    </details>
    <details>
      <summary>Saved corrections ({saved.length})</summary>
      <div className="stack">
        <label className="field">Reference or topic<input className="input" value={topic} maxLength={110} onChange={e => label(e.target.value)} /></label>
        <label className="field">What should the model check next time?
          <textarea className="textarea" value={note} rows={3} maxLength={1500} onChange={e => edit(e.target.value)} />
        </label>
        <button className="btn small" type="button" disabled={!note.trim() || !topic.trim()} onClick={async () => {
          try {
            await db.meta.put({ key: correction + newId(), value: { title: 'Reader correction', location: topic.trim(), text: note.trim() } });
            edit('');
          } catch { warn('Unable to save this correction. Check device storage.'); }
        }}>Save correction</button>
        {saved.map(row => {
          const id = row.key.slice(correction.length);
          return <div key={id} className="study-item">
            <strong>{row.value.location}</strong><p>{row.value.text}</p>
            {include({ ...row.value, key: id, correction: true })} <button type="button" className="btn small" onClick={() => void remove(correction, id)}>Delete</button>
          </div>;
        })}
      </div>
    </details>
    {error && <p className="error-box" role="alert">{error}</p>}
  </div>;
}

export function Evidence({ report, read }: { report?: StudyReport; read: (id: number) => void }) {
  if (!report) return null;
  return <div className="study-report tiny">
    {report.warnings.map((w,i) => <p role="note" key={i}>{w}</p>)}
    <details>
      <summary><BookOpenCheck aria-hidden size={15} /> {STUDY_DEPTHS[report.depth]} · {report.passages.length} {report.passages.length === 1 ? 'verse' : 'verses'} supplied{report.reviewed && ' · Second pass'}{!!report.corrected?.length && ' · KJV wording restored'}</summary>
      <p>{LENSES[report.lens]}
        {!!report.inserted && <> · {report.inserted} {report.inserted === 1 ? 'quotation' : 'quotations'} inserted from the KJV</>}
        {!!report.matched && <> · {report.matched} quoted {report.matched === 1 ? 'phrase' : 'phrases'} matched</>}
      </p>
      {!!report.corrected?.length && <p>Study Buddy replaced the AI’s wording with the KJV text of {[...new Set(report.corrected)].join(', ')}.</p>}
      <p>Wording checks cover quotations beside references. Read the passages to check the interpretation.</p>
      {!!report.sourcesRead.length && <p>Study aids · {report.sourcesRead.join(' · ')}</p>}
      <div className="chips">{report.passages.map(id => <button className="chip" key={id} onClick={() => read(id)}>{formatVerse(id)}</button>)}</div>
    </details>
  </div>;
}
