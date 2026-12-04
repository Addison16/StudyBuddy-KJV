import { Link } from 'react-router';
import { ArrowRight, BookOpen, Check, Flag, Brain, MapPin, Hourglass } from 'lucide-react';
import { BOOK_BY_ID, parseRef, readerPath } from '@sb/shared';
import { passageVerses, useBible, useContent } from '../lib/library';
import { useMe } from '../lib/session';
import { deleteRecord, patchRecord, putRecord, useCollection } from '../lib/sync';
import { DepthMeter, Hint, toast, useTitle } from '../components/ui';
import { dueMemory } from './MyStudy';
import { Notices } from '../components/Notices';
import { YourTreeCard } from '../components/Game';
import { logFirst, planTicked } from '../lib/game';

export function Home() {
  useTitle('');
  const me = useMe();
  const content = useContent();
  const { bible } = useBible();
  const reading = useCollection<{ book: string; ch: number }>('reading');
  const progress = useCollection<{ done: number[]; last?: number }>('progress');
  const followups = useCollection<{ text: string; ref?: string; done: boolean; createdAt: number; noteId?: string }>('followups');
  const plans = useCollection<{ start: string; done: number[] }>('plans');
  const memory = useCollection<{ ref: string; box: number; due: number }>('memory');

  const last = reading?.find((r) => r.id === 'last');
  const lastBook = last ? BOOK_BY_ID[last.book] : undefined;
  const day = Math.floor(Date.now() / 86_400_000);
  const vodRef = content?.verseOfDay[day % content.verseOfDay.length];
  const vodP = vodRef ? parseRef(vodRef) : null;
  const vodText = bible && vodP ? passageVerses(bible, vodP).map((v) => v.text).join(' ') : '';

  const inProgress = (progress ?? []).filter((p) => p.done?.length).map((p) => ({ p, s: content?.studies.find((s) => s.id === p.id) })).filter((x) => x.s && x.p.done.length < x.s.sessions.length);
  const open = (followups ?? []).filter((f) => !f.done).sort((a, b) => b.createdAt - a.createdAt);
  const due = dueMemory(memory ?? []);
  const hour = new Date().getHours();
  const greet = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  const firstTime = !last && !(progress ?? []).length;

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <p className="eyebrow">{new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}</p>
          <h1>{greet}, {me.user.displayName.split(' ')[0]}</h1>
        </div>
      </div>

      <Notices />

      {firstTime ? (
        <Link to="/studies/meet-jesus" className="card link" style={{ borderColor: 'var(--accent)' }}>
          <p className="eyebrow">Start here</p>
          <h2>Meet Jesus: The Gospel of John</h2>
          <p className="quiet" style={{ margin: '6px 0 10px' }}>Twenty-one short sessions, one chapter at a time. Nothing is assumed.</p>
          <span className="btn primary">Begin with John 1 <ArrowRight /></span>
        </Link>
      ) : (
        <Link to={lastBook ? `/read/${lastBook.slug}/${last!.ch}` : '/read'} className="card link">
          <p className="eyebrow">Continue reading</p>
          <div className="row between">
            <h2>{lastBook ? `${lastBook.name} ${last!.ch}` : 'Open the Bible'}</h2>
            <BookOpen aria-hidden style={{ color: 'var(--accent)' }} />
          </div>
        </Link>
      )}

      <YourTreeCard />

      {vodRef && (
        <section className="section">
          <p className="eyebrow">Verse for today</p>
          <blockquote className="pinned" style={{ margin: 0 }}>
            {vodText || '…'}
            <Link className="ref" style={{ marginTop: 8, marginBottom: 0 }} to={vodP ? readerPath(vodP.start) : '/read'}>{vodRef}</Link>
          </blockquote>
        </section>
      )}

      {!!plans?.length && content && (
        <section className="section">
          <div className="section-head"><h2>Today's reading</h2><Link to="/me/plans" className="small">All plans</Link></div>
          <div className="stack">
            {plans.map((p) => {
              const plan = content.plans.find((x) => x.id === p.id);
              if (!plan) return null;
              const next = plan.days.findIndex((_, i) => !p.done.includes(i));
              if (next < 0) return <div key={p.id} className="card"><strong>{plan.name}</strong><p className="quiet small">Finished. Well done.</p></div>;
              const today = plan.days[next];
              const first = parseRef(today[0]);
              return (
                <div key={p.id} className="card row between">
                  <div className="grow">
                    <strong>{plan.name}</strong>
                    <p className="small quiet" style={{ margin: 0 }}>Day {next + 1} of {plan.days.length}: {today.join(', ')}</p>
                  </div>
                  {first && <Link className="btn small" to={readerPath(first.start)}>Read</Link>}
                  <button className="icon-btn" aria-label={`Mark day ${next + 1} done`} onClick={() => {
                    const done = [...p.done, next];
                    void patchRecord('plans', p.id, { done }).then(() => planTicked(p.id, done.length, plan.days.length));
                  }}><Check /></button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {inProgress.length > 0 && (
        <section className="section">
          <h2>Your studies</h2>
          <div className="cards">
            {inProgress.map(({ p, s }) => (
              <Link key={p.id} to={`/studies/${p.id}`} className="card link study-card">
                <h3>{s!.title}</h3>
                <div className="progress"><i style={{ width: `${(p.done.length / s!.sessions.length) * 100}%` }} /></div>
                <div className="meta"><span>{p.done.length} of {s!.sessions.length} sessions</span><DepthMeter depth={s!.depth} label={false} /></div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {due.length > 0 && (
        <section className="section">
          <Link to="/me/memory" className="card link row">
            <Brain aria-hidden style={{ color: 'var(--accent)' }} />
            <span className="grow"><strong>{due.length} memory verse{due.length === 1 ? '' : 's'}</strong> ready to review</span>
            <ArrowRight aria-hidden />
          </Link>
        </section>
      )}

      <section className="section">
        <Link to="/map" className="card link row">
          <MapPin aria-hidden style={{ color: 'var(--accent)' }} />
          <span className="grow"><strong>Bible places</strong><span className="small quiet" style={{ display: 'block' }}>Where the towns, lands and seas of the Bible were</span></span>
          <ArrowRight aria-hidden />
        </Link>
        <Link to="/timeline" className="card link row" style={{ marginTop: 8 }}>
          <Hourglass aria-hidden style={{ color: 'var(--accent)' }} />
          <span className="grow"><strong>Bible timeline</strong><span className="small quiet" style={{ display: 'block' }}>From the creation to Paul in Rome, by Ussher's dates</span></span>
          <ArrowRight aria-hidden />
        </Link>
      </section>

      <section className="section">
        <div className="section-head"><h2>Follow up</h2>{open.length > 0 && <Link to="/me/followups" className="small">See all</Link>}</div>
        {open.length === 0 ? (
          <p className="quiet small">Questions you park while reading or studying wait here. Tap a verse, then Later.</p>
        ) : (
          <ul className="list">
            {open.slice(0, 5).map((f) => (
              <li key={f.id} className="row" style={{ minHeight: 56 }}>
                <Flag size={18} aria-hidden style={{ color: 'var(--accent)', flex: 'none' }} />
                <span className="grow">
                  {f.ref && parseRef(f.ref) ? <Link to={readerPath(parseRef(f.ref)!.start)}>{f.text}</Link> : f.text}
                </span>
                <button className="icon-btn" aria-label="Mark done" onClick={() => {
                  void patchRecord('followups', f.id, { done: true }).then(() => logFirst('followup-done'));
                  toast('Marked done.', { label: 'Undo', run: () => void patchRecord('followups', f.id, { done: false }) });
                }}><Check /></button>
              </li>
            ))}
          </ul>
        )}
      </section>
      <Hint id="home-ask">Your highlights, notes and progress are saved on this device and copied to your server, so they follow you to every device you sign in on.</Hint>
      <span hidden>{String(!!putRecord && !!deleteRecord)}</span>
    </div>
  );
}
