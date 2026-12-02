// The study builder: the same eight blocks the built-in studies use, a template to start from, and a student preview.
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { ArrowDown, ArrowUp, Eye, FileText, ImagePlus, Plus, Trash2, Upload, Globe, Lock, Download } from 'lucide-react';
import { BLOCK_INFO, DEPTHS, parseRef, suggestDepth, type Block, type BlockType, type Session, type StudyDoc } from '@sb/shared';
import { get, post, put } from '../lib/api';
import { useContent } from '../lib/library';
import { startUpload } from '../lib/uploads';
import { BackLink, DepthMeter, ErrorBox, Lines, Sheet, toast, useTitle } from '../components/ui';
import { Player } from './SessionPlayer';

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

export default function Builder() {
  const { id } = useParams();
  const navigate = useNavigate();
  const content = useContent();
  const [doc, setDoc] = useState<StudyDoc | null>(id ? null : BLANK);
  const [sid, setSid] = useState<string | undefined>(id);
  const [meta, setMeta] = useState<{ visibility?: string; status?: string; version?: number }>({});
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState<'' | 'saving' | 'saved'>('');
  const [error, setError] = useState<unknown>();
  const [problems, setProblems] = useState<string[]>([]);
  const [open, setOpen] = useState(0);
  const [preview, setPreview] = useState<number | null>(null);
  const [picker, setPicker] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  // Each edit bumps the revision. A save only counts as done if no edit came in while it was on its way.
  const rev = useRef(0);
  const docRef = useRef(doc);
  docRef.current = doc;
  const sidRef = useRef(sid);
  const inFlight = useRef<Promise<void> | null>(null);
  useTitle(doc?.title ? `Edit ${doc.title}` : 'Write a study');

  useEffect(() => {
    if (!id) return;
    sidRef.current = id;
    get<{ study: StudyDoc; summary: { visibility: string; status: string; version: number }; canEdit: boolean; problems: string[] }>(`/studies/${id}?draft=1`).then(
      (r) => {
        if (!r.canEdit) return setError(new Error('Only the author can edit this study. Use Copy and adapt to make your own version.'));
        setDoc(r.study);
        setMeta(r.summary);
        setProblems(r.problems ?? []);
      },
      setError,
    );
  }, [id]);

  function change(f: (d: StudyDoc) => StudyDoc) {
    setDoc((d) => (d ? f(structuredClone(d)) : d));
    rev.current++;
    setDirty(true);
  }
  useEffect(() => {
    if (!dirty || !doc || !doc.title.trim()) return;
    clearTimeout(timer.current);
    timer.current = setTimeout(() => void save(), 1500);
    return () => clearTimeout(timer.current);
  }, [doc, dirty]); // eslint-disable-line react-hooks/exhaustive-deps

  /** Saves run one at a time, always send the latest text, and never create the study twice. */
  async function save() {
    while (inFlight.current) await inFlight.current;
    const run = saveNow();
    inFlight.current = run;
    try {
      await run;
    } finally {
      if (inFlight.current === run) inFlight.current = null;
    }
  }
  async function saveNow() {
    const d = docRef.current;
    if (!d) return;
    const submitted = rev.current;
    setSaving('saving');
    setError(undefined);
    try {
      const clean = { ...d, sessions: d.sessions.map((s) => ({ ...s, blocks: s.blocks.map((b) => (b.type === 'check' ? { ...b, options: b.options.filter((o) => o.trim()) } : b)) })) };
      if (!sidRef.current) {
        const r = await post<{ id: string }>('/studies', { study: clean });
        sidRef.current = r.id;
        setSid(r.id);
        navigate(`/studies/${r.id}/edit`, { replace: true });
      } else {
        const r = await put<{ problems: string[] }>(`/studies/${sidRef.current}`, { study: clean });
        setProblems(r.problems ?? []);
      }
      // Edits typed while this save was on its way stay unsaved, and their own save is already scheduled.
      if (rev.current === submitted) {
        setDirty(false);
        setSaving('saved');
      }
    } catch (e) {
      setError(e);
      setSaving('');
    }
  }
  async function publish(visibility: 'private' | 'public') {
    clearTimeout(timer.current);
    await save();
    const target = sidRef.current;
    if (!target) return;
    try {
      const r = await post<{ visibility: string; version: number }>(`/studies/${target}/publish`, { visibility });
      setMeta({ ...meta, visibility: r.visibility, status: 'published', version: r.version });
      toast(r.visibility === 'pending' ? 'Published. It will show for everyone once the admin approves it.' : r.visibility === 'public' ? 'Published for everyone on this server.' : 'Published for you only.');
    } catch (e) {
      setError(e);
    }
  }

  if (error && !doc) return <div className="page"><ErrorBox error={error} /></div>;
  if (!doc || !content) return <div className="page"><Lines /></div>;
  const avgMinutes = doc.sessions.length ? Math.round(doc.sessions.reduce((a, s) => a + (s.minutes ?? doc.minutes ?? 15), 0) / doc.sessions.length) : doc.minutes ?? 15;
  const suggested = suggestDepth(avgMinutes, doc.sessions.flatMap((s) => s.blocks.map((b) => b.type)));
  const list = (v?: string[]) => (v ?? []).join('\n');
  const unlist = (s: string) => s.split('\n').map((x) => x.trim()).filter(Boolean);

  return (
    <div className="page">
      <BackLink to={sid ? `/studies/${sid}` : '/studies'}>{sid ? 'The study' : 'Studies'}</BackLink>
      <div className="page-head">
        <div>
          <h1>{sid ? 'Edit study' : 'Write a study'}</h1>
          <p aria-live="polite">{saving === 'saving' ? 'Saving…' : saving === 'saved' && !dirty ? 'Draft saved' : dirty ? 'Unsaved changes' : meta.status === 'published' ? `Published version ${meta.version}, ${meta.visibility}` : 'Draft'}</p>
        </div>
        <div className="row wrap">
          {sid && <a className="btn ghost" href={`/api/v1/studies/${sid}/export?draft=1`} download><Download /> Export</a>}
          <button className="btn" onClick={() => void publish('private')} disabled={!doc.title.trim() || !doc.sessions.length}><Lock /> Publish for me</button>
          <button className="btn primary" onClick={() => void publish('public')} disabled={!doc.title.trim() || !doc.sessions.length}><Globe /> Publish for everyone</button>
        </div>
      </div>
      <ErrorBox error={error} />
      {problems.length > 0 && <div className="error-box mb">{problems.map((p) => <div key={p}>{p}</div>)}</div>}

      <section className="card stack">
        <label className="field"><span>Title</span><input className="input" value={doc.title} maxLength={120} onChange={(e) => change((d) => ({ ...d, title: e.target.value }))} placeholder="For example, Walking with God in Genesis" /></label>
        <label className="field"><span>Promise</span><input className="input" value={doc.promise} maxLength={240} onChange={(e) => change((d) => ({ ...d, promise: e.target.value }))} placeholder="One line on what the student will get from it" /></label>
        <div className="field">
          <span>Depth</span>
          <div className="row wrap">
            {DEPTHS.map((dp) => (
              <button key={dp.n} type="button" className={`chip ${doc.depth === dp.n ? 'on' : ''}`} onClick={() => change((d) => ({ ...d, depth: dp.n }))} aria-pressed={doc.depth === dp.n}>
                <DepthMeter depth={dp.n} label={false} /> {dp.name}
              </button>
            ))}
          </div>
          <small>{DEPTHS[doc.depth - 1].suits.replace(/\.$/, '')}. Sessions of {DEPTHS[doc.depth - 1].minutes}. {suggested !== doc.depth && `From the session length and blocks, ${DEPTHS[suggested - 1].name.toLowerCase()} may fit. You decide.`}</small>
        </div>
        <div className="row wrap">
          <label className="field grow"><span>Minutes per session</span><input className="input" type="number" min={1} max={240} value={doc.minutes ?? 15} onChange={(e) => change((d) => ({ ...d, minutes: Number(e.target.value) || 15 }))} /></label>
          <label className="field grow"><span>Tags</span><input className="input" value={(doc.tags ?? []).join(', ')} onChange={(e) => change((d) => ({ ...d, tags: e.target.value.split(',').map((x) => x.trim()).filter(Boolean) }))} placeholder="prayer, Psalms" /></label>
        </div>
        <label className="field"><span>What you will learn</span><textarea className="textarea" rows={3} value={list(doc.learn)} onChange={(e) => change((d) => ({ ...d, learn: unlist(e.target.value) }))} /><small>One point per line.</small></label>
        <label className="field"><span>Helps to know first</span><textarea className="textarea" rows={2} value={list(doc.before)} onChange={(e) => change((d) => ({ ...d, before: unlist(e.target.value) }))} /></label>
        {doc.credit && <p className="tiny quiet">{doc.credit}</p>}
      </section>

      <section className="section">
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
      </section>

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
        <label className="field grow"><span>Session title</span><input className="input" value={session.title} onChange={(e) => set((s) => { s.title = e.target.value; })} /></label>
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
