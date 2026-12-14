import { useEffect } from 'react';
import { Link, useSearchParams } from 'react-router';
import { BookOpen, ExternalLink, Globe2, ScrollText } from 'lucide-react';
import { ageOf, fmtYear, parseRef, readerPath, vChapter, vVerse, type TimelineEvent } from '@sb/shared';
import { Lines, useMedia, useTitle } from '../components/ui';
import { useTimeline } from '../lib/timeline';
import { useBible, verseTextOf } from '../lib/library';
import { annals, crucifixion, documents, historyEvents, isaiah, patriarchs, quran, sinai, tacitus, type HistoryItem } from '../lib/history';
import '../styles/history.css';

const eras: [number, string][] = [
  [-4004, 'Creation and the early world'], [-2348, 'After the Flood'], [-1921, 'Patriarchs and Egypt'],
  [-1491, 'Exodus and the judges'], [-1095, 'Kings and kingdoms'], [-700, 'Exile and return'],
  [-400, 'Between the Testaments'], [-6, 'Jesus and the apostles'], [70, 'Early Christian witnesses'],
  [500, 'Manuscripts and empires'], [1000, 'The medieval world'], [1450, 'Printing and the Reformation'],
  [1700, 'New editions and discoveries'], [1900, 'The modern world'],
];
const views = [['all', 'All history'], ['bible', 'Bible'], ['documents', 'Documents']] as const;
type Row = TimelineEvent | HistoryItem;
const isBible = (e: Row): e is TimelineEvent => 'v' in e;

function PassageLink({ reference }: { reference: string }) {
  const passage = parseRef(reference);
  if (!passage) return null;
  const range = passage.end > passage.start && vChapter(passage.start) === vChapter(passage.end);
  return <Link className="tl-ref" state={{ lookup: true }} to={readerPath(passage.start) +
    (range ? `${vVerse(passage.start) === 1 ? '/1' : ''}?end=${vVerse(passage.end)}` : '')}>{reference}</Link>;
}
function Source({ href, children }: { href: string; children: string }) {
  return <a className="history-source" target="_blank" rel="noreferrer" href={href}>{children} <ExternalLink size={13} aria-hidden /></a>;
}

function EraChart({ rows }: { rows: Row[] }) {
  const small = useMedia('(max-width: 640px)');
  const tracks = [
    { label: 'Bible', color: 'var(--accent)', test: isBible },
    { label: 'World', color: 'var(--ok)', test: (e: Row) => !isBible(e) && !e.topic },
    { label: 'Records', color: 'var(--warn)', test: (e: Row) => !isBible(e) && e.topic },
  ];
  return <>{(small ? [0, 7] : [0]).map(first => <div key={first} className="era-chart" role="group" aria-label="Jump to an era by its Bible, world and document entries">
    <span className="era-key">{tracks.map(t => <span key={t.label} style={{ color: t.color }}>{t.label}</span>)}</span>
    {eras.slice(first, first + (small ? 7 : eras.length)).map(([start, label], offset) => {
      const i = first + offset;
      const slice = rows.filter(e => e.year >= start && e.year < (eras[i + 1]?.[0] ?? Infinity));
      return <button key={start} title={label} disabled={!slice.length}
        onClick={() => {
          const el = document.getElementById(`era-${start}`);
          el?.scrollIntoView({ block: 'start' }); el?.focus({ preventScroll: true });
        }}>
        <strong className="sr-only">{label}. </strong>
        {tracks.map(t => {
          const count = slice.filter(t.test).length;
          return <span key={t.label} style={{ background: count ? t.color : undefined }}>
            <b className="sr-only">{t.label} </b>{count || <b className="sr-only">0</b>}
          </span>;
        })}
      </button>;
    })}
    <div className="era-scale"><span>{first ? '6 BC' : '4004 BC'}</span>{!small && <span>1st century</span>}<span>{small && !first ? '7 BC' : 'Today'}</span></div>
  </div>)}</>;
}

function Lifetimes() {
  return <details className="history-details">
    <summary>Who lived at the same time? · Adam to Noah</summary>
    <p className="small">Years elapsed from Adam, using the ages in Genesis 5. Enoch’s bar ends when he was taken. The vertical line marks the Flood in Noah’s six hundredth year. <PassageLink reference="Genesis 7:6" /></p>
    {patriarchs.map(p => <div key={p.name} className="life-row">
      <strong>{p.name}</strong>
      <span className="life-axis" aria-hidden><i style={{ marginLeft: `${p.start / 20.06}%`, width: `${p.years / 20.06}%` }} /></span>
      <span>{p.start}–{p.start + p.years}</span>
      <PassageLink reference={p.ref} />
    </div>)}
    <p className="small">Follow the family line from Shem to Abram in <PassageLink reference="Genesis 11:10-26" />, then from Abraham through David to Jesus in <PassageLink reference="Matthew 1:1-17" />. Read the line back to Adam in <PassageLink reference="Luke 3:23-38" />.</p>
  </details>;
}

