// The prayer list, in My Study. Prayers are private and sync between a person's devices like notes.
// One can be shared with the group page (when the admin turned it on and the person joined), and marked
// answered with a date and a few words on how. Answered prayers are kept: looking back on them is the point.
import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { Check, HandHeart, Pencil, RotateCcw, Share2, Trash2, Users } from 'lucide-react';
import { formatPassage, formatVerse, newId, parseRef, readerPath, vid } from '@sb/shared';
import { del, get, post } from '../lib/api';
import { todayNum } from '../lib/game';
import { useGroup, loadGroup } from '../lib/group';
import { useSession } from '../lib/session';
import { deleteRecord, patchRecord, putRecord, sendLater, useCollection } from '../lib/sync';
import { Empty, ErrorBox, Lines, toast } from '../components/ui';

export interface Prayer {
  text: string;
  /** A verse or passage to pray with, as typed (John 14:13) or picked from the reader. */
  ref?: string;
  kind?: PrayerKind;
  createdAt: number;
  answeredAt?: number | null;
  answer?: string;
  /** Shared with the group page. */
  shared?: boolean;
  /** The days this was prayed for, kept short: the last 60. */
  prayed?: number[];
}
export type PrayerKind = 'me' | 'family' | 'church' | 'others' | 'world';
const KINDS: { id: PrayerKind; label: string }[] = [
  { id: 'me', label: 'Myself' }, { id: 'family', label: 'Family' }, { id: 'church', label: 'Church' }, { id: 'others', label: 'Others' }, { id: 'world', label: 'The world' },
];

/**
 * Sends a shared prayer's words to the group page, or takes it off. The request is kept on this
 * device until it goes through, so a prayer unshared or deleted while offline still leaves the group page.
 */
function syncShared(id: string, p: Prayer) {
  return sendLater(`group-prayer:${id}`, p.shared
    ? { method: 'PUT', path: `/group/prayers/${id}`, body: { text: p.text, ref: p.ref ?? null, answeredAt: p.answeredAt ?? null, answer: p.answer ?? null } }
    : { method: 'DELETE', path: `/group/prayers/${id}` });
}

export function Prayers() {
  const list = useCollection<Prayer>('prayers');
  const [params, setParams] = useSearchParams();
  const fromVerse = Number(params.get('verse')) || 0;
  const [editing, setEditing] = useState<string | null>(fromVerse ? 'new' : null);
  const [showAnswered, setShowAnswered] = useState(true);
  const [kind, setKind] = useState<PrayerKind | ''>('');
  const { me } = useSession();
  const { group } = useGroup();
  useEffect(() => {
    if (me?.server?.together) void loadGroup();
  }, [me?.server?.together]);
  const canShare = !!group?.joined;

  if (!list) return <Lines />;
  const open = list.filter((p) => !p.answeredAt && (!kind || p.kind === kind)).sort((a, b) => b.createdAt - a.createdAt);
  const answered = list.filter((p) => p.answeredAt && (!kind || p.kind === kind)).sort((a, b) => (b.answeredAt ?? 0) - (a.answeredAt ?? 0));
  const closeEditor = () => {
    setEditing(null);
    if (fromVerse) setParams({}, { replace: true });
  };

  return (
    <div className="stack prayers">
      <div className="row between wrap">
        <p className="quiet small" style={{ margin: 0 }}>“Be careful for nothing; but in every thing by prayer and supplication with thanksgiving let your requests be made known unto God.” <Link to={readerPath(vid(50, 4, 6))}>Philippians 4:6</Link></p>
        {editing !== 'new' && <button className="btn primary" onClick={() => setEditing('new')}><HandHeart aria-hidden /> Add a prayer</button>}
      </div>
      {editing === 'new' && <PrayerEditor verse={fromVerse || undefined} canShare={canShare} onDone={closeEditor} />}
      {list.length > 0 && (
        <div className="row wrap" role="group" aria-label="Show prayers for">
          <button className={`chip ${!kind ? 'on' : ''}`} onClick={() => setKind('')}>All</button>
          {KINDS.map((k) => <button key={k.id} className={`chip ${kind === k.id ? 'on' : ''}`} onClick={() => setKind(k.id)}>{k.label}</button>)}
        </div>
      )}
      {!list.length && editing !== 'new' && (
        <Empty title="Your prayer list is empty">Add the people and things you are praying for. Mark each one answered when God answers, and look back on what He has done.</Empty>
      )}
      {open.length > 0 && (
        <section aria-labelledby="pr-open">
          <h2 id="pr-open">Praying for <span className="quiet small">{open.length}</span></h2>
          <ul className="prayer-list">
            {open.map((p) => editing === p.id ? <li key={p.id}><PrayerEditor prayer={p} canShare={canShare} onDone={closeEditor} /></li> : <PrayerCard key={p.id} p={p} onEdit={() => setEditing(p.id)} />)}
          </ul>
        </section>
      )}
      {answered.length > 0 && (
        <section aria-labelledby="pr-answered">
          <div className="row between">
            <h2 id="pr-answered">Answered <span className="quiet small">{answered.length}</span></h2>
            <button className="btn small ghost" onClick={() => setShowAnswered(!showAnswered)}>{showAnswered ? 'Hide' : 'Show'}</button>
          </div>
          {showAnswered && (
            <ul className="prayer-list">
              {answered.map((p) => editing === p.id ? <li key={p.id}><PrayerEditor prayer={p} canShare={canShare} onDone={closeEditor} /></li> : <PrayerCard key={p.id} p={p} onEdit={() => setEditing(p.id)} />)}
            </ul>
          )}
        </section>
      )}
      {me?.server?.together && !canShare && list.length > 0 && (
        <p className="tiny quiet">To share a prayer with others, join the <Link to="/group">group page</Link>. Nothing is shared unless you choose it.</p>
      )}
    </div>
  );
}

