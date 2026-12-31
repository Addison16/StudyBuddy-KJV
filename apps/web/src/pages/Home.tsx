import { Link } from 'react-router';
import { CalendarCheck, GraduationCap, ChevronRight, ArrowRight, BookOpen, ScrollText, Check, Flag, Brain, MapPin, Hourglass, Network } from 'lucide-react';
import { BOOK_BY_ID, noteReference, type NoteRange, parseRef, parseRefList, readerPath, verseDay } from '@sb/shared';
import { passageVerses, useBible, useContent } from '../lib/library';
import { useMe } from '../lib/session';
import { patchRecord, useCollection } from '../lib/sync';
import { Hint, toast, useMinute, useTitle } from '../components/ui';
import { dueMemory } from './MyStudy';
import { Notices } from '../components/Notices';
import { useStudyList, useNextSessions } from './Studies';
import { readingLink, planPosition, type Plan } from '../components/PlanGuide';
import { usePrefs } from '../lib/prefs';
import { editionById } from '@sb/shared';
import { YourTreeCard } from '../components/Game';
import { logFirst } from '../lib/game';

export function Home() {
  useTitle('');
  const me = useMe();
  const content = useContent();
  const { bible } = useBible();
  const reading = useCollection<{ book: string; ch: number; verse?: number }>('reading');
  const { list } = useStudyList();
  const current = useNextSessions(list);
  const prefs = usePrefs();
  const edition = editionById(prefs.edition);
  const notes = useCollection<NoteRange & { text: string }>('notes');
  const followups = useCollection<{ text: string; ref?: string; done: boolean; createdAt: number; noteId?: string }>('followups');
  const plans = useCollection<Plan>('plans');
  const memory = useCollection<{ ref: string; box: number; due: number }>('memory');

  const last = reading?.find((r) => r.id === 'last');
  const lastBook = last ? BOOK_BY_ID[last.book] : undefined;
  const now = useMinute();
  const day = verseDay(now);
  const vodRef = content?.verseOfDay[day % content.verseOfDay.length];
  const vodP = vodRef ? parseRef(vodRef) : null;
  const vodText = bible && vodP ? passageVerses(bible, vodP).map((v) => v.text).join(' ') : '';

  const open = (followups ?? []).filter((f) => !f.done).sort((a, b) => b.createdAt - a.createdAt);
  const due = dueMemory(memory ?? []);
  const hour = new Date(now).getHours();
  const greet = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  const firstTime = !last && !current.length && !plans?.length;
  const recent = notes?.filter(n => n.text).sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 3);

  return (
    <div className="page home-page">
      <div className="page-head">
        <div>
          <p className="eyebrow">{new Date(now).toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}</p>
          <h1>{greet}, {me.user.displayName.split(' ')[0]}</h1>
        </div>
      </div>

      <Notices />

      <div className="home-grid">
      <div>
      <section className="reading-hero design-banner">
        {prefs.design === 'classic' && prefs.artwork && <svg viewBox="0 0 358 160" aria-hidden preserveAspectRatio="xMaxYMax slice">
          <circle cx="283" cy="54" r="24" fill="currentColor" />
          {[31,40,49,58].map(r => <circle key={r} cx="283" cy="54" r={r} fill="none" stroke="currentColor" opacity=".26" />)}
          <path fill="var(--hill-far)" d="M70 160L247 55L287 74L315 58L338 66L359 42V160Z" />
          <path fill="var(--hill-mid)" d="M0 160L187 86L225 94L285 74L327 95L359 68V160Z" />
          <path fill="var(--banner-base)" d="M70 160Q165 100 202 108T359 80V160Z" />
          <path fill="var(--hill-near)" d="M140 160Q222 118 263 128T359 95V160Z" />
          {[0,1,2,3,4].map(i => <path key={i} transform={`translate(0 ${i*5})`} fill="none" stroke="currentColor" d="M225 164Q270 140 305 135T360 115" opacity=".45"/>)}
        </svg>}
        <p className="eyebrow">{firstTime ? 'Start here' : 'Continue reading'}</p>
        <h2>{firstTime ? 'Meet Jesus' : lastBook ? `${lastBook.name} ${last!.ch}${last!.verse ? ':' + last!.verse : ''}` : 'Open the Bible'}</h2>
        <Link className="btn primary" to={firstTime ? '/studies/meet-jesus/session/1' : '/read'}>
          <BookOpen aria-hidden />{firstTime ? 'Begin with John 1' : `Resume in ${edition.short}`} <ArrowRight aria-hidden />
        </Link>
      </section>
      {firstTime && <Link className="small overview-link" to="/studies/meet-jesus">See all 21 sessions in the Gospel of John</Link>}

      </div>
      <section className="next-section">
        <div className="section-head"><h2>Up next</h2><Link to="/me/plans" className="small">All plans</Link></div>
        <div className="destination-list">
          {plans?.map(p => {
            const plan = content?.plans.find(x => x.id === p.id);
            if (!plan) return null;
            const { day, part } = planPosition(plan, p);
            if (day < 0) return <Link key={p.id} to="/me/plans"><Check /><strong>{plan.name} · Finished</strong></Link>;
            const today = plan.days[day];
            return <Link key={p.id} to={readingLink(plan.id, day, part, today[part])}><CalendarCheck aria-hidden />
              <span className="grow">
                <strong>Resume {today[part]}</strong>
                <small>Day {day + 1} of {plan.days.length}{today.length > 1 && ` · Reading ${part + 1} of ${today.length}`}</small>
                <span className="progress plan-progress"><i style={{ width: `${100 * (p.done.length + part / today.length) / plan.days.length}%` }} /></span>
                <small>{plan.name}</small>
              </span><ChevronRight />
            </Link>;
          })}
          {!plans?.length && <Link to="/me/plans"><CalendarCheck /><span className="grow"><strong>Choose a reading plan</strong><small>Find a pace that fits your day</small></span><ChevronRight /></Link>}
          {current.slice(0, 3).map(({study, place, index, url}) =>
            <Link key={study.id} to={url}><GraduationCap /><span className="grow"><strong>{place?.title ?? study.title}</strong>
              <small>Session {index + 1} of {study.sessions}{place ? ` · Step ${place.step + 1} of ${place.steps}` : ''}</small></span><ChevronRight /></Link>)}
          {!current.length && <Link to="/studies"><GraduationCap /><span className="grow"><strong>Explore Bible studies</strong><small>Browse topics and levels</small></span><ChevronRight /></Link>}
          {current.length > 3 && <Link to="/studies">All studies <ChevronRight /></Link>}
          {due.length > 0 && <Link to="/me/memory"><Brain /><span className="grow"><strong>Review {due.length} memory verse{due.length === 1 ? '' : 's'}</strong><small>{due[0].ref}</small></span><ChevronRight /></Link>}
        </div>
      </section>

      <div className="home-reading">
      {vodRef && (
        <section className="section">
          <p className="eyebrow">Verse for today</p>
          <blockquote className="pinned" style={{ margin: 0 }}>
            {vodText || '…'}
            <Link className="ref" style={{ marginTop: 8, marginBottom: 0 }} state={{ lookup: true }} to={vodP ? readerPath(vodP) : '/read'}>{vodRef}</Link>
          </blockquote>
        </section>
      )}

      <YourTreeCard />

      <section className="section">
        <Link to="/map" className="card link row">
          <MapPin aria-hidden style={{ color: 'var(--accent)' }} />
          <span className="grow"><strong>Bible places</strong><span className="small quiet" style={{ display: 'block' }}>Where the towns, lands and seas of the Bible were</span></span>
          <ArrowRight aria-hidden />
        </Link>
        <Link to="/timeline" className="card link row" style={{ marginTop: 8 }}>
          <Hourglass aria-hidden style={{ color: 'var(--accent)' }} />
          <span className="grow"><strong>Bible timeline</strong><span className="small quiet" style={{ display: 'block' }}>Trace Scripture and world history from Creation to today</span></span>
          <ArrowRight aria-hidden />
        </Link>
        <Link to="/timeline?view=family" className="card link row" style={{ marginTop: 8 }}>
          <Network aria-hidden style={{ color: 'var(--accent)' }} />
          <span className="grow"><strong>Bible families</strong><span className="small quiet" style={{ display: 'block' }}>Follow relatives, compare lifetimes and trace the line to Jesus</span></span>
          <ArrowRight aria-hidden />
        </Link>
        <Link to="/timeline?view=documents" className="card link row" style={{ marginTop: 8 }}>
          <ScrollText aria-hidden style={{ color: 'var(--accent)' }} />
          <span className="grow"><strong>Documents timeline</strong><span className="small quiet" style={{ display: 'block' }}>Dead Sea Scrolls, Textus Receptus and the resurrection</span></span>
          <ArrowRight aria-hidden />
        </Link>
      </section>

      </div>
      <div className="home-saved">
      {!!recent?.length && <section className="section">
        <div className="section-head"><h2>Recent notes</h2><Link className="small" to="/me/notes">All notes</Link></div>
        <div className="destination-list">{recent.map(n =>
          <Link key={n.id} to={readerPath(n.v) + '?note=' + encodeURIComponent(n.id)}>
            <span className="grow"><strong>{noteReference(n)}</strong><small>{n.text.slice(0, 90)}{n.text.length > 90 && '…'}</small></span>
            <ChevronRight aria-hidden />
          </Link>)}</div>
      </section>}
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
                  {f.ref && parseRefList(f.ref)[0] ? <Link state={{ lookup: true }} to={readerPath(parseRefList(f.ref)[0].start) + (f.noteId && notes?.some(n => n.id === f.noteId) ? '?note=' + encodeURIComponent(f.noteId) : '')}>{f.noteId && notes && !notes.some(n => n.id === f.noteId) ? `Note removed · Read ${f.ref}` : f.text}</Link> : f.text}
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
      </div>
      </div>
      <Hint id="home-ask">Your highlights, notes and progress are saved on this device and copied to your server, so they follow you to every device you sign in on.</Hint>
    </div>
  );
}
