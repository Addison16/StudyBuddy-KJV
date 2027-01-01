// The study builder: the same eight blocks the built-in studies use, a template to start from, and a student preview.
import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router';
import { ArrowDown, ArrowUp, Eye, FileText, ImagePlus, Plus, Trash2, Upload, Globe, Lock, Download } from 'lucide-react';
import { BLOCK_INFO, DEPTHS, parseRef, suggestDepth, type Block, type BlockType, type Session, type StudyDoc } from '@sb/shared';
import { useMe } from '../lib/session';
import { get, post, put, ApiError } from '../lib/api';
import { useContent } from '../lib/library';
import { startUpload } from '../lib/uploads';
import { BackLink, ErrorBox, Lines, Sheet, toast, useTitle } from '../components/ui';
import { StudyCover } from '../components/StudyCover';
import { StudyCoverEditor } from '../components/StudyCoverEditor';
import { Player } from './SessionPlayer';
import { logFirst } from '../lib/game';

const BLANK: StudyDoc = { format: 1, title: '', promise: '', depth: 1, minutes: 15, tags: [], learn: [], before: [], sessions: [] };

function newBlock(type: BlockType): Block {
  switch (type) {
    case 'read': return { type, ref: '' };
    case 'teach': return { type, text: '' };
    case 'check': return { type, prompt: '', options: ['', ''], answer: 0 };
    case 'memorize': return { type, ref: '' };
    default: return { type, prompt: '' } as Block;
  }
}

interface SavedDraft { id?: string; revision: string; problems: string[] }
interface LocalDraft { doc: StudyDoc; base?: string }
function restore(key: string): LocalDraft | undefined {
  try { return JSON.parse(localStorage.getItem(key) ?? 'null') ?? undefined; }
  catch { return undefined; }
}
const cleanList = (list?: string[]) => list?.map(item => item.trim()).filter(Boolean);
function invalidTags(tags?: string[]) {
  return (cleanList(tags)?.length ?? 0) > 12 || !!tags?.some(t => t.trim().length > 40);
}
function issues(doc: StudyDoc) {
  const out: string[] = [];
  if (!doc.title.trim()) out.push('Give the study a title.');
  if (!doc.sessions.length) out.push('Add a session.');
  if (invalidTags(doc.tags)) out.push('Use up to 12 tags of 40 characters each.');
  for (const [i, s] of doc.sessions.entries()) {
    if (!s.title.trim() || !s.blocks.length) out.push(`Session ${i + 1} needs a title and at least one step.`);
    s.blocks.forEach((b,j) => {
      const where = `Session ${i+1}, step ${j+1}`;
      if ((b.type === 'read' || b.type === 'memorize') && !parseRef(b.ref)) out.push(`${where} needs a valid KJV passage.`);
      if (b.type === 'read' && b.focus?.trim() && !parseRef(b.focus)) out.push(`Check the focus reference for ${where}.`);
      if (b.type === 'check' && (!b.options[b.answer]?.trim() || b.options.some(o => !o.trim()))) out.push(`Complete the choices for ${where}.`);
      if (('prompt' in b && !b.prompt.trim()) || (b.type === 'teach' && !b.text.trim() && !b.media?.length)) out.push(`Add text to ${where}.`);
    });
  }
  return out;
}

