import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { ChevronRight, CalendarCheck, HandHeart, Sprout, NotebookPen, Highlighter, Brain, Bookmark, Check, Flag, RotateCcw, Trash2 } from 'lucide-react';
import { HIGHLIGHT_COLORS, activityId, placePart, noteReference, noteOverlaps, formatVerse, parseRef, parseRefList, readerPath } from '@sb/shared';
import { logActs, logFirst, planTicked, stamp } from '../lib/game';
import { passageVerses, useBible, useContent, verseRawOf, verseTextOf } from '../lib/library';
import { deleteRecord, patchRecord, putRecord, useCollection } from '../lib/sync';
import { useListReturn } from '../lib/listReturn';
import { readingLink, planPosition, type Plan } from '../components/PlanGuide';
import { useGame } from '../components/Game';
import { Empty, Lines, useMedia, Tabs, toast, useTitle } from '../components/ui';
import type { Note } from './ReaderTools';
import { Progress } from './Progress';
import { Prayers } from './Prayers';

type Tab = 'progress' | 'notes' | 'highlights' | 'bookmarks' | 'prayers' | 'followups' | 'plans' | 'memory';
const DAY = 86_400_000;
const BOXES = [0, 1, 3, 7, 14, 30, 60];
/** The step a verse reaches after five right in a row: by heart. */
const HEART_BOX = 5;

export interface MemoryCard { ref: string; box: number; due: number; added?: number }
export function dueMemory<T extends MemoryCard>(list: T[]) {
  return list.filter((m) => m.due <= Date.now());
}

const titles: Record<Tab, string> = {
  notes: 'Notes', highlights: 'Highlights', bookmarks: 'Bookmarks', prayers: 'Prayers',
  plans: 'Reading plans', memory: 'Memory verses', followups: 'Follow-ups', progress: 'Progress',
};

function Directory() {
  const game = useGame();
  const navigate = useNavigate();
  const count = {
    notes: useCollection('notes')?.length,
    highlights: useCollection('highlights')?.length,
    bookmarks: useCollection('bookmarks')?.length,
    plans: useCollection('plans')?.length,
    memory: dueMemory(useCollection<MemoryCard>('memory') ?? []).length + ' due',
    prayers: (useCollection<{answeredAt?: number}>('prayers') ?? []).filter(p => !p.answeredAt).length + ' open',
    followups: (useCollection<{done?: boolean}>('followups') ?? []).filter(f => !f.done).length + ' open',
    progress: game?.show ? `Level ${game.view.level} · ${game.view.stage.name}` : '',
  };
  const row = (key: Tab, Icon: typeof Bookmark) =>
    <Link to={`/me/${key}`}><Icon aria-hidden /><strong className="grow">{titles[key]}</strong><small>{count[key]}</small><ChevronRight aria-hidden /></Link>;
  return <>
    <form className="mt" onSubmit={e => {
      e.preventDefault();
      navigate('/me/notes?q=' + encodeURIComponent(String(new FormData(e.currentTarget).get('q'))));
    }}><input type="search" className="input" name="q" placeholder="Find a note, tag or passage" aria-label="Find a note, tag or passage" /></form>
    <section className="next-section"><h2 className="eyebrow">Saved</h2>
      <div className="destination-list">{row('notes', NotebookPen)}{row('highlights', Highlighter)}{row('bookmarks', Bookmark)}</div>
    </section>
    <section className="next-section"><h2 className="eyebrow">Study &amp; prayer</h2>
      <div className="destination-list">{row('plans', CalendarCheck)}{row('memory', Brain)}{row('prayers', HandHeart)}{row('followups', Flag)}</div>
    </section>
    <section className="next-section"><h2 className="eyebrow">Growth</h2>
      <div className="destination-list">{row('progress', Sprout)}</div>
    </section>
  </>;
}