function Comparisons() {
  return <details className="history-details">
    <summary>Compare the evidence · Isaiah, Jesus and Islam</summary>
    <h3>Was Isaiah 53 written after Jesus?</h3>
    <p>The <Source href={isaiah}>Great Isaiah Scroll</Source> predates Jesus and includes <PassageLink reference="Isaiah 53:4-6" />. Compare the Christian reading in <PassageLink reference="Acts 8:32-35" />. The manuscript establishes that the passage existed earlier. Identifying the servant is a question about the meaning of the passage.</p>
    <h3>What do the sources say about the crucifixion?</h3>
    <p><PassageLink reference="John 19:16-18" /> reports a crucifixion. <Source href={tacitus}>Tacitus</Source>, a Roman historian writing later, also reports an execution under Pilate. This evidence weighs against the common reading of <Source href={quran}>Qur’an 4:157</Source> that Jesus was never crucified. The Birmingham leaves contain other chapters. They cannot be used as a physical copy of that verse.</p>
    <h3>Did the account appear only after Islam?</h3>
    <p>The fourth-century <Source href={sinai}>Codex Sinaiticus</Source> already contains <PassageLink reference="1 Corinthians 15:3-4" />. This establishes that Christians recorded this teaching centuries earlier. The age of a manuscript cannot by itself establish a miracle, rule out every textual change or decide the truth of an entire faith.</p>
  </details>;
}