function PrayerCard({ p, onEdit }: { p: Prayer & { id: string }; onEdit: () => void }) {
  const [answering, setAnswering] = useState(false);
  const [answer, setAnswer] = useState('');
  const today = todayNum();
  const prayedToday = p.prayed?.includes(today);
  const passage = p.ref ? parseRef(p.ref) : null;
  async function prayed() {
    const days = [...new Set([...(p.prayed ?? []), today])].slice(-60);
    await patchRecord('prayers', p.id, { prayed: days });
  }
  async function markAnswered() {
    const next = { ...p, answeredAt: Date.now(), answer: answer.trim() || undefined };
    await patchRecord('prayers', p.id, { answeredAt: next.answeredAt, answer: next.answer ?? null });
    if (p.shared) void syncShared(p.id, next);
    setAnswering(false);
    toast('Marked answered. Praise God.');
  }
  async function reopen() {
    await patchRecord('prayers', p.id, { answeredAt: null, answer: null });
    if (p.shared) void syncShared(p.id, { ...p, answeredAt: null, answer: undefined });
  }
  async function remove() {
    await deleteRecord('prayers', p.id);
    if (p.shared) void syncShared(p.id, { ...p, shared: false });
    toast('Prayer removed.', { label: 'Undo', run: () => void putRecord('prayers', p.id, p).then(() => { if (p.shared) void syncShared(p.id, p); }) });
  }
  return (
    <li className={`card prayer ${p.answeredAt ? 'is-answered' : ''}`}>
      <p className="prayer-text">{p.text}</p>
      {passage && <Link className="small" to={readerPath(passage.start)}>{formatPassage(passage)}</Link>}
      <p className="tiny quiet prayer-meta">
        {KINDS.find((k) => k.id === p.kind)?.label ?? ''}{p.kind ? ' · ' : ''}Added {new Date(p.createdAt).toLocaleDateString()}
        {p.prayed?.length ? ` · Prayed on ${p.prayed.length} ${p.prayed.length === 1 ? 'day' : 'days'}` : ''}
        {p.shared ? ' · Shared with the group' : ''}
      </p>
      {p.answeredAt && (
        <div className="prayer-answer">
          <strong className="small">Answered {new Date(p.answeredAt).toLocaleDateString()}</strong>
          {p.answer && <p className="small" style={{ margin: '2px 0 0' }}>{p.answer}</p>}
        </div>
      )}
      {answering ? (
        <div className="stack tight mt">
          <label className="field">
            <span>How did God answer? (optional)</span>
            <textarea className="input" rows={2} value={answer} onChange={(e) => setAnswer(e.target.value)} maxLength={600} />
          </label>
          <div className="row">
            <button className="btn primary small" onClick={() => void markAnswered()}><Check aria-hidden /> Mark answered</button>
            <button className="btn small ghost" onClick={() => setAnswering(false)}>Cancel</button>
          </div>
        </div>
      ) : (
        <div className="row wrap prayer-actions">
          {!p.answeredAt && (
            <button className={`btn small ${prayedToday ? '' : 'primary'}`} disabled={prayedToday} onClick={() => void prayed()}>
              {prayedToday ? <><Check aria-hidden /> Prayed today</> : 'I prayed today'}
            </button>
          )}
          {!p.answeredAt ? (
            <button className="btn small" onClick={() => setAnswering(true)}>Answered</button>
          ) : (
            <button className="btn small ghost" onClick={() => void reopen()}><RotateCcw aria-hidden /> Still praying</button>
          )}
          <button className="icon-btn" aria-label="Edit prayer" onClick={onEdit}><Pencil /></button>
          <button className="icon-btn" aria-label="Remove prayer" onClick={() => void remove()}><Trash2 /></button>
        </div>
      )}
    </li>
  );
}