export function MyStudy() {
  const { tab: t } = useParams();
  const navigate = useNavigate();
  const tab = t as Tab;
  const small = useMedia('(max-width: 960px)');
  useTitle('My Study');
  return (
    <div className="page">
      {!tab || !Object.hasOwn(titles, tab) ? <><h1>My Study</h1><Directory /></> : <>
        <Link to="/me" className="small">← My Study</Link>
        <h1 className="mt mb">{titles[tab]}</h1>
        {!small && <Tabs<Tab> label="My Study" value={tab} onChange={v => navigate(`/me/${v}`, { replace: true })}
          items={(Object.keys(titles) as Tab[]).map(id => ({ id, label: titles[id] }))} />}
      </>}
      {tab === 'progress' && <Progress />}
      {tab === 'notes' && <Notes />}
      {tab === 'highlights' && <Highlights />}
      {tab === 'bookmarks' && <Bookmarks />}
      {tab === 'prayers' && <Prayers />}
      {tab === 'followups' && <Followups />}
      {tab === 'plans' && <Plans />}
      {tab === 'memory' && <Memory />}
    </div>
  );
}

function Notes() {
  const notes = useCollection<Note>('notes');
  const [params, setParams] = useSearchParams();
  const remember = useListReturn();
  const tag = params.get('tag') ?? '';
  const q = params.get('q') ?? '';
  const setTag = (tag: string) => setParams({ tag, q }, { replace: true });
  const tags = useMemo(() => [...new Set((notes ?? []).flatMap((n) => n.tags ?? []))].sort(), [notes]);
  if (!notes) return <Lines />;
  if (!notes.length) return <Empty title="No notes yet" action={<Link className="btn primary" to="/read">Open the reader</Link>}>To make your first note, tap a verse in the reader, then choose Note.</Empty>;
  const passage = parseRef(q);
  const shown = notes.filter(n => (!tag || n.tags?.includes(tag)) && (passage
    ? noteOverlaps(n, passage.start, passage.end)
    : [n.text, noteReference(n), ...(n.tags ?? [])].join(' ').toLowerCase().includes(q.trim().toLowerCase()))).sort((a, b) => b.updatedAt - a.updatedAt);
  return (
    <>
      <input type="search" className="input mb" aria-label="Find a note, tag or passage" placeholder="Find a note, tag or passage" value={q} onChange={e => setParams({ tag, q: e.target.value }, { replace: true })} />
      {!shown.length && <p className="quiet">No matching notes.</p>}
      {tags.length > 0 && (
        <div className="row wrap mb">
          <button className={`chip ${!tag ? 'on' : ''}`} onClick={() => setTag('')}>All</button>
          {tags.map((t) => <button key={t} className={`chip ${tag === t ? 'on' : ''}`} onClick={() => setTag(t)}>{t}</button>)}
        </div>
      )}
      <ul className="list" onClickCapture={remember}>
        {shown.map((n) => (
          <li key={n.id}>
            <Link className="list-item" to={readerPath(n.v) + '?note=' + encodeURIComponent(n.id)}>
              <span className="stack tight grow">
                <strong className="small">{noteReference(n)}{n._conflict && <span className="badge" style={{ marginLeft: 8 }}>Two versions</span>}</strong>
                <span className="small" style={{ whiteSpace: 'pre-line' }}>{n.text.slice(0, 280)}{n.text.length > 280 ? '…' : ''}</span>
                <span className="tiny quiet">{new Date(n.updatedAt).toLocaleDateString()}{n.tags?.length ? ` · ${n.tags.join(', ')}` : ''}</span>
              </span>
            </Link>
            <Link className="small" state={{ lookup: true }} to={readerPath(n.v)}>Read passage</Link>
          </li>
        ))}
      </ul>
    </>
  );
}