export function TimelinePage() {
  const { timeline, failed } = useTimeline();
  const { bible } = useBible();
  const [params, setParams] = useSearchParams();
  const view = views.find(([key]) => key === params.get('view'))?.[0] ?? 'all';
  const docs = view === 'documents';
  const title = docs ? 'Documents timeline' : 'Bible timeline';
  useTitle(title);
  const focus = Number(params.get('v')) || 0;
  const q = params.get('q') ?? '';
  const topic = params.get('topic') ?? '';
  const method = params.get('date') ?? '';
  const reverse = params.get('order') === 'newest';
  const today = new Date();
  const year = today.getFullYear();
  const todayLabel = today.toLocaleDateString(undefined, { dateStyle: 'long' });

  function filter(key: string, value: string) {
    const next = new URLSearchParams(window.location.search);
    next.delete('v');
    if (value) next.set(key, value); else next.delete(key);
    setParams(next, { replace: true });
  }
  const all: Row[] = [...(docs ? [] : timeline?.events ?? []), ...(view === 'bible' ? [] : documents), ...(view === 'all' ? historyEvents : [])];
  const rows = all.filter(e => {
    if (docs && !isBible(e) && ((topic && topic !== e.topic) || (method && method !== e.method))) return false;
    return [e.title, e.ref, isBible(e) ? `${fmtYear(e.year)} ${ageOf(e.am).name} AM ${e.am}` :
      [e.date, e.topic, e.source, e.detail].join(' ')].join(' ').toLowerCase().includes(q.trim().toLowerCase());
  }).sort((a,b) => (a.year - b.year) * (reverse ? -1 : 1));
  const sections = eras.map(([start, label], i) => ({ start, label,
    entries: rows.filter(e => e.year >= start && e.year < (eras[i + 1]?.[0] ?? Infinity)),
  })).filter(g => g.entries.length);
  if (reverse) sections.reverse();

  useEffect(() => {
    if (!focus || !timeline) return;
    const el = document.getElementById(`ev-${focus}`);
    el?.scrollIntoView({ block: 'center' });
    el?.focus({ preventScroll: true });
  }, [focus, timeline, bible]);

  const present = view === 'all' && !q && <div id="history-today" tabIndex={-1} className="today-line">
    <strong>Today · {todayLabel}</strong>
    <span> {year + 4003} calendar years from 4004 BC to AD {year} in Ussher’s framework, with no year zero.</span>
  </div>;
  return <div className="page wide timeline-page">
    <div className="history-intro">
      <div className="eyebrow">{docs ? 'Evidence and dates' : 'Creation to today'}</div>
      <h1>{title}</h1>
      <p className="small">{docs ? 'Explore early records, manuscripts and printed Bibles. A date on an object, the age of its material and the date of an event can all differ.' :
        'Read Scripture alongside world history and surviving documents. Bible dates follow Ussher’s traditional chronology. Other dates come from the sources linked below.'}</p>
      <nav aria-label="Timeline views">{views.map(([key, label]) =>
        <Link key={key} aria-current={view === key ? 'page' : undefined} to={key === 'all' ? '/timeline' : `/timeline?view=${key}`}>{label}</Link>)}</nav>
    </div>
    {view === 'all' && timeline && !q && <>
      <EraChart rows={all} />
      <p className="tiny quiet">Each column is an era. Select a column to see its entries across the three tracks.</p>
    </>}
    {!docs && <Lifetimes />}
    {docs && <Comparisons />}
    <details className="history-details">
      <summary>How to read these dates</summary>
      {!docs && <p><Source href={annals}>Ussher’s Annals of the World</Source> assigns year headings to Scripture. AM means Anno Mundi, his count from Creation. Each Bible entry links to the KJV. A chapter match in the Annals checks the attribution, not the historical certainty of the year. Historians debate the exact year of the crucifixion, including <Source href={crucifixion}>AD 30 and AD 33</Source>.</p>}
      <p><strong>Dated record</strong> means a date written in a document or by its copyist. <strong>Printed date</strong> identifies an edition. Calendar conversions can still be approximate.</p>
      <p><strong>Estimated</strong> marks a scholarly judgment based on context, handwriting or other evidence. <strong>Radiocarbon</strong> dates a material with a probability range. A modern discovery date appears separately in All history.</p>
      <p>Selected milestones are in chronological order. Spacing reflects the number of entries, not the duration of each era. Overlapping date ranges have no certain order.</p>
    </details>
    <div className="history-tools">
      <input className="input" type="search" aria-label="Find an event, reference or document" placeholder="Search names, places or dates" value={q} onChange={e => filter('q', e.target.value)} />
      <select className="select" aria-label="Jump to era" value="" onChange={e => {
        const el = document.getElementById(e.target.value);
        el?.scrollIntoView({ block: 'start' }); el?.focus({ preventScroll: true });
      }}>
        <option value="">Jump to era</option>
        {sections.map(g => <option key={g.start} value={`era-${g.start}`}>{g.label}</option>)}
        {present && <option value="history-today">Today</option>}
      </select>
      <button className="btn small" onClick={() => filter('order', reverse ? '' : 'newest')}>{reverse ? 'Newest first ↓' : 'Oldest first ↑'}</button>
      {docs && <>
        <select className="select" aria-label="Document subject" value={topic} onChange={e => filter('topic', e.target.value)}>
          <option value="">All subjects</option>{[...new Set(documents.map(d => d.topic))].map(t => <option key={t}>{t}</option>)}
        </select>
        <select className="select" aria-label="Dating method" value={method} onChange={e => filter('date', e.target.value)}>
          <option value="">All dates</option>{[...new Set(documents.map(d => d.method))].map(t => <option key={t}>{t}</option>)}
        </select>
      </>}
    </div>
    <div className="row between wrap">
      <span className="small quiet" role="status">{rows.length} {docs ? 'documents and collections' : 'entries'}</span>
      {(q || topic || method) && <button className="btn small ghost" onClick={() => setParams({ view }, { replace: true })}>Clear filters</button>}
    </div>
    {!docs && failed && !timeline && <p className="quiet">Connect once to load the Bible dates for offline reading.</p>}
    {!docs && !timeline && !failed && <Lines n={4} />}
    {!rows.length && (docs || timeline) && <p>No matches. Try a shorter name or clear the filters.</p>}
    {reverse && present}
    {sections.map(g => <section key={g.start} className="tl-age" aria-labelledby={`era-${g.start}`}>
      <h2 id={`era-${g.start}`} tabIndex={-1}>{g.label}</h2>
      <ol className="tl-list">{g.entries.map(e => {
        const scripture = isBible(e);
        const record = !scripture && !!e.topic;
        const lane = scripture ? 'bible' : record ? 'document' : 'world';
        const Icon = scripture ? BookOpen : record ? ScrollText : Globe2;
        return <li key={scripture ? e.v : e.title} id={scripture ? `ev-${e.v}` : undefined}
          tabIndex={-1} className={`tl-event lane-${lane}${scripture && focus === e.v ? ' on' : ''}`}>
          <div className="tl-when">
            <strong>{scripture ? fmtYear(e.year) : e.date}</strong>
            <span className="tiny quiet">{scripture ? `Ussher · AM ${e.am}` : e.method}</span>
          </div>
          <div className="tl-what">
            <span className="lane-label"><Icon size={14} aria-hidden />{scripture ? `Bible · ${ageOf(e.am).name}` : record ? `Document · ${e.topic}` : 'World history'}</span>
            <h3>{e.title}</h3>
            {e.ref && <PassageLink reference={e.ref} />}
            {scripture ? bible && <p className="tl-text">{verseTextOf(bible, e.v)}</p> :
              <><p className="small">{e.detail}</p><Source href={e.href}>{e.source}</Source></>}
          </div>
        </li>;
      })}</ol>
    </section>)}
    {!reverse && present}
    <button className="btn small mt" onClick={() => { window.scrollTo(0, 0); document.querySelector<HTMLElement>('.history-intro a[aria-current]')?.focus({ preventScroll: true }); }}>Back to timeline controls ↑</button>
  </div>;
}