function PrayerEditor({ prayer, verse, canShare, onDone }: { prayer?: Prayer & { id: string }; verse?: number; canShare: boolean; onDone: () => void }) {
  const [text, setText] = useState(prayer?.text ?? '');
  const [ref, setRef] = useState(prayer?.ref ?? (verse ? formatVerse(verse) : ''));
  const [kind, setKind] = useState<PrayerKind | undefined>(prayer?.kind);
  const [shared, setShared] = useState(!!prayer?.shared);
  const [err, setErr] = useState<unknown>(null);
  const parsed = useMemo(() => (ref.trim() ? parseRef(ref) : null), [ref]);
  const refProblem = ref.trim() && !parsed ? 'That reference was not understood. Try “John 14:13” or “Psalm 23”.' : '';
  async function save() {
    if (!text.trim() || refProblem) return;
    const id = prayer?.id ?? newId();
    const next: Prayer = {
      ...(prayer ?? {}), text: text.trim(), ref: parsed ? formatPassage(parsed) : undefined, kind, shared: canShare ? shared : !!prayer?.shared, createdAt: prayer?.createdAt ?? Date.now(),
    };
    try {
      await putRecord('prayers', id, next as unknown as Record<string, unknown>);
      if (next.shared || prayer?.shared) void syncShared(id, next);
      toast(prayer ? 'Saved.' : 'Added to your prayer list.');
      onDone();
    } catch (e) {
      setErr(e);
    }
  }
  return (
    <form className="card stack tight prayer-editor" onSubmit={(e) => { e.preventDefault(); void save(); }}>
      <label className="field">
        <span>What are you praying for?</span>
        <textarea className="input" rows={3} value={text} onChange={(e) => setText(e.target.value)} maxLength={600} autoFocus placeholder="Healing for Mum; wisdom at work; the missionaries in Peru…" />
      </label>
      <label className="field">
        <span>A verse to pray with (optional)</span>
        <input className="input" value={ref} onChange={(e) => setRef(e.target.value)} placeholder="Philippians 4:6" aria-invalid={!!refProblem} />
        {refProblem ? <small className="pw-check bad">{refProblem}</small> : parsed ? <small className="quiet">{formatPassage(parsed)}</small> : null}
      </label>
      <div className="row wrap" role="radiogroup" aria-label="Who it is for">
        {KINDS.map((k) => <button key={k.id} type="button" role="radio" aria-checked={kind === k.id} className={`chip ${kind === k.id ? 'on' : ''}`} onClick={() => setKind(kind === k.id ? undefined : k.id)}>{k.label}</button>)}
      </div>
      {canShare && (
        <label className="check">
          <input type="checkbox" checked={shared} onChange={(e) => setShared(e.target.checked)} />
          <span><Users size={14} aria-hidden /> Share with the group page, so others who joined can pray too. Your name shows with it.</span>
        </label>
      )}
      <ErrorBox error={err} />
      <div className="row">
        <button className="btn primary" type="submit" disabled={!text.trim() || !!refProblem}>{prayer ? 'Save' : 'Add prayer'}</button>
        <button className="btn ghost" type="button" onClick={onDone}>Cancel</button>
      </div>
    </form>
  );
}

