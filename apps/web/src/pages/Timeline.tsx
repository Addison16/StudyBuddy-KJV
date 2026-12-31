import { lazy, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { Link, useSearchParams } from 'react-router';
import { BookOpen, BookMarked, Cross, Sunrise, Languages, ChevronLeft, ChevronRight, Globe2, ScrollText } from 'lucide-react';
import { ageOf, fmtYear, type TimelineEvent } from '@sb/shared';
import { Lines, useTitle } from '../components/ui';
import { useTimeline } from '../lib/timeline';
import { useBible, verseTextOf } from '../lib/library';
import { annals, crucifixion, documents, historyEvents } from '../lib/history';
import { bySa, collection, extended, kingdoms, theo, type RecordItem } from '../atlas/chronology';
import { AnswerLink, ChartLink, PassageLink, Source } from '../atlas/Links';
import EraGuide from '../atlas/EraGuide';
import { useListReturn } from '../lib/listReturn';
import { usePrefs } from '../lib/prefs';
import { matchesRecord, shelves } from '../lib/witnesses';
import { Evidence, questions } from '../atlas/Evidence';
import Chart from '../atlas/Chart';
import Panorama from '../atlas/Panorama';
import '../styles/history.css';

const Adams = lazy(() => import('../atlas/AdamsView'));
const Family = lazy(() => import('../atlas/FamilyView'));
const Churches = lazy(() => import('../atlas/ChurchView'));
const Religions = lazy(() => import('../atlas/ReligionsView'));
const eras: [number, string][] = [
  [-4004, 'Creation and the early world'], [-2348, 'After the Flood'], [-1921, 'Patriarchs and Egypt'],
  [-1491, 'Exodus and the judges'], [-1095, 'Kings and kingdoms'], [-700, 'Exile and return'],
  [-400, 'Between the Testaments'], [-6, 'Jesus and the apostles'], [70, 'Early Christian witnesses'],
  [500, 'Manuscripts and empires'], [1000, 'The medieval world'], [1450, 'Printing and the Reformation'],
  [1700, 'New editions and discoveries'], [1900, 'The modern world'],
];
const views = [
  ['all', 'History', 'Bible timeline', 'Creation to today'],
  ['bible', 'Bible', 'Bible events', 'Read the passages'],
  ['family', 'Families', 'Bible families', 'Generation by generation'],
  ['church', 'Churches', 'Church history', 'From the apostles to today'],
  ['religions', 'Religions', 'World religions', 'History and KJV comparisons'],
  ['documents', 'Documents', 'Documents timeline', 'Manuscripts and discoveries'],
  ['adams', 'Adams', 'Adams’ chart', 'Universal history · 1881'],
] as const;
type Row = TimelineEvent | RecordItem | typeof extended[number];
const isBible = (e: Row): e is TimelineEvent => 'v' in e;
const catalog = [...documents, ...collection];
const subjects = [...new Set(catalog.map(d => d.topic))];
const methods = [...new Set(catalog.map(d => d.method))];
const pageSize = 30;
const shelfIcons = { scrolls: ScrollText, received: Languages, jesus: Cross, risen: Sunrise, english: BookMarked };
const choices = shelves.map(s => ({ ...s, count: documents.filter(d => d.shelves?.includes(s.id)).length,
  study: questions.findIndex(q => 'shelf' in q && q.shelf === s.id) }));

function AboutDates({ docs }: { docs: boolean }) {
  return <details className="history-details">
    <summary>How to read these dates</summary>
    {!docs && <p><Source href={annals}>Ussher’s Annals of the World</Source> gives traditional dates. AM means Anno Mundi, his count from Creation. The build checks the chapter under his heading. Historians debate many dates, including <Source href={crucifixion}>AD 30 and AD 33 for the crucifixion</Source>. Compare another chronology under Bible.</p>}
    <p><strong>Dated record</strong> means a recorded date on a work, or on the manuscript to which a leaf belongs. <strong>Printed date</strong> identifies an edition. Calendar conversions can be approximate.</p>
    <p><strong>Estimated</strong> reflects handwriting, archaeology or a catalog attribution. <strong>Radiocarbon</strong> dates a material within a probability range. A copy, its contents and its discovery may all have different dates.</p>
    {docs && <p><strong>Composition</strong> dates the writing of a text. <strong>Surviving copy</strong> dates a particular manuscript. Biblical books use the cited scholar’s range, which other scholars may dispute. <strong>Conflicting dates</strong> flags incompatible catalog dates or calendar conversions.</p>}
    <p>Overlapping ranges have no certain order. The chart uses representative years and approximate political periods. Museum records retain the catalog’s date labels. BCE corresponds to BC and CE to AD.</p>
    {docs && <p>Each catalog entry links to its source. Some are pieces of a larger manuscript. Many everyday records give historical context without mentioning any person in Scripture. See <Source href="https://www.metmuseum.org/hubs/open-access">The Met Open Access</Source>.</p>}
  </details>;
}

export default function TimelinePage() {
  const [params] = useSearchParams();
  // All the views share /timeline. Give each its own scroll restoration, while
  // keeping focus and scroll in place during searches, filtering and paging.
  const section = ['view', 'line', 'person', 'series'].map(k => params.get(k));
  return <TimelineView key={JSON.stringify([...section, params.has('case')])} />;
}

function TimelineView() {
  useLayoutEffect(() => { window.scrollTo(0, 0); }, []);
  const [params, setParams] = useSearchParams();
  const [view,, title, eyebrow] = views.find(([key]) => key === params.get('view')) ?? views[0];
  const docs = view === 'documents';
  const family = view === 'family';
  const more = view === 'bible' && params.get('series') === 'extended';
  const compare = docs && params.has('case');
  const { timeline, failed } = useTimeline();
  const { bible } = useBible();
  const { design, artwork } = usePrefs();
  const remember = useListReturn();
  useTitle(title);
  const focus = Number(params.get('v')) || 0;
  const q = params.get('q') ?? '';
  const topic = params.get('topic') ?? '';
  const method = params.get('date') ?? '';
  const shelf = docs ? choices.find(c => c.id === params.get('shelf')) : undefined;
  const catalogOpen = docs && (params.has('catalog') || !!(topic || method || q));
  const reverse = params.get('order') === 'newest';
  const today = useMemo(() => new Date(), []);
  const resultHead = useRef<HTMLDivElement>(null);
  const paged = docs || more || view === 'all';
  const needsBible = !docs && !family && !more;
  const rows = useMemo(() => {
    if (view === 'church' || view === 'religions') return [];
    const all: Row[] = more ? [...extended] : docs ? [...(catalogOpen ? catalog : documents)]
      : [...(timeline?.events ?? []), ...(view === 'all' ? [...documents, ...historyEvents, ...kingdoms] : [])];
    const needle = q.toLowerCase().trim().replace(/['’]/g, '');
    return all.filter(e => {
      if ('method' in e && docs && ((topic && topic !== e.topic) || (method && method !== e.method))) return false;
      if ('method' in e && e.topic) {
        if (shelf && !e.shelves?.includes(shelf.id)) return false;
        return matchesRecord(e, q);
      }
      const context = 'method' in e ? [e.date, e.topic, e.source, e.detail, e.method].join(' ') :
        isBible(e) ? `${ageOf(e.am).name} AM ${e.am}` : '';
      return [e.title, e.ref, fmtYear(e.year), context].join(' ').toLowerCase().replace(/['’]/g, '').includes(needle);
    }).sort((a,b) => (a.year - b.year) * (reverse ? -1 : 1));
  }, [q, more, docs, view, catalogOpen, topic, method, reverse, timeline, shelf]);

  const pages = paged ? Math.max(1, Math.ceil(rows.length / pageSize)) : 1;
  // A link to one event opens the page that holds it.
  const focused = focus && !params.has('page') ? rows.findIndex(e => isBible(e) && e.v === focus) : -1;
  const page = Math.min(pages, Math.max(1, Math.floor(Number(params.get('page'))) || (focused < 0 ? 1 : Math.floor(focused / pageSize) + 1)));
  const shown = paged ? rows.slice((page - 1) * pageSize, page * pageSize) : rows;
  const sections = eras.map(([start, label], i) => {
    const inEra = (e: Row) => e.year >= start && e.year < (eras[i + 1]?.[0] ?? Infinity);
    return {start, label, index: rows.findIndex(inEra), entries: shown.filter(inEra)};
  }).filter(g => g.index !== -1);
  if (reverse) sections.reverse();

  function filter(key: string, value: string, anchor?: string) {
    const next = new URLSearchParams(window.location.search);
    next.delete('v');
    next.delete('page');
    if (docs && (key === 'q' || key === 'date' || key === 'topic')) next.set('catalog','1');
    if (value) next.set(key, value); else next.delete(key);
    setParams(next, { replace: true });
    if (anchor) requestAnimationFrame(() => {
      const el = document.getElementById(anchor) ?? resultHead.current;
      el?.scrollIntoView({ block: 'start' });
      el?.focus({ preventScroll: true });
    });
  }
  function jump(value: string) {
    if (!value) return;
    const section = sections.find(g => `era-${g.start}` === value);
    const targetPage = value === 'history-today' ? (reverse ? 1 : pages) : paged && section ? Math.floor(section.index / pageSize) + 1 : 1;
    filter('page', String(targetPage), value);
  }
  useEffect(() => {
    if (!focus || !timeline) return;
    const el = document.getElementById(`ev-${focus}`);
    el?.scrollIntoView({ block: 'center' });
    el?.focus({ preventScroll: true });
  }, [focus, timeline, bible]);

  const present = view === 'all' && !q && <div id="history-today" tabIndex={-1} className="today-line">
    <strong>Today · {today.toLocaleDateString(undefined, { dateStyle: 'long' })}</strong>
    <span> {today.getFullYear() + 4003} calendar years since 4004 BC in Ussher’s framework, with no year zero.</span>
  </div>;
  const pager = pages > 1 && <div className="atlas-pager">
    <button className="btn" aria-label="Previous page" disabled={page === 1} onClick={() => filter('page',String(page - 1),'results')}><ChevronLeft /></button>
    <span>Page {page} of {pages}</span>
    <button className="btn" aria-label="Next page" disabled={page === pages} onClick={() => filter('page',String(page + 1),'results')}><ChevronRight /></button>
  </div>;
  return <div className="page wide timeline-page" onClickCapture={remember}>
    <div className="history-intro design-banner">
      {design === 'classic' && artwork && <Panorama />}
      <div className="eyebrow">{eyebrow}</div>
      <h1>{title}</h1>
      <nav aria-label="Timeline views">{views.map(([key, label]) =>
        <Link key={key} aria-current={view === key ? 'page' : undefined} to={key === 'all' ? '/timeline' : `/timeline?view=${key}`}>{label}</Link>)}</nav>
    </div>
    <EraGuide />
    {view === 'adams' ? <Adams /> : family ? <Family /> : view === 'church' ? <Churches /> :
      view === 'religions' ? <Religions /> : <>
      {view === 'all' && timeline?.events.length && !q ? <>
        <p className="atlas-hint">Slide through history or choose a milestone. Tap a band to explore a life or kingdom. Bible dates follow Ussher.</p>
        <Chart events={timeline.events} today={today} focus={focus} />
        <Link className="history-family-link" to="/timeline?view=adams">Explore Adams’ complete 1881 chart <ChevronRight size={16} aria-hidden /></Link>
        <Link className="history-family-link" to="/timeline?view=church">How did the denominations develop? · Explore church history <ChevronRight size={16} aria-hidden /></Link>
        <Link className="history-family-link" to="/timeline?view=religions">Islam and other religions · History and KJV comparisons <ChevronRight size={16} aria-hidden /></Link>
        <Link className="history-family-link" to="/timeline?view=family&line=life">Who lived at the same time? · Adam to Joseph <ChevronRight size={16} aria-hidden /></Link>
        <Link className="history-family-link" to="/timeline?view=family&line=population">Three families after the Flood · Explore population growth <ChevronRight size={16} aria-hidden /></Link>
      </> : null}
      {view === 'bible' && <>
        <nav className="history-tabs" aria-label="Bible chronology">
          <Link to="/timeline?view=bible" aria-current={!more ? 'page' : undefined}>Ussher · {timeline?.events.length || 58}</Link>
          <Link to="/timeline?view=bible&series=extended" aria-current={more ? 'page' : undefined}>Extended · {extended.length}</Link>
        </nav>
        <p className="small quiet">{more ? <>Dates follow Floyd Nolen Jones and Todd Atwood for Acts, adapted from <Source href={theo + '/blob/master/docs/chronology-and-dates.md'}>Theographic</Source> · <Source href={bySa}>CC BY-SA 4.0</Source>. These estimates can differ from Ussher. The link opens the first passage for each event.</> :
          <>Traditional dates from Ussher’s Annals. Switch to Extended for more events in a separate chronology.</>}</p>
      </>}
      {docs && <nav className="history-tabs" aria-label="Document views">
        <Link to="/timeline?view=documents" aria-current={!compare && !catalogOpen && !shelf ? 'page' : undefined}>Highlights</Link>
        <Link to="/timeline?view=documents&catalog=1" aria-current={!compare && catalogOpen && !shelf ? 'page' : undefined}>All {catalog.length}</Link>
        <Link to="/timeline?view=documents&case=0" aria-current={compare ? 'page' : undefined}>Compare</Link>
      </nav>}
      {compare ? <Evidence /> : <>
        {docs && <>
          <div className="doc-shelves" role="group" aria-label="Featured document collections">
            {choices.map(c => {
              const Icon = shelfIcons[c.id];
              return <button key={c.id} type="button" aria-pressed={shelf === c}
                onClick={() => setParams({ view, ...(shelf === c ? {} : { shelf: c.id }), ...(reverse ? { order: 'newest' } : {}) }, { replace: true })}>
                <span><Icon size={21} aria-hidden /><small>{c.count}</small></span>
                <strong>{c.title}</strong><span>{c.hint}</span>
              </button>;
            })}
          </div>
          {shelf && <p className="small">{shelf.intro}</p>}
          {(shelf?.id === 'jesus' || shelf?.id === 'risen') && (
            <Link className="history-family-link" to="/studies/is-jesus-god">
              Study · How do we know Jesus is God? <ChevronRight size={16} aria-hidden />
            </Link>
          )}
          {(!catalogOpen || shelf) && <Link className="history-family-link" to={'/timeline?view=documents&case=' + (shelf && shelf.study >= 0 ? shelf.study : 0)}>
            {shelf && shelf.study >= 0 ? questions[shelf.study].question : 'Compare the evidence · Isaiah, Jesus and Islam'} <ChevronRight size={16} aria-hidden /></Link>}
        </>}
        {view === 'all' && <h2 className="mt">Explore the entries</h2>}
        <AboutDates docs={docs} />
        <div className="history-tools">
          <input className="input" type="search" aria-label="Find an event, reference or document" placeholder={shelf ? 'Search this collection' : docs ? 'Search all records, e.g. P46' : 'Search names, places or dates'} value={q} onChange={e => filter('q', e.target.value)} />
          <select className="select" aria-label="Jump to era" value="" onChange={e => jump(e.target.value)}>
            <option value="">Jump to era</option>
            {sections.map(g => <option key={g.start} value={`era-${g.start}`}>{g.label}</option>)}
            {present && <option value="history-today">Today</option>}
          </select>
          <button className="btn small" onClick={() => filter('order', reverse ? '' : 'newest')}>{reverse ? 'Newest first ↓' : 'Oldest first ↑'}</button>
          {docs && <>
            <select className="select" aria-label="Document subject" value={topic} onChange={e => filter('topic', e.target.value)}>
              <option value="">All subjects</option>{subjects.map(t => <option key={t}>{t}</option>)}
            </select>
            <select className="select" aria-label="Dating method" value={method} onChange={e => filter('date', e.target.value)}>
              <option value="">All dates</option>{methods.map(t => <option key={t}>{t}</option>)}
            </select>
          </>}
        </div>
        <div className="row between wrap" id="results" tabIndex={-1} ref={resultHead}>
          <span className="small quiet" role="status">{rows.length} {docs
            ? (rows.length === 1 ? 'record' : 'documents and collections')
            : (rows.length === 1 ? 'entry' : 'entries')}</span>
          {(q || topic || method || shelf) && <button className="btn small ghost" onClick={() => setParams({ view, ...(more ? {series:'extended'} : {}), ...(catalogOpen ? {catalog:'1'} : {}) }, { replace: true })}>Clear filters</button>}
          {pager}
        </div>
        {view === 'all' && q.trim() && <Link className="history-family-link" to={'/timeline?view=adams&q=' + encodeURIComponent(q.trim())}>
          Search Adams’ chart for “{q.trim()}” <ChevronRight size={16} aria-hidden />
        </Link>}
        {view === 'all' && q.trim() && <Link className="history-family-link" to={'/timeline?view=church&q=' + encodeURIComponent(q.trim())}>
          Search church history for “{q.trim()}” <ChevronRight size={16} aria-hidden />
        </Link>}
        {view === 'all' && q.trim() && <Link className="history-family-link" to={'/timeline?view=religions&mode=date&q=' + encodeURIComponent(q.trim())}>
          Search world religions for “{q.trim()}” <ChevronRight size={16} aria-hidden />
        </Link>}
        {needsBible && failed && !timeline && <p className="quiet">Connect once to load the Bible dates for offline reading.</p>}
        {needsBible && !timeline && !failed && <Lines n={4} />}
        {!rows.length && (!needsBible || timeline) && <p>No matches. Try a shorter name or clear the filters.</p>}
        {reverse && page === 1 && present}
        {sections.filter(g => g.entries.length).map(g => <section key={g.start} className="tl-age" aria-labelledby={`era-${g.start}`}>
          <h2 id={`era-${g.start}`} tabIndex={-1}>{g.label}</h2>
          <ol className="tl-list">{g.entries.map(e => {
            const item = 'method' in e ? e : null;
            const scripture = isBible(e);
            const record = !!item?.topic;
            const lane = !item ? 'bible' : record ? 'document' : 'world';
            const Icon = !item ? BookOpen : record ? ScrollText : Globe2;
            const verse = scripture ? e.v : 'start' in e ? e.start : 0;
            const method = item ? item.method : scripture ? `Ussher · AM ${e.am}` :
              ('approximate' in e && e.approximate ? 'Approximate placement' : 'Traditional estimate');
            return <li key={scripture ? e.v : 'id' in e ? 'extra' + e.id : item?.object ?? e.title} id={scripture ? `ev-${e.v}` : undefined}
              tabIndex={-1} className={`tl-event lane-${lane}${scripture && focus === e.v ? ' on' : ''}`}>
              <div className="tl-when">
                <strong>{item ? item.date : fmtYear(e.year)}</strong>
                <span className="date-tag" data-method={method}>{method}</span>
              </div>
              <div className="tl-what">
                <span className="lane-label"><Icon size={14} aria-hidden />{scripture ? `Bible · ${ageOf(e.am).name}` : record ? `${item?.kind ?? 'Document'} · ${item?.topic}` : item ? 'World history' : 'Bible · Theographic'}</span>
                <h3>{e.title}</h3>
                {e.ref && <PassageLink reference={e.ref} />}
                {item ? <>{item.detail && <p className="small">{item.detail}</p>}<div className="row wrap">
                    {item.adams && <ChartLink stop={item.adams} />}
                    {item.answerId && <AnswerLink id={item.answerId} />}
                    <Source href={item.href}>{item.source}</Source>
                    {item.alternate && <Source href={item.alternate.href}>{item.alternate.label}</Source>}</div></> :
                  bible && <p className="tl-text">{verseTextOf(bible, verse)}</p>}
              </div>
            </li>;
          })}</ol>
        </section>)}
        {!reverse && page === pages && present}
        {pager}
        <button className="btn small mt" onClick={() => {
          (document.querySelector<HTMLElement>('.history-tools input'))?.focus({ preventScroll: true });
          document.querySelector('.history-tools')?.scrollIntoView({block:'center'});
        }}>Back to timeline controls ↑</button>
        <button className="btn small ghost mt" onClick={() => { window.scrollTo(0, 0); document.querySelector<HTMLElement>('.history-intro a[aria-current]')?.focus({ preventScroll: true }); }}>Top ↑</button>
      </>}
    </>}
  </div>;
}