export default function Builder() {
  const { id } = useParams();
  const location = useLocation();
  const [editingCover, setEditingCover] = useState(!!location.state?.editCover);
  const navigate = useNavigate();
  useEffect(() => {
    if (location.state?.editCover) navigate(location.pathname, { replace: true, state: null });
  }, [location, navigate]);
  const content = useContent();
  const owner = useMe().user.id;
  const key = (studyId?: string) => `sb-draft:${owner}:${studyId ?? 'new'}`;
  const [recovered] = useState(() => restore(key(id)));
  const [doc, setDoc] = useState<StudyDoc | null>(id ? null : recovered?.doc ?? BLANK);
  const base = useRef(recovered?.base);
  const mounted = useRef(false);
  const [stage, setStage] = useState(0);
  const [publishing, setPublishing] = useState(false);
  const [audience, setAudience] = useState<'private' | 'public'>('private');
  const [localOk, setLocalOk] = useState(true);
  const [conflict, setConflict] = useState(false);
  const [sid, setSid] = useState<string | undefined>(id);
  const [meta, setMeta] = useState<{ visibility?: string; status?: string; version?: number }>({});
  const [dirty, setDirty] = useState(!!recovered);
  const [saving, setSaving] = useState<'' | 'saving' | 'saved'>('');
  const [error, setError] = useState<unknown>();
  const [open, setOpen] = useState(0);
  const [preview, setPreview] = useState<number | null>(null);
  const [picker, setPicker] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  // Each edit bumps the revision. A save only counts as done if no edit came in while it was on its way.
  const rev = useRef(0);
  const docRef = useRef(doc);
  docRef.current = doc;
  const sidRef = useRef(sid);
  const inFlight = useRef<Promise<SavedDraft | undefined> | null>(null);
  useTitle(doc?.title ? `Edit ${doc.title}` : 'Write a study');

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  useEffect(() => {
    if (!id || (sidRef.current === id && docRef.current)) return;
    let live = true;
    sidRef.current = id;
    get<{ study: StudyDoc; revision: string; isDraftChanged: boolean; summary: typeof meta; canEdit: boolean }>(`/studies/${id}?draft=1`).then(r => {
      if (!live) return;
      if (!r.canEdit) return setError(new Error('Only the author can edit this study. Use Copy and adapt to make your own version.'));
      base.current = recovered?.base ?? r.revision;
      setConflict(!!recovered && base.current !== r.revision);
      setDoc(recovered?.doc ?? r.study);
      setMeta({ ...r.summary, status: recovered || r.isDraftChanged ? 'draft' : r.summary.status });
    }, err => {
      if (!live) return;
      if (recovered && err instanceof ApiError && !err.status) setDoc(recovered.doc);
      setError(err);
    });
    return () => { live = false; };
  }, [id, recovered]);

  function keepLocal(next: StudyDoc) {
    try {
      localStorage.setItem(key(sidRef.current), JSON.stringify({ doc: next, base: base.current }));
      setLocalOk(true);
    } catch { setLocalOk(false); }
  }
  function change(f: (d: StudyDoc) => StudyDoc) {
    if (!docRef.current || publishing) return;
    const next = f(structuredClone(docRef.current));
    docRef.current = next;
    rev.current++;
    keepLocal(next);
    setDoc(next);
    setDirty(true);
    setSaving('');
    setError(undefined);
    setMeta(prev => ({ ...prev, status: 'draft' }));
  }
  useEffect(() => {
    if (!dirty || conflict || !doc || !doc.title.trim() || invalidTags(doc.tags)) return;
    clearTimeout(timer.current);
    timer.current = setTimeout(() => void save(), 1500);
    return () => clearTimeout(timer.current);
  }, [doc, dirty, conflict]); // eslint-disable-line react-hooks/exhaustive-deps

  /** Saves run one at a time, always send the latest text, and never create the study twice. */
  async function save() {
    while (inFlight.current) await inFlight.current;
    const run = saveNow();
    inFlight.current = run;
    try {
      return await run;
    } finally {
      if (inFlight.current === run) inFlight.current = null;
    }
  }
  async function saveNow(asCopy = false) {
    const d = docRef.current;
    if (!d || !d.title.trim() || (conflict && !asCopy)) return;
    const submitted = rev.current;
    setSaving('saving');
    setError(undefined);
    try {
      const study = { ...d, tags: cleanList(d.tags), before: cleanList(d.before), learn: cleanList(d.learn) };
      const before = sidRef.current;
      const result = before && !asCopy
        ? await put<SavedDraft>(`/studies/${before}`, { study, expected: base.current })
        : await post<SavedDraft>('/studies', { study });
      base.current = result.revision;
      if (asCopy) {
        setConflict(false);
        setMeta({ status: 'draft' });
        setAudience('private');
      }
      if (result.id) {
        sidRef.current = result.id;
        setSid(result.id);
      }
      // Never clear a local copy written by a newer editor while the request was in flight.
      if (JSON.stringify(restore(key(before))?.doc) === JSON.stringify(d)) localStorage.removeItem(key(before));
      if (rev.current === submitted) {
        setDirty(false);
        setSaving('saved');
      } else {
        keepLocal(docRef.current!);
        setSaving('');
        if (!before && JSON.stringify(restore(key())?.doc) === JSON.stringify(docRef.current)) localStorage.removeItem(key());
      }
      if (result.id && mounted.current) navigate(`/studies/${result.id}/edit`, { replace: true });
      return submitted === rev.current ? result : undefined;
    } catch (e) {
      setError(e);
      if (e instanceof ApiError && e.status === 409) setConflict(true);
      setSaving('');
    }
  }
  async function publish() {
    if (publishing || !doc || issues(doc).length || conflict) return;
    setPublishing(true);
    clearTimeout(timer.current);
    try {
      const saved = await save();
      const target = sidRef.current;
      if (!saved?.revision || !target || !mounted.current) return;
      if (saved.problems?.length) return setError(new Error(saved.problems.join(' ')));
      const r = await post<{ visibility: string; version: number }>(`/studies/${target}/publish`, { visibility: audience, revision: saved.revision });
      setMeta({ visibility: r.visibility, status: 'published', version: r.version });
      void logFirst('own-study');
      toast(r.visibility === 'public' ? 'Published for everyone on this server.' : 'Published for you only.');
    } catch (e) {
      setError(e);
      if (e instanceof ApiError && e.status === 409) setConflict(true);
    } finally { setPublishing(false); }
  }

  if (error && !doc) return <div className="page"><ErrorBox error={error} /></div>;
  if (!doc || !content) return <div className="page"><Lines /></div>;
  const avgMinutes = doc.sessions.length ? Math.round(doc.sessions.reduce((a, s) => a + (s.minutes ?? doc.minutes ?? 15), 0) / doc.sessions.length) : doc.minutes ?? 15;
  const suggested = suggestDepth(avgMinutes, doc.sessions.flatMap((s) => s.blocks.map((b) => b.type)));
  const list = (v?: string[]) => (v ?? []).join('\n');
  const problems = issues(doc);
  const tagError = invalidTags(doc.tags);
  const advance = (index: number) => { setStage(index); window.scrollTo(0, 0); };
  return (
    <div className="page builder-page">
      <div className="row between">
        <BackLink to={sid ? `/studies/${sid}` : '/studies'}>{sid ? 'The study' : 'Studies'}</BackLink>
        {sid && !dirty && <a className="btn small ghost" href={`/api/v1/studies/${sid}/export?draft=1`} download><Download /> Export</a>}
      </div>
      <h1 className="mb">{sid ? 'Edit study' : 'Write a study'}</h1>
      <div className="pick-modes mb" role="group" aria-label="Edit study">
        {['Details', 'Sessions', 'Review'].map((label,i) => <button key={label} disabled={publishing} aria-pressed={stage === i} onClick={() => advance(i)}>{i + 1} {label}</button>)}
      </div>
      <div className={`draft-status mb ${dirty || error ? 'waiting' : ''}`} role="status">
        {saving === 'saving' ? 'Saving draft…' : dirty ? (localOk ? 'Saved on this device' : 'Unsaved changes. Device storage is full.')
          : meta.status === 'published' ? `Published version ${meta.version} · ${meta.visibility}` : sid ? 'Draft saved' : 'Private draft'}
        {tagError && <small>Use up to 12 tags, 40 characters each, to save this draft on the server.</small>}
      </div>
      <ErrorBox error={error} />
      {conflict && <div className="card mb">
        <p>A different version is on the server. Your changes are still on this device.</p>
        <button className="btn" disabled={saving === 'saving' || !doc.title.trim() || tagError} onClick={() => void saveNow(true)}>Save my changes as a new study</button>
        <button className="btn ghost" onClick={() => { if (window.confirm('Discard the local copy and load the server draft?')) { localStorage.removeItem(key(id)); window.location.reload(); } }}>Load server draft</button>
      </div>}
      {!!error && !conflict && <button className="btn small mb" onClick={() => void save()}>Retry save</button>}
      {stage === 0 && <section className="card stack">
        <div className="builder-cover">
          <StudyCover id={sid} cover={doc.cover} />
          <div className="stack tight">
            <strong>Study cover</strong>
            <button className="btn small" type="button" onClick={() => setEditingCover(true)}><ImagePlus />Edit cover</button>
          </div>
        </div>
        {editingCover && <StudyCoverEditor id={sid} value={doc.cover}
          onSave={cover => change(d => ({ ...d, cover }))}
          onClose={() => setEditingCover(false)} />}
        <label className="field"><span>Title</span><input className="input" value={doc.title} maxLength={120} onChange={(e) => change((d) => ({ ...d, title: e.target.value }))} placeholder="Walking with God in Genesis" /></label>
        <label className="field"><span>What will readers learn?</span><input className="input" value={doc.promise} maxLength={240} onChange={e => change(d => ({ ...d, promise: e.target.value }))} placeholder="Describe it in one line" /></label>
        <div className="editor-columns">
          <label className="field">Depth<select className="input" value={doc.depth} onChange={e => change(d => ({ ...d, depth: Number(e.target.value) }))}>
            {DEPTHS.map(dp => <option key={dp.n} value={dp.n}>{dp.name}</option>)}
          </select></label>
          <label className="field">Minutes per session<input className="input" type="number" min={1} max={240} value={doc.minutes ?? 15} onChange={e => change(d => ({ ...d, minutes: Number(e.target.value) || 15 }))} /></label>
        </div>
        <small className="quiet">{DEPTHS[doc.depth - 1].suits} {suggested !== doc.depth && `Consider ${DEPTHS[suggested - 1].name} for this length.`}</small>
        <label className="field">Tags<input className="input" aria-invalid={!!tagError} value={(doc.tags ?? []).join(',')} onChange={e => change(d => ({ ...d, tags: e.target.value.split(',') }))} placeholder="prayer, Psalms" />
          <small>{tagError ? 'Use up to 12 tags, 40 characters each.' : 'Separate tags with commas.'}</small>
        </label>
        <details><summary>Learning goals and prerequisites</summary>
        <label className="field"><span>What you will learn</span><textarea className="textarea" rows={3} value={list(doc.learn)} onChange={(e) => change((d) => ({ ...d, learn: e.target.value.split('\n') }))} /><small>One point per line.</small></label>
        <label className="field"><span>Helps to know first</span><textarea className="textarea" rows={2} value={list(doc.before)} onChange={(e) => change((d) => ({ ...d, before: e.target.value.split('\n') }))} /></label>
        </details>
        {doc.credit && <p className="tiny quiet">{doc.credit}</p>}
      </section>}

      {stage === 1 && <section className="section">
        <div className="section-head"><h2>Sessions</h2><span className="small quiet">{doc.sessions.length}</span></div>
        {doc.sessions.map((s, si) => (
          <div key={si} className="card mb">
            <div className="row">
              <button className="btn ghost grow" style={{ justifyContent: 'flex-start' }} onClick={() => setOpen(open === si ? -1 : si)} aria-expanded={open === si}>
                <strong>{si + 1}. {s.title || 'Untitled session'}</strong>
                <span className="small quiet">{s.blocks.length} block{s.blocks.length === 1 ? '' : 's'}</span>
              </button>
              <button className="icon-btn" aria-label="Preview as a student" onClick={() => setPreview(si)}><Eye /></button>
              <button className="icon-btn" aria-label="Move session up" disabled={si === 0} onClick={() => change((d) => { [d.sessions[si - 1], d.sessions[si]] = [d.sessions[si], d.sessions[si - 1]]; return d; })}><ArrowUp /></button>
              <button className="icon-btn" aria-label="Remove session" onClick={() => {
                const removed = doc.sessions[si];
                change((d) => ({ ...d, sessions: d.sessions.filter((_, j) => j !== si) }));
                toast('Session removed.', { label: 'Undo', run: () => change((d) => { d.sessions.splice(si, 0, removed); return d; }) });
              }}><Trash2 /></button>
            </div>
            {open === si && <SessionEditor session={s} onChange={(ns) => change((d) => { d.sessions[si] = ns; return d; })} />}
          </div>
        ))}
        <button className="btn primary" onClick={() => setPicker(true)}><Plus /> Add a session</button>
      </section>}

      {stage === 2 && <section className="card stack">
        <div className="study-heading"><StudyCover id={sid} cover={doc.cover} /><h2>{doc.title || 'Untitled study'}</h2></div>
        <p>{doc.promise}</p>
        {problems.length > 0 && <ul className="error-box">{problems.map(p => <li key={p}>{p}</li>)}</ul>}
        {doc.sessions.map((session,i) => <button className="btn" key={i} onClick={() => setPreview(i)}><Eye /> Preview {i+1} · {session.title}</button>)}
        <label className="field">Who can read this version?
          <select className="input" value={audience} disabled={publishing} onChange={e => setAudience(e.target.value as 'private' | 'public')}>
            <option value="private">Only me</option><option value="public">Everyone on this server</option>
          </select>
        </label>
        <button className="btn primary" disabled={publishing || !!problems.length || conflict} onClick={() => void publish()}>
          {audience === 'private' ? <><Lock /> Publish for me</> : <><Globe /> Publish for everyone</>}
        </button>
      </section>}
      <div className="editor-actions row between">
        <button className="btn" disabled={!doc.sessions.length} onClick={() => setPreview(Math.max(0, Math.min(open, doc.sessions.length - 1)))}><Eye /> Preview</button>
        {stage < 2 ? <button className="btn primary" onClick={() => advance(stage + 1)}>{stage === 0 ? 'Sessions' : 'Review'} →</button>
          : <button className="btn" disabled={publishing} onClick={() => advance(1)}>Edit sessions</button>}
      </div>

      <Sheet open={picker} onClose={() => setPicker(false)} title="Start the session from" wide>
        <div className="add-menu">
          <button onClick={() => { change((d) => ({ ...d, sessions: [...d.sessions, { title: `Session ${d.sessions.length + 1}`, blocks: [{ type: 'read', ref: '' }] }] })); setOpen(doc.sessions.length); setPicker(false); }}>
            <strong>Blank session</strong><small>Start with one Read block.</small>
          </button>
          {content.templates.map((t) => (
            <button key={t.id} onClick={() => {
              change((d) => ({ ...d, sessions: [...d.sessions, structuredClone({ ...t.session, title: t.session.title || t.name })] }));
              setOpen(doc.sessions.length);
              setPicker(false);
            }}>
              <strong>{t.name}</strong><small>{t.bestFor}. {t.shape}.</small>
            </button>
          ))}
        </div>
      </Sheet>
      <Sheet open={preview !== null} onClose={() => setPreview(null)} title="Student preview" wide>
        {preview !== null && doc.sessions[preview] && <Player studyId={sid ?? 'preview'} title={doc.title} session={doc.sessions[preview]} index={preview} total={doc.sessions.length} preview />}
      </Sheet>
      {sid && <p className="mt"><Link to={`/studies/${sid}`}>See the study page</Link></p>}
    </div>
  );
}

