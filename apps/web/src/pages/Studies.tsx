import { useMotionSettings } from '../lib/motion';
import { WritingsLink } from '../components/WritingsLink';
import { StudyDocuments } from '../components/StudyDocuments';
import { coverKey, StudyCover, usePersonalCover } from '../components/StudyCover';
import { StudyCoverEditor } from '../components/StudyCoverEditor';
import { useEffect, useMemo, useState } from 'react';
import { useListReturn } from '../lib/listReturn';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { motion } from 'motion/react';
import { ArrowRight, SlidersHorizontal, Check, Copy, Download, ExternalLink, FileUp, Pencil, Plus, Trash2 } from 'lucide-react';
import { DEPTHS, SHELVES, shelfForDepth, type StudyDoc, type StudySummary } from '@sb/shared';
import { del, get, isOffline, post } from '../lib/api';
import { useContent } from '../lib/library';
import { librarySearchText } from '../lib/findContent';
import { useMe } from '../lib/session';
import { deleteRecord, putRecord, useCollection, useRecord } from '../lib/sync';
import { startUpload } from '../lib/uploads';
import { TakedownBanner } from '../components/Notices';
import { BackLink, DepthMeter, Empty, ErrorBox, Lines, Prose, ReviewBadge, Seg, Sheet, toast, useTitle } from '../components/ui';

export interface StudyProgress { done: number[]; last?: number }

export interface SessionPlace {
  studyId: string; version: number; session: number; step: number; steps: number; title: string; action: string;
}
export const sessionKey = (id: string, index: number) => `session:${id}:${index}`;

// Keep completion and the current position separate. Built-in and shared lessons use the same links.
export function useNextSessions(list: StudySummary[] | null) {
  const places = useCollection<SessionPlace>('reading');
  const progress = useCollection<StudyProgress>('progress');
  return (list ?? []).flatMap(s => {
    const p = progress?.find(x => x.id === s.id);
    const pending = (places ?? []).filter(x => x.studyId === s.id && x.version === s.version && x.session < s.sessions)
      .sort((a,b) => b.updatedAt - a.updatedAt)[0];
    const next = pending?.session ?? (p?.done?.length ? Array.from({ length: s.sessions }, (_, i) => i).find(i => !p.done.includes(i)) : undefined);
    if (next === undefined) return [];
    return [{ study: s, index: next, place: pending, at: pending?.updatedAt ?? p?.updatedAt ?? 0, url: `/studies/${s.id}/session/${next + 1}` }];
  }).sort((a, b) => b.at - a.at);
}

/** The list of studies: the server's list when online, the built-in ones from the device when not. */
export function useStudyList() {
  const content = useContent();
  const cacheKey = `sb-studies-${useMe().user.id}`;
  const [list, setList] = useState<StudySummary[] | null>(() => {
    try { return JSON.parse(localStorage.getItem(cacheKey) ?? 'null'); }
    catch { return null; }
  });
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let live = true;
    get<{ studies: StudySummary[] }>('/studies').then((r) => {
      if (!live) return;
      setList(r.studies);
      try { localStorage.setItem(cacheKey, JSON.stringify(r.studies)); } catch { /* device full */ }
    }, () => undefined);
    return () => { live = false; };
  }, [tick, cacheKey]);
  const fallback = useMemo<StudySummary[] | null>(
    () =>
      content
        ? content.studies.map((s) => ({
            id: s.id, cover: s.cover, title: s.title, promise: s.promise, depth: s.depth, shelf: shelfForDepth(s.depth), sessions: s.sessions.length,
            minutes: s.minutes ?? 15, tags: s.tags ?? [], origin: 'builtin', author: 'Study Buddy', visibility: 'public', status: 'published',
            review: s.review?.status ?? 'draft', version: 1, order: s.order,
          }))
        : null,
    [content],
  );
  // A saved server list can predate an offline library update.
  const available = useMemo(() => {
    if (!list || !fallback) return list ?? fallback;
    const ids = new Set(list.map(s => s.id));
    return [...list, ...fallback.filter(s => !ids.has(s.id))];
  }, [list, fallback]);
  return { list: available, reload: () => setTick((t) => t + 1) };
}

type StudyResult = { study: StudyDoc; summary?: StudySummary; canEdit: boolean; isDraft: boolean };