function Highlights() {
  const hl = useCollection<{ v: number; color?: string; underline?: boolean; from?: number; to?: number; text?: string }>('highlights');
  const { bible } = useBible();
  const [color, setColor] = useState('');
  if (!hl) return <Lines />;
  if (!hl.length) return <Empty title="No highlights yet" action={<Link className="btn primary" to="/read">Open the reader</Link>}>Tap a verse in the reader and choose a color.</Empty>;
  const shown = hl.filter((h) => !color || h.color === color).sort((a, b) => a.v - b.v || (a.from ?? -1) - (b.from ?? -1));
  return (
    <>
      <div className="row wrap mb" role="group" aria-label="Filter by color">
        <button className={`chip ${!color ? 'on' : ''}`} onClick={() => setColor('')}>All colors</button>
        {HIGHLIGHT_COLORS.map((c) => (
          <button key={c} className={`chip ${color === c ? 'on' : ''}`} onClick={() => setColor(c)}>
            <span style={{ width: 14, height: 14, borderRadius: '50%', background: `var(--hl-${c})`, display: 'inline-block' }} aria-hidden /> {c[0].toUpperCase() + c.slice(1)}
          </button>
        ))}
      </div>
      <div className="verse-list">
        {shown.map((h) => (
          <div key={h.id} className="item row" style={{ alignItems: 'flex-start' }}>
            <span style={{ width: 6, alignSelf: 'stretch', borderRadius: 3, background: h.color ? `var(--hl-${h.color})` : 'transparent', borderBottom: h.underline ? '2px solid var(--accent)' : undefined }} aria-hidden />
            <div className="grow">
              <Link className="ref" to={readerPath(h.v)}>{formatVerse(h.v)}</Link>
              {/* A highlight on part of a verse shows its words marked inside the verse. */}
              <div className="text">{bible ? <MarkedVerse text={h.text ? verseRawOf(bible, h.v) : verseTextOf(bible, h.v)} part={h} color={h.color} underline={h.underline} /> : ''}</div>
            </div>
          </div>
        ))}
      </div>
    </>
  );
}

function Bookmarks() {
  const bm = useCollection<{ v?: number; answer?: string; title?: string; createdAt: number }>('bookmarks');
  const { bible } = useBible();
  if (!bm) return <Lines />;
  if (!bm.length) return <Empty title="No bookmarks yet">Tap a verse in the reader and choose Bookmark. Answers you save show here too.</Empty>;
  return (
    <ul className="list">
      {bm.sort((a, b) => b.createdAt - a.createdAt).map((b) => (
        <li key={b.id} className="row">
          <Bookmark size={18} aria-hidden style={{ color: 'var(--accent)', flex: 'none' }} />
          {b.v ? (
            <Link className="list-item grow" to={readerPath(b.v)}>
              <span className="grow"><strong className="small">{formatVerse(b.v)}</strong><br /><span className="small quiet">{bible ? verseTextOf(bible, b.v) : ''}</span></span>
            </Link>
          ) : (
            <Link className="list-item grow" to={`/answers/${b.answer}`}><span className="grow"><strong className="small">Answer</strong><br /><span className="small">{b.title}</span></span></Link>
          )}
          <button className="icon-btn" aria-label="Remove bookmark" onClick={() => { void deleteRecord('bookmarks', b.id); toast('Bookmark removed.', { label: 'Undo', run: () => void putRecord('bookmarks', b.id, b) }); }}><Trash2 /></button>
        </li>
      ))}
    </ul>
  );
}

function Followups() {
  const notes = useCollection('notes');
  const list = useCollection<{ text: string; ref?: string; noteId?: string; done: boolean; createdAt: number }>('followups');
  const [showDone, setShowDone] = useState(false);
  if (!list) return <Lines />;
  if (!list.length) return <Empty title="Nothing to follow up">When a question comes up while you read or study, park it with Later. It waits here and on Home.</Empty>;
  const shown = list.filter((f) => showDone || !f.done).sort((a, b) => b.createdAt - a.createdAt);
  return (
    <>
      <label className="check"><input type="checkbox" checked={showDone} onChange={(e) => setShowDone(e.target.checked)} /> Show finished ones</label>
      <ul className="list">
        {shown.map((f) => {
          const p = f.ref ? parseRefList(f.ref)[0] : null;
          return (
            <li key={f.id} className="row" style={{ minHeight: 56 }}>
              <Flag size={18} aria-hidden style={{ color: f.done ? 'var(--quiet)' : 'var(--accent)', flex: 'none' }} />
              <span className="grow" style={{ textDecoration: f.done ? 'line-through' : undefined }}>{p ? <Link state={{ lookup: true }} to={readerPath(p.start) + (f.noteId && notes?.some(n => n.id === f.noteId) ? '?note=' + encodeURIComponent(f.noteId) : '')}>{f.noteId && notes && !notes.some(n => n.id === f.noteId) ? `Note removed · Read ${f.ref}` : f.text}</Link> : f.text}</span>
              <button className="icon-btn" aria-label={f.done ? 'Mark not done' : 'Mark done'} onClick={() => void patchRecord('followups', f.id, { done: !f.done }).then(() => void (!f.done && logFirst('followup-done')))}>{f.done ? <RotateCcw /> : <Check />}</button>
              <button className="icon-btn" aria-label="Delete" onClick={() => { void deleteRecord('followups', f.id); toast('Deleted.', { label: 'Undo', run: () => void putRecord('followups', f.id, f) }); }}><Trash2 /></button>
            </li>
          );
        })}
      </ul>
    </>
  );
}

