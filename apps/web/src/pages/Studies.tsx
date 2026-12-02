import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { motion, useReducedMotion } from 'motion/react';
import { Check, Copy, Download, FileUp, Pencil, Plus, Trash2 } from 'lucide-react';
import { DEPTHS, SHELVES, shelfForDepth, type StudyDoc, type StudySummary } from '@sb/shared';
import { del, get, isOffline, post } from '../lib/api';
import { useContent } from '../lib/library';
import { useMe } from '../lib/session';
import { useRecord } from '../lib/sync';
import { startUpload } from '../lib/uploads';
import { TakedownBanner } from '../components/Notices';
import { BackLink, DepthMeter, Empty, ErrorBox, Lines, Prose, ReviewBadge, Seg, toast, useTitle } from '../components/ui';

export interface StudyProgress { done: number[]; last?: number }

/** The list of studies: the server's list when online, the built-in ones from the device when not. */
export function useStudyList() {
  const content = useContent();
  const [list, setList] = useState<StudySummary[] | null>(() => JSON.parse(localStorage.getItem('sb-studies') ?? 'null'));
  const [tick, setTick] = useState(0);
  useEffect(() => {
    get<{ studies: StudySummary[] }>('/studies').then((r) => {
      setList(r.studies);
      localStorage.setItem('sb-studies', JSON.stringify(r.studies));
    }, () => undefined);
  }, [tick]);
  const fallback = useMemo<StudySummary[] | null>(
    () =>
      content
        ? content.studies.map((s) => ({
            id: s.id, title: s.title, promise: s.promise, depth: s.depth, shelf: shelfForDepth(s.depth), sessions: s.sessions.length,
            minutes: s.minutes ?? 15, tags: s.tags ?? [], origin: 'builtin', author: 'Study Buddy', visibility: 'public', status: 'published',
            review: s.review?.status ?? 'draft', version: 1, order: s.order,
          }))
        : null,
    [content],
  );
  return { list: list ?? fallback, reload: () => setTick((t) => t + 1) };
}

export function useStudy(id: string | undefined, draft = false) {
  const content = useContent();
  const me = useMe();
  // Kept per account, and used only when the server cannot be reached.
  const cacheKey = `sb-study-${me.user.id}-${id}${draft ? '-draft' : ''}`;
  const [state, setState] = useState<{ study: StudyDoc; summary?: StudySummary; canEdit: boolean; isDraft: boolean } | null>(null);
  const [error, setError] = useState<unknown>();
  useEffect(() => {
    if (!id) return;
    const builtin = content?.studies.find((s) => s.id === id);
    if (builtin && !state) setState({ study: builtin, canEdit: false, isDraft: false });
    get<{ study: StudyDoc; summary: StudySummary; canEdit: boolean; isDraft: boolean }>(`/studies/${id}${draft ? '?draft=1' : ''}`).then(
      (r) => {
        setState(r);
        try {
          localStorage.setItem(cacheKey, JSON.stringify(r));
        } catch {
          /* storage full or blocked: the study still shows */
        }
      },
      (e) => {
        let cached: string | null = null;
        try {
          if (isOffline(e)) cached = localStorage.getItem(cacheKey);
        } catch {
          /* storage blocked */
        }
        if (cached) setState(JSON.parse(cached));
        else if (!builtin && content) setError(e);
      },
    );
  }, [id, content, draft]); // eslint-disable-line react-hooks/exhaustive-deps
  return { ...state, error };
}

function StudyCard({ s, progress, i }: { s: StudySummary; progress?: StudyProgress | null; i: number }) {
  const reduce = useReducedMotion();
  return (
    <motion.div initial={reduce ? false : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i, 12) * 0.03, duration: 0.2 }}>
      <Link to={`/studies/${s.id}`} className="card link study-card" style={{ height: '100%' }}>
        <div className="row between"><DepthMeter depth={s.depth} /><ReviewBadge status={s.review} /></div>
        <h3>{s.title}</h3>
        <p className="small quiet" style={{ margin: 0 }}>{s.promise}</p>
        {progress?.done?.length ? <div className="progress"><i style={{ width: `${(progress.done.length / s.sessions) * 100}%` }} /></div> : null}
        <div className="meta">
          <span>{s.sessions} session{s.sessions === 1 ? '' : 's'}</span>
          <span>About {s.minutes} min each</span>
          {s.origin === 'user' && <span>By {s.author}</span>}
          {s.origin === 'user' && s.visibility === 'private' && (s.takedown ? <span className="badge down">Taken down</span> : <span className="badge">Private</span>)}
        </div>
      </Link>
    </motion.div>
  );
}