export function useStudy(id: string | undefined, draft = false): Partial<StudyResult> & { error?: unknown } {
  const content = useContent();
  const me = useMe();
  // Kept per account, and used only when the server cannot be reached.
  const cacheKey = `sb-study-${me.user.id}-${id}${draft ? '-draft' : ''}`;
  const builtin = content?.studies.find(s => s.id === id);
  const [state, setState] = useState<{ key: string; result?: StudyResult; error?: unknown }>();
  useEffect(() => {
    if (!id) return;
    let live = true;
    get<StudyResult>(`/studies/${id}${draft ? '?draft=1' : ''}`).then(
      (result) => {
        if (!live) return;
        setState({ key: cacheKey, result });
        try {
          localStorage.setItem(cacheKey, JSON.stringify(result));
        } catch {
          /* storage full or blocked: the study still shows */
        }
      },
      (error) => {
        if (!live || builtin) return;
        try {
          const cached = isOffline(error) && localStorage.getItem(cacheKey);
          if (cached) return setState({ key: cacheKey, result: JSON.parse(cached) });
        } catch {
          /* missing or unreadable personal cache */
        }
        if (content) setState({ key: cacheKey, error });
      },
    );
    return () => { live = false; };
  }, [id, content, draft, builtin, cacheKey]);
  // Comparisons can change the route without unmounting the overview.
  const current = state?.key === cacheKey ? state : undefined;
  const local = builtin && { study: builtin, canEdit: false, isDraft: false };
  return { ...(current?.result ?? local), error: current?.error };
}

function nextAction(action?: string) {
  const labels: Record<string, string> = {
    Read: 'Continue reading', Reflection: 'Resume reflection', Check: 'Answer question',
    Teach: 'Continue lesson', Memorize: 'Practice verse', Pray: 'Continue prayer',
    Act: 'Take the next step', 'Follow up': 'Review question',
  };
  return labels[action ?? ''] ?? 'Resume session';
}

function StudyCard({ s, next, i }: { s: StudySummary; next?: ReturnType<typeof useNextSessions>[number]; i: number }) {
  const personal = usePersonalCover(s.id);
  const progress = useRecord<StudyProgress>('progress', s.id);
  const done = progress?.done?.length ?? 0;
  const step = next?.place;
  const fraction = step && step.steps && !progress?.done.includes(step.session) ? step.step / step.steps : 0;
  const { reduce, duration } = useMotionSettings('motion');
  return (
    <motion.div initial={reduce ? false : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: duration(Math.min(i, 12) * 0.03), duration: duration(0.2) }}>
      <div className="card link study-card" style={{ height: '100%' }}>
        <div className="study-heading">
          <StudyCover id={s.id} cover={personal ?? s.cover} />
          <div>
            <DepthMeter depth={s.depth} />
            <h3><Link className="study-overview" to={`/studies/${s.id}`}>{s.title}</Link></h3>
            <span className="tiny quiet">{s.sessions} session{s.sessions === 1 ? '' : 's'} · {s.minutes} min each</span>
          </div>
        </div>
        <p className="small quiet" style={{ margin: 0 }}>{s.promise}</p>
        <div className="meta">
          {s.review === 'draft' ? <span className="badge draft">Awaiting review</span> : <ReviewBadge status={s.review} />}
          {s.origin === 'user' && <span>By {s.author}</span>}
          {s.origin === 'user' && s.visibility === 'private' && (s.takedown ? <span className="badge down">Taken down</span> : <span className="badge">Private</span>)}
        </div>
        {next && <div className="tiny quiet">
          Session {next.index + 1} of {s.sessions}{step && ` · Step ${step.step + 1} of ${step.steps}`}
          <div className="progress"><i style={{ width: `${Math.min(100, 100 * (done + fraction) / s.sessions)}%` }} /></div>
        </div>}
        <Link className="study-cta" to={next?.url ?? (done === s.sessions ? `/studies/${s.id}` : `/studies/${s.id}/session/1`)}>{next ? nextAction(step?.action) : done === s.sessions ? 'Review study' : 'Start study'} <ArrowRight aria-hidden size={16} /></Link>
      </div>
    </motion.div>
  );
}