function Plans() {
  const navigate = useNavigate();
  const content = useContent();
  const mine = useCollection<Plan>('plans');
  const [open, setOpen] = useState<string | null>(null);
  if (!content || !mine) return <Lines />;
  return (
    <div className="stack">
      {content.plans.map((plan) => {
        const p = mine.find((m) => m.id === plan.id);
        const { day: next, part } = planPosition(plan, p ?? { done: [] });
        return (
          <div key={plan.id} className="card">
            <div className="row between wrap">
              <div className="grow">
                <h3>{plan.name}</h3>
                <p className="small quiet" style={{ margin: 0 }}>{plan.description} {plan.days.length} days.</p>
              </div>
              {p ? (
                <button className="btn small ghost" onClick={() => setOpen(open === plan.id ? null : plan.id)}>{open === plan.id ? 'Hide days' : 'Show days'}</button>
              ) : (
                <button className="btn small primary" onClick={async () => {
                  try {
                    await putRecord('plans', plan.id, { start: new Date().toISOString().slice(0, 10), done: [], day: 0, part: 0 });
                    void logFirst('plan');
                    navigate(readingLink(plan.id, 0, 0, plan.days[0][0]));
                  } catch { toast('Could not start this plan. Try again.'); }
                }}>Start</button>
              )}
            </div>
            {p && (
              <>
                <div className="progress mt"><i style={{ width: `${(p.done.length / plan.days.length) * 100}%` }} /></div>
                <p className="tiny quiet">{p.done.length} of {plan.days.length} days{next >= 0 ? `. Next: day ${next + 1}, ${plan.days[next].join(', ')}` : '. Finished.'}</p>
                {next >= 0 && <Link className="btn small primary" to={readingLink(plan.id, next, part, plan.days[next][part])}>Resume {plan.days[next][part]}</Link>}
              </>
            )}
            {p && open === plan.id && (
              <div className="mt" style={{ maxHeight: 360, overflowY: 'auto' }}>
                {plan.days.map((d, i) => (
                  <div key={i} className="row between"><label className="check" style={{ minHeight: 40, padding: '4px 0' }}>
                    <input type="checkbox" checked={p.done.includes(i)} onChange={(e) => {
                      const done = e.target.checked ? [...p.done, i] : p.done.filter((x) => x !== i);
                      const skipped = (p.skipped ?? []).filter(day => day !== i);
                      if (!e.target.checked) skipped.push(i);
                      void patchRecord('plans', plan.id, { done, skipped }).then(() => planTicked(plan.id, done.length, plan.days.length));
                    }} />
                    <span className="small">Day {i + 1} · {d.join(', ')}</span>
                  </label><Link className="small" to={readingLink(plan.id, i, i === next ? part : 0, d[i === next ? part : 0])}>Read</Link></div>
                ))}
                <button className="btn small ghost danger mt" onClick={() => { void deleteRecord('plans', plan.id); toast('Plan stopped.', { label: 'Undo', run: () => void putRecord('plans', plan.id, p) }); }}>Stop this plan</button>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

function Memory() {
  const cards = useCollection<MemoryCard>('memory');
  const content = useContent();
  const { bible } = useBible();
  const [reveal, setReveal] = useState(false);
  if (!cards || !content) return <Lines />;
  const due = dueMemory(cards).sort((a, b) => a.due - b.due);
  const current = due[0];
  const textOf = (ref: string) => {
    const p = parseRef(ref);
    return bible && p ? passageVerses(bible, p).map((v) => v.text).join(' ') : '';
  };
  function grade(ok: boolean) {
    if (!current) return;
    const box = ok ? Math.min(current.box + 1, BOXES.length - 1) : 0;
    const card = current;
    void patchRecord('memory', card.id, { box, due: Date.now() + (ok ? BOXES[box] * DAY : 10 * 60 * 1000) }).then(() => {
      const s = stamp();
      // A review earns points once a verse a day. Five right in a row puts a verse by heart.
      const acts = [{ id: activityId.review(s.day, card.id), data: { ...s, card: card.id, ref: card.ref, ok } }];
      if (ok && box >= HEART_BOX) acts.push({ id: activityId.heart(card.id), data: { ...s, card: card.id, ref: card.ref, ok } });
      return logActs(acts);
    });
    setReveal(false);
  }
  function addSet(refs: string[]) {
    for (const r of refs) {
      const id = r.toLowerCase().replace(/\s+/g, '-');
      if (!cards!.some((c) => c.id === id)) void putRecord('memory', id, { ref: r, box: 0, due: Date.now(), added: Date.now() });
    }
    void logFirst('memory-add');
    toast('Added to your memory verses.');
  }
  return (
    <div className="stack">
      {current ? (
        <div className="card">
          <p className="eyebrow">Review · {due.length} ready</p>
          <h2>{current.ref}</h2>
          {reveal ? (
            <>
              <p className="passage mt">{textOf(current.ref)}</p>
              <div className="row mt">
                <button className="btn" onClick={() => grade(false)}>Not yet</button>
                <button className="btn primary" onClick={() => grade(true)}>I knew it</button>
              </div>
            </>
          ) : (
            <>
              <p className="quiet small mt">Say the verse from memory, then check.</p>
              <button className="btn primary mt" onClick={() => setReveal(true)}>Show the verse</button>
            </>
          )}
        </div>
      ) : (
        <div className="note-box">{cards.length ? 'Nothing to review right now. Verses come back on a widening schedule: tomorrow, then in three days, a week, two weeks and a month.' : 'No memory verses yet. Add a set below, or add verses from a study session.'}</div>
      )}
      {cards.length > 0 && (
        <section className="section">
          <h2>Your verses</h2>
          <ul className="list">
            {cards.sort((a, b) => (a.added ?? 0) - (b.added ?? 0)).map((c) => (
              <li key={c.id} className="row" style={{ minHeight: 52 }}>
                <span className="grow"><strong className="small">{c.ref}</strong><br /><span className="tiny quiet">{c.due <= Date.now() ? 'Ready to review' : `Next review ${new Date(c.due).toLocaleDateString()}`}</span></span>
                <button className="icon-btn" aria-label={`Remove ${c.ref}`} onClick={() => { void deleteRecord('memory', c.id); toast('Removed.', { label: 'Undo', run: () => void putRecord('memory', c.id, c) }); }}><Trash2 /></button>
              </li>
            ))}
          </ul>
        </section>
      )}
      <section className="section">
        <h2>Memory sets</h2>
        <div className="cards">
          {content.memorySets.map((s) => (
            <div key={s.id} className="card">
              <h3>{s.name}</h3>
              <p className="small quiet">{s.refs.join(', ')}</p>
              <button className="btn small" onClick={() => addSet(s.refs)}>Add these</button>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

/** A verse with the marked words shown where they were marked: by the saved offsets, then by finding the words. */
function MarkedVerse({ text, part, color, underline }: { text: string; part: { from?: number; to?: number; text?: string }; color?: string; underline?: boolean }) {
  const words = part.text;
  if (!words) return <>{text}</>;
  const at = placePart(text, { from: part.from ?? 0, to: part.to ?? 0, text: words });
  if (!at) return <>“{words}” <span className="quiet">· {text.trim()}</span></>;
  return (
    <>
      {text.slice(0, at[0]).trimStart()}
      <mark className={`part ${color ? `hl-${color}` : ''} ${underline ? 'ul' : ''}`}>{text.slice(at[0], at[1])}</mark>
      {text.slice(at[1]).trimEnd()}
    </>
  );
}