// ---------------------------------------------------------------- on the group page

interface SharedPrayer { id: string; name: string; mine: boolean; text: string; ref: string | null; createdAt: number; answeredAt: number | null; answer: string | null; prayed: number; prayedToday: boolean }

/** Prayer requests others shared, for people who joined the group page. */
export function GroupPrayers() {
  const [list, setList] = useState<SharedPrayer[] | null>(null);
  const [err, setErr] = useState<unknown>(null);
  const { me } = useSession();
  const load = () => get<{ prayers: SharedPrayer[] }>(`/group/prayers?day=${todayNum()}`).then((r) => setList(r.prayers), setErr);
  useEffect(() => {
    void load();
  }, []);
  async function prayed(id: string) {
    // The count is of people, not days, so it comes back from the server rather than being added to here.
    setList((l) => l?.map((p) => (p.id === id ? { ...p, prayedToday: true } : p)) ?? l);
    await post(`/group/prayers/${id}/prayed?day=${todayNum()}`).then(load, setErr);
  }
  async function takeDown(id: string) {
    await del(`/group/prayers/${id}`).catch(setErr);
    void load();
  }
  return (
    <section className="section" aria-labelledby="gp-h">
      <div className="section-head"><h2 id="gp-h">Prayer requests</h2><Link className="small" to="/me/prayers">Your prayer list</Link></div>
      <ErrorBox error={err} />
      {!list ? <Lines /> : !list.length ? (
        <p className="small quiet">No one has shared a prayer yet. Share one from your prayer list in My Study.</p>
      ) : (
        <ul className="prayer-list">
          {list.map((p) => {
            const passage = p.ref ? parseRef(p.ref) : null;
            return (
              <li key={p.id} className={`card prayer ${p.answeredAt ? 'is-answered' : ''}`}>
                <p className="prayer-text">{p.text}</p>
                {passage && <Link className="small" to={readerPath(passage.start)}>{formatPassage(passage)}</Link>}
                <p className="tiny quiet prayer-meta">{p.mine ? 'You' : p.name} · {new Date(p.createdAt).toLocaleDateString()}{p.prayed ? ` · ${p.prayed} ${p.prayed === 1 ? 'person has' : 'people have'} prayed` : ''}</p>
                {p.answeredAt && (
                  <div className="prayer-answer">
                    <strong className="small">Answered {new Date(p.answeredAt).toLocaleDateString()}</strong>
                    {p.answer && <p className="small" style={{ margin: '2px 0 0' }}>{p.answer}</p>}
                  </div>
                )}
                <div className="row wrap prayer-actions">
                  {!p.answeredAt && !p.mine && (
                    <button className={`btn small ${p.prayedToday ? '' : 'primary'}`} disabled={p.prayedToday} onClick={() => void prayed(p.id)}>
                      {p.prayedToday ? <><Check aria-hidden /> Prayed today</> : 'I prayed'}
                    </button>
                  )}
                  {me?.user.role === 'admin' && !p.mine && (
                    <button className="btn small ghost danger" onClick={() => void takeDown(p.id)}>Take down</button>
                  )}
                  {p.mine && <Link className="btn small ghost" to="/me/prayers"><Share2 aria-hidden /> Change in your list</Link>}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