export function Studies() {
  useTitle('Studies');
  const me = useMe();
  const navigate = useNavigate();
  const { list, reload } = useStudyList();
  const [params, setParams] = useSearchParams();
  const remember = useListReturn();
  const depth = DEPTHS.find(d => d.n === Number(params.get('depth')))?.n ?? 0;
  function filter(key: string, value: string) {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value); else next.delete(key);
    setParams(next, { replace: true });
  }
  const [create, setCreate] = useState(false);
  const [filters, setFilters] = useState(false);
  const query = params.get('q') ?? '';
  const search = librarySearchText(query);
  const continuing = useNextSessions(list);
  const resume = continuing[0];
  const matches = (s: StudySummary) => (!depth || s.depth === depth) &&
    librarySearchText([s.title, s.author, s.promise, ...(s.tags ?? [])].join(' ')).includes(search);
  const visible = (list ?? []).filter(matches);
  const [importing, setImporting] = useState(false);
  const builtin = visible.filter((s) => s.origin === 'builtin').sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  const shared = visible.filter((s) => s.origin === 'user' && s.ownerId !== me.user.id && s.visibility === 'public');
  const mine = visible.filter((s) => s.ownerId === me.user.id);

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
    <div className="page wide" onClickCapture={remember}>
      <div className="row between mb"><h1>Studies</h1>
        <button className="btn small" onClick={() => setCreate(true)}><Plus />Create</button>
      </div>
      {!query.trim() && <WritingsLink />}
      {resume && (
        <section className="card study-resume">
          <p className="eyebrow">{resume.study.title} · Session {resume.index + 1} of {resume.study.sessions}</p>
          <h2>{resume.place?.title ?? 'Continue your study'}</h2>
          {resume.place && <p className="small quiet">Step {resume.place.step + 1} of {resume.place.steps} · {resume.place.action}</p>}
          {resume.place && <div className="step-track" aria-hidden>{Array.from({ length: resume.place.steps }, (_, i) => <i key={i} className={i < resume.place!.step ? 'past' : i === resume.place!.step ? 'now' : ''} />)}</div>}
          <Link className="btn primary" to={resume.url}>{nextAction(resume.place?.action)} <ArrowRight /></Link>
        </section>
      )}
      <div className="row between mt mb"><h2>Explore studies</h2>
        <button className="btn small" onClick={() => setFilters(true)}><SlidersHorizontal />{depth ? DEPTHS[depth - 1].name : 'Filters'}</button>
      </div>
      <input className="input" type="search" placeholder="Find a study or topic" aria-label="Find a study or topic" value={query} onChange={e => filter('q', e.target.value)} />
      <Sheet title="Create a study" open={create} onClose={() => setCreate(false)}>
        <div className="row wrap">
          <label className="btn">
            <FileUp /> {importing ? 'Importing…' : 'Import'}
            <input type="file" accept=".sbstudy,.zip,application/zip" hidden onChange={(e) => e.target.files?.[0] && void importFile(e.target.files[0])} />
          </label>
          <Link to="/studies/new" className="btn primary"><Plus /> Write a study</Link>
        </div>
      </Sheet>
      <Sheet title="Filter by depth" open={filters} onClose={() => setFilters(false)}>
        <p className="quiet mb">Each study is rated by how deep it goes, from ankle deep to waters to swim in (Ezekiel 47:3-5).</p>
        <Seg label="Depth"  value={depth} onChange={v => { filter('depth', v ? String(v) : ''); setFilters(false); }} items={[{ id: 0, label: 'All depths' }, ...DEPTHS.map((d) => ({ id: d.n, label: d.name }))]} />
      </Sheet>
      {list && !visible.length && <p className="quiet mt">No matching studies. Try another topic or depth.</p>}
      {query.trim() && <Link to={`/studies/apocrypha?q=${encodeURIComponent(query)}`} className="btn mt small">
        Search the Apocrypha &amp; other writings
      </Link>}
      {!list && <Lines />}

      {mine.length > 0 && (
        <section className="shelf">
          <div className="shelf-head"><h2>Studies you wrote</h2></div>
          <div className="cards">{mine.map((s, i) => <StudyCard key={s.id} next={continuing.find(n => n.study.id === s.id)} s={s} i={i} />)}</div>
        </section>
      )}

      {SHELVES.map((shelf) => {
        const items = builtin.filter((s) => s.shelf === shelf.id);
        if (!items.length) return null;
        return (
          <section key={shelf.id} className="shelf">
            <div className="shelf-head"><h2>{shelf.name}</h2><p>{shelf.blurb}</p></div>
            <div className="cards">{items.map((s) => <StudyCard key={s.id} next={continuing.find(n => n.study.id === s.id)} s={s} i={0} />)}</div>
          </section>
        );
      })}

      <section className="shelf">
        <div className="shelf-head"><h2>Shared by others on this server</h2><p>Studies members have published for everyone.</p></div>
        {shared.length ? (
          <div className="cards">{shared.map((s, i) => <StudyCard key={s.id} next={continuing.find(n => n.study.id === s.id)} s={s} i={i} />)}</div>
        ) : (
          <p className="quiet small">{query || depth ? 'No shared studies match these filters.' : 'Studies shared with everyone will appear here.'}</p>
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
  const [editingCover, setEditingCover] = useState(false);
  const personal = usePersonalCover(id);
  const me = useMe();
  const navigate = useNavigate();
  const { study, summary, canEdit, error } = useStudy(id);
  const content = useContent();
  const companions = study?.sourceBook && content?.studies.filter(s => s.sourceBook === study.sourceBook && s.id !== id);
  const relatedAnswers = content?.answers.filter(a => a.deeper.study === id && (a.deeper.session || a.group === 'Comparing beliefs'));
  const progress = useRecord<StudyProgress>('progress', id);
  const places = useCollection<SessionPlace>('reading');
  useTitle(study?.title ?? 'Study');
  if (error) return <div className="page"><ErrorBox error={error} /></div>;
  if (!study) return <div className="page"><Lines /></div>;
  const done = progress?.done ?? [];
  const pending = places?.filter(p => p.studyId === id && p.version === (summary?.version ?? 1) &&
    p.title === study.sessions[p.session]?.title && p.steps === study.sessions[p.session]?.blocks.length)
    .sort((a,b) => b.updatedAt - a.updatedAt)[0];
  const next = pending?.session ?? study.sessions.findIndex((_, i) => !done.includes(i));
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
        <div className="study-intro">
          <button className="cover-link" type="button" onClick={() => canEdit
            ? navigate(`/studies/${id}/edit`, { state: { editCover: true } }) : setEditingCover(true)}>
            <StudyCover id={id} cover={personal ?? study.cover} />
            <span><Pencil size={13} aria-hidden />Edit cover</span>
          </button>
          <div className="grow">
            <div className="row wrap"><DepthMeter depth={study.depth} /><ReviewBadge status={review.status} by={review.by} at={review.at} /></div>
            <h1>{study.title}</h1>
          </div>
        </div>
        {editingCover && id && <StudyCoverEditor key={id} id={id} personal original={study.cover} value={personal ?? undefined}
          onSave={async cover => {
            if (cover) await putRecord('prefs', coverKey(id), cover);
            else await deleteRecord('prefs', coverKey(id));
            toast(cover ? 'Your cover is saved.' : 'Original cover restored.');
          }} onClose={() => setEditingCover(false)} />}
        <p className="promise">{study.promise}</p>
        <p className="small quiet">
          {study.sessions.length} session{study.sessions.length === 1 ? '' : 's'} · about {study.minutes ?? 15} minutes each · by {summary?.author ?? study.author?.name ?? 'Study Buddy'}
          {study.credit && <><br />{study.credit}</>}
        </p>
        <div className="row wrap mt">
          {study.sessions.length > 0 && (
            <Link className="btn primary" to={`/studies/${id}/session/${(next < 0 ? 0 : next) + 1}`}>
              {pending ? `Continue session ${next + 1} · Step ${pending.step + 1}` : done.length === 0 ? 'Start the first session' : next < 0 ? 'Go through it again' : `Continue with session ${next + 1}`}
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
      <StudyDocuments key={id} study={study} />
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
      {id === 'is-jesus-god' && (
        <div className="row wrap mt">
          <Link className="btn small" to="/timeline?view=documents&shelf=jesus">Records about Jesus <ArrowRight aria-hidden /></Link>
          <Link className="btn small" to="/timeline?view=documents&shelf=risen">Resurrection accounts <ArrowRight aria-hidden /></Link>
        </div>
      )}
      {id === 'genesis' && <Link className="btn mt" to="/timeline?view=family&line=population">Explore population after the Flood <ArrowRight aria-hidden /></Link>}
      {study.sourceBook === 'ruckman-errors' && (
        <aside className="note-box mt" aria-label="Study material">
          <h2 className="eyebrow">Study material</h2>
          <h3><cite>The “Errors” in the King James Bible</cite></h3>
          <p>Dr. Peter S. Ruckman · 1999 revision</p>
          <p className="small">These original Study Buddy lessons include the KJV readings. For Dr. Ruckman’s full discussion, follow the page references in each lesson. The book is optional.</p>
          <a href="https://kjv1611.org/products/the-errors-in-the-king-james-bible" target="_blank" rel="noopener noreferrer">
            Buy at Bible Baptist Bookstore&nbsp;<ExternalLink size={15} aria-hidden />
          </a>
        </aside>
      )}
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
      {id === 'ruckman-kings' && <Link to="/answers/ahaziah">Compare Ahaziah’s family lines and the reign totals</Link>}
      {!!companions?.length && (
        <section className="section">
          <h2>More in this series</h2>
          {companions.map(s => <Link className="list-item" key={s.id} to={`/studies/${s.id}`}>
            <span className="grow">{s.title}</span><ArrowRight size={16} aria-hidden />
          </Link>)}
        </section>
      )}
      {!!relatedAnswers?.length && (
        <section className="section">
          <h2>Related answers and sources</h2>
          <ul className="list">
            {relatedAnswers.map(a => (
              <li key={a.id}>
                <Link className="list-item" to={`/answers/${a.id}`}>
                  <span className="grow">{a.question}</span><ArrowRight aria-hidden size={16} />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