function ProgressCard({ s }: { s: StudySummary }) {
  const p = useRecord<StudyProgress>('progress', s.id);
  return <StudyCard s={s} progress={p} i={0} />;
}

export function Studies() {
  useTitle('Studies');
  const me = useMe();
  const navigate = useNavigate();
  const { list, reload } = useStudyList();
  const [depth, setDepth] = useState(0);
  const [importing, setImporting] = useState(false);
  const builtin = (list ?? []).filter((s) => s.origin === 'builtin').sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  const shared = (list ?? []).filter((s) => s.origin === 'user' && s.ownerId !== me.user.id && s.visibility === 'public');
  const mine = (list ?? []).filter((s) => s.ownerId === me.user.id);

  async function importFile(file: File) {
    setImporting(true);
    try {
      const f = await startUpload(file, 'import');
      const r = await post<{ id: string }>('/studies/import', { fileId: f.id });
      toast('Study imported.');
      navigate(`/studies/${r.id}/edit`);
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setImporting(false);
      reload();
    }
  }

  return (
    <div className="page wide">
      <div className="page-head">
        <div>
          <h1>Studies</h1>
          <p>Each study is rated by how deep it goes, from ankle deep to waters to swim in (Ezekiel 47:3-5).</p>
        </div>
        <div className="row">
          <label className="btn">
            <FileUp /> {importing ? 'Importing…' : 'Import'}
            <input type="file" accept=".sbstudy,.zip,application/zip" hidden onChange={(e) => e.target.files?.[0] && void importFile(e.target.files[0])} />
          </label>
          <Link to="/studies/new" className="btn primary"><Plus /> Write a study</Link>
        </div>
      </div>
      <Seg label="Depth" value={depth} onChange={setDepth} items={[{ id: 0, label: 'All depths' }, ...DEPTHS.map((d) => ({ id: d.n, label: d.name }))]} />
      {!list && <Lines />}

      {mine.length > 0 && (
        <section className="shelf">
          <div className="shelf-head"><h2>Studies you wrote</h2></div>
          <div className="cards">{mine.map((s, i) => <StudyCard key={s.id} s={s} i={i} />)}</div>
        </section>
      )}

      {SHELVES.map((shelf) => {
        const items = builtin.filter((s) => s.shelf === shelf.id && (!depth || s.depth === depth));
        if (!items.length) return null;
        return (
          <section key={shelf.id} className="shelf">
            <div className="shelf-head"><h2>{shelf.name}</h2><p>{shelf.blurb}</p></div>
            <div className="cards">{items.map((s) => <ProgressCard key={s.id} s={s} />)}</div>
          </section>
        );
      })}

      <section className="shelf">
        <div className="shelf-head"><h2>Shared by others on this server</h2><p>Studies members have published for everyone.</p></div>
        {shared.filter((s) => !depth || s.depth === depth).length ? (
          <div className="cards">{shared.filter((s) => !depth || s.depth === depth).map((s, i) => <StudyCard key={s.id} s={s} i={i} />)}</div>
        ) : (
          <p className="quiet small">Nothing shared yet. When someone publishes a public study, it shows up here.</p>
        )}
      </section>
      {me.user.role === 'admin' && shared.some((s) => s.review !== 'reviewed') && (
        <p className="note-box mt">Some shared studies have not been reviewed yet. Look them over on the <Link to="/admin?tab=board">review board</Link>.</p>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- one study

export function StudyPage() {
  const { id } = useParams();
  const me = useMe();
  const navigate = useNavigate();
  const { study, summary, canEdit, error } = useStudy(id);
  const progress = useRecord<StudyProgress>('progress', id);
  useTitle(study?.title ?? 'Study');
  if (error) return <div className="page"><ErrorBox error={error} /></div>;
  if (!study) return <div className="page"><Lines /></div>;
  const done = progress?.done ?? [];
  const next = study.sessions.findIndex((_, i) => !done.includes(i));
  const review = study.review ?? { status: 'draft' as const };

  async function copy() {
    try {
      const r = await post<{ id: string }>(`/studies/${id}/copy`);
      toast('A copy is ready for you to change.');
      navigate(`/studies/${r.id}/edit`);
    } catch (e) {
      toast((e as Error).message);
    }
  }
  async function remove() {
    if (!confirm('Delete this study for good? People who started it will lose it.')) return;
    await del(`/studies/${id}`);
    toast('Study deleted.');
    navigate('/studies');
  }
  async function markReviewed(status: 'draft' | 'reviewed') {
    await post(`/review/study/${id}`, { status });
    toast(status === 'reviewed' ? 'Marked as reviewed.' : 'Marked as draft.');
    location.reload();
  }

  return (
    <div className="page">
      <BackLink to="/studies">Studies</BackLink>
      <TakedownBanner takedown={summary?.takedown} live={summary?.visibility !== 'private'} mine={!!canEdit} />
      <div className="hero">
        <div className="row wrap"><DepthMeter depth={study.depth} /><ReviewBadge status={review.status} by={review.by} at={review.at} /></div>
        <h1>{study.title}</h1>
        <p className="promise">{study.promise}</p>
        <p className="small quiet">
          {study.sessions.length} session{study.sessions.length === 1 ? '' : 's'} · about {study.minutes ?? 15} minutes each · by {summary?.author ?? study.author?.name ?? 'Study Buddy'}
          {study.credit && <><br />{study.credit}</>}
        </p>
        <div className="row wrap mt">
          {study.sessions.length > 0 && (
            <Link className="btn primary" to={`/studies/${id}/session/${(next < 0 ? 0 : next) + 1}`}>
              {done.length === 0 ? 'Start the first session' : next < 0 ? 'Go through it again' : `Continue with session ${next + 1}`}
            </Link>
          )}
          {canEdit && <Link className="btn" to={`/studies/${id}/edit`}><Pencil /> Edit</Link>}
          <button className="btn ghost" onClick={() => void copy()}><Copy /> Copy and adapt</button>
          <a className="btn ghost" href={`/api/v1/studies/${id}/export`} download><Download /> Export</a>
          {(canEdit || (me.user.role === 'admin' && summary?.origin === 'user')) && <button className="btn ghost danger" onClick={() => void remove()}><Trash2 /> Delete</button>}
          {me.user.role === 'admin' && (
            <button className="btn ghost" onClick={() => void markReviewed(review.status === 'reviewed' ? 'draft' : 'reviewed')}>
              <Check /> {review.status === 'reviewed' ? 'Mark as draft' : 'Mark as reviewed'}
            </button>
          )}
        </div>
      </div>
      {(study.learn?.length || study.before?.length) && (
        <div className="cards mt">
          {!!study.learn?.length && (
            <div className="card"><h3>What you will learn</h3><ul className="small" style={{ paddingLeft: 18, margin: '8px 0 0' }}>{study.learn.map((l) => <li key={l}>{l}</li>)}</ul></div>
          )}
          {!!study.before?.length && (
            <div className="card"><h3>Helps to know first</h3><ul className="small" style={{ paddingLeft: 18, margin: '8px 0 0' }}>{study.before.map((l) => <li key={l}>{l}</li>)}</ul></div>
          )}
        </div>
      )}
      {study.summary && <div className="mt"><Prose text={study.summary} /></div>}
      <section className="section">
        <h2>Sessions</h2>
        {study.sessions.length === 0 && <Empty title="No sessions yet" />}
        <ol className="list outline" style={{ padding: 0 }}>
          {study.sessions.map((s, i) => {
            const read = s.blocks.find((b) => b.type === 'read') as { ref: string } | undefined;
            return (
              <li key={i}>
                <Link className="list-item" to={`/studies/${id}/session/${i + 1}`}>
                  <span className={`num ${done.includes(i) ? 'done' : ''}`} aria-hidden>{done.includes(i) ? <Check size={16} /> : i + 1}</span>
                  <span className="grow">
                    <strong>{s.title}</strong>
                    <br />
                    <span className="small quiet">{read?.ref ?? ''}{s.minutes ? ` · ${s.minutes} min` : ''}{done.includes(i) ? ' · done' : ''}</span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ol>
      </section>
    </div>
  );
}