function SessionEditor({ session, onChange }: { session: Session; onChange: (s: Session) => void }) {
  const [adding, setAdding] = useState(false);
  const set = (f: (s: Session) => void) => {
    const s = structuredClone(session);
    f(s);
    onChange(s);
  };
  return (
    <div className="stack mt">
      <div className="row wrap">
        <label className="field grow"><span>Session title</span><input className="input" maxLength={160} value={session.title} onChange={(e) => set((s) => { s.title = e.target.value; })} /></label>
        <label className="field" style={{ width: 120 }}><span>Minutes</span><input className="input" type="number" min={1} value={session.minutes ?? ''} onChange={(e) => set((s) => { s.minutes = Number(e.target.value) || undefined; })} /></label>
      </div>
      {session.blocks.map((b, bi) => (
        <div key={bi} className="builder-block">
          <div className="head">
            <span className="block-label">{BLOCK_INFO[b.type].label}</span>
            <button className="icon-btn" aria-label="Move up" disabled={bi === 0} onClick={() => set((s) => { [s.blocks[bi - 1], s.blocks[bi]] = [s.blocks[bi], s.blocks[bi - 1]]; })}><ArrowUp /></button>
            <button className="icon-btn" aria-label="Move down" disabled={bi === session.blocks.length - 1} onClick={() => set((s) => { [s.blocks[bi + 1], s.blocks[bi]] = [s.blocks[bi], s.blocks[bi + 1]]; })}><ArrowDown /></button>
            <button className="icon-btn" aria-label="Remove block" onClick={() => set((s) => { s.blocks.splice(bi, 1); })}><Trash2 /></button>
          </div>
          <BlockEditor block={b} onChange={(nb) => set((s) => { s.blocks[bi] = nb; })} />
        </div>
      ))}
      {adding ? (
        <div className="add-menu">
          {(Object.keys(BLOCK_INFO) as BlockType[]).map((t) => (
            <button key={t} onClick={() => { set((s) => { s.blocks.push(newBlock(t)); }); setAdding(false); }}>
              <strong>{BLOCK_INFO[t].label}</strong><small>{BLOCK_INFO[t].hint}</small>
            </button>
          ))}
        </div>
      ) : (
        <button className="btn" onClick={() => setAdding(true)}><Plus /> Add a block</button>
      )}
    </div>
  );
}

function RefInput({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) {
  const ok = !value.trim() || !!parseRef(value);
  return (
    <label className="field">
      <span>{label}</span>
      <input className="input" value={value} onChange={(e) => onChange(e.target.value)} placeholder="John 3:1-21" aria-invalid={!ok} />
      {!ok ? <small style={{ color: '#b42318' }}>That is not a reference the KJV holds.</small> : <small>Give only the reference. The KJV text is shown for you.</small>}
    </label>
  );
}

function BlockEditor({ block: b, onChange }: { block: Block; onChange: (b: Block) => void }) {
  const [uploading, setUploading] = useState(false);
  switch (b.type) {
    case 'read':
      return (
        <div className="stack">
          <RefInput label="Passage" value={b.ref} onChange={(ref) => onChange({ ...b, ref })} />
          <label className="field"><span>Look closely at (optional)</span><input className="input" value={b.focus ?? ''} onChange={(e) => onChange({ ...b, focus: e.target.value || undefined })} placeholder="John 3:16" /></label>
        </div>
      );
    case 'memorize':
      return <RefInput label="Verse to learn" value={b.ref} onChange={(ref) => onChange({ ...b, ref })} />;
    case 'teach':
      return (
        <div className="stack">
          <textarea className="textarea" rows={6} value={b.text} onChange={(e) => onChange({ ...b, text: e.target.value })} placeholder="Short teaching in plain words. A blank line starts a new paragraph. References like John 3:16 become links." aria-label="Teaching" />
          {b.media?.map((m) => (
            <div key={m.fileId} className="row">
              {m.kind === 'image' ? <img src={`/api/v1/files/${m.fileId}`} alt="" style={{ width: 64, height: 48, objectFit: 'cover', borderRadius: 6 }} /> : <FileText aria-hidden />}
              <span className="grow small">{m.name}</span>
              <button className="icon-btn" aria-label={`Remove ${m.name}`} onClick={() => onChange({ ...b, media: b.media!.filter((x) => x.fileId !== m.fileId) })}><Trash2 /></button>
            </div>
          ))}
          <label className="btn small" style={{ alignSelf: 'flex-start' }}>
            {uploading ? <Upload /> : <ImagePlus />} {uploading ? 'Uploading… see the progress below' : 'Add a picture or PDF'}
            <input type="file" hidden accept="image/jpeg,image/png,image/webp,application/pdf" onChange={async (e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              setUploading(true);
              try {
                const f = await startUpload(file, 'study');
                onChange({ ...b, media: [...(b.media ?? []), { fileId: f.id, name: file.name, kind: f.mime === 'application/pdf' ? 'pdf' : 'image' }] });
              } catch (err) {
                toast((err as Error).message);
              } finally {
                setUploading(false);
              }
            }} />
          </label>
        </div>
      );
    case 'check':
      return (
        <div className="stack">
          <label className="field"><span>Question</span><input className="input" value={b.prompt} onChange={(e) => onChange({ ...b, prompt: e.target.value })} /></label>
          <div className="field">
            <span>Choices (mark the right one)</span>
            {b.options.map((o, i) => (
              <div key={i} className="row">
                <input type="radio" name={`ans-${b.prompt}`} checked={b.answer === i} onChange={() => onChange({ ...b, answer: i })} aria-label={`Choice ${i + 1} is right`} style={{ accentColor: 'var(--accent)', width: 20, height: 20 }} />
                <input className="input grow" value={o} onChange={(e) => { const options = [...b.options]; options[i] = e.target.value; onChange({ ...b, options }); }} aria-label={`Choice ${i + 1}`} />
                {b.options.length > 2 && <button className="icon-btn" aria-label="Remove choice" onClick={() => onChange({ ...b, options: b.options.filter((_, j) => j !== i), answer: b.answer >= i && b.answer > 0 ? b.answer - 1 : b.answer })}><Trash2 /></button>}
              </div>
            ))}
            {b.options.length < 6 && <button className="btn small ghost" style={{ alignSelf: 'flex-start' }} onClick={() => onChange({ ...b, options: [...b.options, ''] })}><Plus /> Add a choice</button>}
          </div>
          <label className="field"><span>Explain the answer</span><textarea className="textarea" rows={2} value={b.explain ?? ''} onChange={(e) => onChange({ ...b, explain: e.target.value || undefined })} /></label>
        </div>
      );
    default:
      return <textarea className="textarea" rows={3} value={b.prompt} onChange={(e) => onChange({ ...b, prompt: e.target.value } as Block)} placeholder={BLOCK_INFO[b.type].hint} aria-label={BLOCK_INFO[b.type].label} />;
  }
}
