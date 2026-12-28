import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { ArrowRight, BookOpen, ChevronLeft, ChevronRight, Copy, Library, MessageCircle, Search, Square, Users, Volume2 } from 'lucide-react';
import {
  firstWritingsVerse, parseRef, readerPath, vVerse, WRITINGS, WRITINGS_PACK, type StudyWriting, type WritingsPack,
} from '@sb/shared';
import { BackLink, Lines, toast, useTitle } from '../components/ui';
import { Bookplate } from '../components/WritingsLink';
import { downloadPack, loadPack, passageVerses, useBible } from '../lib/library';
import { useListReturn } from '../lib/listReturn';
import { usePrefs } from '../lib/prefs';
import { speak, stopSpeech } from '../lib/speech';
import { catholicBook, chapterLabel, findWritings, guides, labelFor, odebergNumbers, readingPath, room, sources, studyRows, writingChapter, writingReference } from '../lib/writings';
import '../styles/writings.css';

const groupRoom = room + '?view=group';
const guidePath = (b: StudyWriting, group: boolean) => `${room}/${b.slug}${group ? '?view=group' : ''}`;
const featured = ['TOB', '2MA', 'ENO', 'SIR', 'JSH', 'JUB'];
const external = { target: '_blank', rel: 'noreferrer' };
const editions: Record<string, [string, string]> = {
  ENO: ['R. H. Charles · 1917', sources.enoch],
  '2EN': ['The Book of the Secrets of Enoch · The Forgotten Books of Eden', sources.enoch2],
  '3EN': ['The Hebrew Book of Enoch · Hugo Odeberg, 1928', sources.enoch3],
  JUB: ['R. H. Charles · 1913', sources.jubilees],
  JSH: ['1840 translation · 1887 reprint', sources.jasher],
};

function Warning() {
  return (
    <aside className="wr-warning">
      <strong>Study only · Not Scripture</strong>
      <span>Some teachings conflict with the 66 books of the KJV. Use these writings for comparison only.</span>
    </aside>
  );
}

function Background() {
  return (
    <details className="wr-info">
      <summary>Why did the 1611 Bible print these books?</summary>
      <p>The original King James Bible printed the Apocrypha in its own section between the Testaments. The Church of England’s Article VI allowed these books to be read for instruction in conduct while reserving doctrine for Scripture. Study Buddy follows the 66-book KJV canon.</p>
      <h3>Which books do Catholics read?</h3>
      <p>The Roman Catholic Old Testament includes Tobit, Judith, Wisdom, Sirach, Baruch, 1 and 2 Maccabees, and longer forms of Esther and Daniel. Catholics call these deuterocanonical. They do not accept all 14 texts on this shelf. Names, chapter numbers and wording can differ by edition.</p>
      <p>Orthodox collections also vary. For example, Ethiopian Orthodox Christians include 1 Enoch and Jubilees. Neither appeared in the 1611 KJB.</p>
      <div className="wr-sources">
        <Link to="/answers/canon">How the canon was recognized</Link>
        <a href={sources.articles} {...external}>Article VI</a>
        <a href={sources.catholic} {...external}>Catholic canon, `120</a>
        <a href={sources.ethiopia} {...external}>Ethiopian tradition</a>
      </div>
    </details>
  );
}

function BookEntry({ book, group }: { book: StudyWriting; group: boolean }) {
  const g = guides[book.id];
  return (
    <li className="wr-entry">
      <Link className="wr-main-link" to={guidePath(book, group)}>
        <span className="wr-metadata">{group ? g.topic : book.source === 'other' ? 'Other writings' : '1611 KJB'}
          <span> · {book.sections ? `${book.chapters} sections` : book.chapters === 1 ? '1 chapter' : `${book.chapters} chapters`}</span>
        </span>
        <strong>{book.name}{book.id === 'SIR' && ' (Sirach)'}</strong>
        <span>{g.question}</span>
        <ChevronRight size={17} aria-hidden />
      </Link>
      <div className="wr-actions">
        <Link to={guidePath(book, group)}><MessageCircle aria-hidden />{group ? 'Discuss' : 'KJV comparison'}</Link>
        <Link to={readingPath(book, book.first, undefined, undefined, group)} aria-label={`Read ${book.name} from the beginning`}><BookOpen aria-hidden />Read</Link>
      </div>
    </li>
  );
}

function Collection() {
  const [params, setParams] = useSearchParams();
  const remember = useListReturn();
  const view = params.get('view');
  const group = view === 'group';
  const other = view === 'other';
  const query = params.get('q') ?? '';
  const filtering = !!query.trim();
  const reference = writingReference(query);
  const results = findWritings(query).filter(b => filtering || group || b.source === (other ? 'other' : '1611'));
  if (group) {
    const order = (b: StudyWriting) => (featured.indexOf(b.id) + 1 || 99);
    results.sort((a, b) => order(a) - order(b));
  }
  function filter(q: string) {
    const next = new URLSearchParams(params);
    if (q) next.set('q', q); else next.delete('q');
    setParams(next, { replace: true });
  }
  return (
    <div className="page wr" onClickCapture={remember}>
      <BackLink to={group ? '/group' : '/studies'}>{group ? 'Group' : 'Studies'}</BackLink>
      <header className="wr-hero">
        <div>
          <span className="wr-label">Study only · Not Scripture</span>
          <h1>Apocrypha &amp; other writings</h1>
          <p>We follow the 66 books of the KJV. Some teachings here conflict with Scripture. Read for comparison, never to establish doctrine.</p>
        </div>
        <Bookplate />
      </header>
      <Background />
      <nav className="wr-tabs" aria-label="Study collections">
        <Link to={room} aria-current={!other && !group ? 'page' : undefined}><Library />1611 KJB</Link>
        <Link to={room + '?view=other'} aria-current={other ? 'page' : undefined}><BookOpen />Other books</Link>
        <Link to={groupRoom} aria-current={group ? 'page' : undefined}><Users />Group study</Link>
      </nav>
      <div className="wr-search">
        <Search size={18} aria-hidden />
        <input type="search" className="input" placeholder={`Search all ${WRITINGS.length} books or topics`} aria-label={`Search all ${WRITINGS.length} books or topics`}
          value={query} onChange={e => filter(e.target.value)} />
      </div>
      {group ? (
        <section className="wr-intro">
          <h2>Practice a gracious answer</h2>
          <p>Choose a question together. Read the source, explain the other view fairly, then try a KJV answer before revealing the example. Keep <Link to="/read/1-peter/3/15" state={{ lookup: true }}>1 Peter 3:15</Link> in mind.</p>
        </section>
      ) : !filtering && (other ? (
        <section className="wr-intro">
          <h2>Other writings</h2>
          <p>These works are outside the 1611 KJB Apocrypha. Each has its own historical English translation.</p>
          <p>The three books of Enoch tell different stories. <Link to={room + '/1-enoch'}>1 Enoch</Link> (Ethiopic) describes the Watchers. <Link to={room + '/2-enoch'}>2 Enoch</Link> (Slavonic) tells of Enoch’s journey through the heavens. In <Link to={room + '/3-enoch'}>3 Enoch</Link> (Hebrew), Rabbi Ishmael meets Metatron.</p>
        </section>
      ) : (
        <section className="wr-intro">
          <h2>1611 Apocrypha <span>14 texts</span></h2>
          <p>Original spelling, printed between the Testaments. <Link to={room + '?view=other'}>Looking for Enoch, Jubilees or Jasher?</Link></p>
          <div className="wr-start">
            <span>Start with</span>
            <Link to={room + '/tobit'}>Almsgiving</Link>
            <Link to={room + '/2-maccabees'}>Prayer for the dead</Link>
            <Link to={room + '/1-enoch'}>Jude &amp; Enoch</Link>
          </div>
        </section>
      ))}
      {filtering && (
        <div className="row between mb">
          <span className="small" role="status">{results.length} {results.length === 1 ? 'result' : 'results'} across both collections</span>
          <button className="btn small" onClick={() => filter('')}>Clear</button>
        </div>
      )}
      {reference && <Link className="btn primary mb" to={readingPath(reference.book, reference.ch, reference.verse, reference.end, group)}>
        <BookOpen /> Open {reference.book.name} {chapterLabel(reference.book, reference.ch)}{reference.verse && `:${reference.verse}`}{reference.end && `–${reference.end}`}
      </Link>}
      {results.length === 0 && <p>Try a title like “Sirach” or a topic like “purgatory”.</p>}
      <ul className="wr-grid">{results.map(book => <BookEntry key={book.id} book={book} group={group} />)}</ul>
      <p className="quiet small mt">Reading a chapter or opening a comparison saves the study texts on this device. Manage them under <Link to="/settings?tab=offline">Settings → Offline</Link>. Study readings do not count toward Bible goals.</p>
    </div>
  );
}

function SourceNote({ book }: { book: StudyWriting }) {
  const [name, url] = editions[book.id] ?? ['1611 King James Bible · original spelling', book.id === 'ESG' ? sources.esther : sources.av];
  const addition = ['ESG', 'SUS', 'S3Y', 'BEL'].includes(book.id);
  return (
    <div className="wr-source">
      <a href={url} {...external}>{name}</a>
      <span>{book.source === 'other' ? 'Outside the 1611 Apocrypha' : '1611 Apocrypha'} · {catholicBook(book) ? (addition ? 'Catholic OT addition' : 'In the Catholic OT') : 'Outside the Catholic canon'}</span>
      {book.id === 'ESG' && <span>The Rest of Esther begins at 10:4 and ends at 16:24.</span>}
      {book.id === 'ENO' && <span>Charles’s brackets and numbering are retained. In chapters 22, 27 and 32, E and Gg mark parallel Ethiopic and Greek readings.</span>}
      {book.id === '2EN' && <span>Slavonic Enoch. This English edition has 68 chapters. Other versions can differ in length and numbering.</span>}
      {book.id === '3EN' && <span>Hebrew Enoch. The 48 chapters include lettered sections. Letters such as A and B in the text identify manuscript readings. Section 22B gives two readings of verses 1–4.</span>}
      {book.id === 'JSH' && <span>This is the later Sefer haYashar. Its title does not establish a link to the lost source in Joshua 10:13.</span>}
    </div>
  );
}

function Scripture({ refs }: { refs: string[] }) {
  const { bible, error } = useBible();
  return (
    <section className="wr-kjv">
      <h2>Compare with the KJV</h2>
      {error && <p role="alert">{error}</p>}
      {refs.map(ref => {
        const p = parseRef(ref)!;
        const path = readerPath(p.start) + (p.end === p.start ? '' : `?end=${vVerse(p.end)}`);
        return (
          <details key={ref}>
            <summary>{ref}</summary>
            {bible ? <p>{passageVerses(bible, p).map(v => <span key={v.id}><sup>{vVerse(v.id)}</sup> {v.text} </span>)}</p> : !error && <Lines />}
            <Link className="small" to={path} state={{ lookup: true }}>Open in Bible reader <ArrowRight size={14} aria-hidden /></Link>
          </details>
        );
      })}
    </section>
  );
}

function GroupLink() {
  const [fallback, setFallback] = useState('');
  async function copy() {
    try {
      await navigator.clipboard.writeText(location.href);
      toast('Discussion link copied');
    } catch {
      setFallback(location.href);
    }
  }
  return (
    <div className="wr-share">
      <button className="btn small" onClick={copy}><Copy />Copy discussion link</button>
      <span>For others with a login on this server</span>
      {fallback && <input className="input" value={fallback} readOnly onFocus={e => e.target.select()} aria-label="Discussion link" />}
    </div>
  );
}

interface ReadingProps { book: StudyWriting; text?: string[][]; group: boolean }

function Comparison({ book, text, group }: ReadingProps) {
  const g = guides[book.id];
  const [chapter, start, end] = g.passage;
  const [revealed, setRevealed] = useState(!group);
  return (
    <>
      <div className="wr-heading">
        <span className="eyebrow">{book.name} · {g.topic}</span>
        <h1>{g.question}</h1>
      </div>
      {group && <GroupLink />}
      <section className="wr-primary">
        <h2>{labelFor(book)}</h2>
        <SourceNote book={book} />
        {text && <div className="wr-excerpt">
          {studyRows(book, text).map((line, i) => <p key={i}>{start && !['ENO', '3EN'].includes(book.id) && <sup>{start + i} </sup>}{line}</p>)}
        </div>}
        <div className="row wrap">
          <Link className="btn small" to={readingPath(book, chapter, start, end, group)}><BookOpen />Read in context</Link>
          {chapter !== book.first && <Link className="btn small ghost" to={readingPath(book, book.first, undefined, undefined, group)}>Start at chapter {book.first}</Link>}
        </div>
      </section>
      <section className="wr-outline">
        <h2>What it says</h2>
        <p>{g.observation}</p>
        <h2>How someone else may read it</h2>
        <p>{g.reading}</p>
        {g.further && <a className="small" href={g.further[1]} {...external}>{g.further[0]} ↗</a>}
      </section>
      <Scripture refs={g.refs} />
      <section className="wr-response">
        <h2>{group ? 'Discuss before answering' : 'Consider the question'}</h2>
        <p>{g.discuss}</p>
        {revealed ? (
          <div>
            <h2>A KJV response</h2>
            <p>{g.answer}</p>
          </div>
        ) : <button type="button" className="btn primary" onClick={() => setRevealed(true)}>Reveal a KJV response</button>}
      </section>
      <div className="row between wrap mt">
        <Link className="btn" to={group ? groupRoom : guidePath(book, true)}><Users />{group ? 'Another question' : 'Practice with a group'}</Link>
        <Link to={room}>All writings</Link>
      </div>
    </>
  );
}

function Chapter({ book, text, group, chapter }: ReadingProps & { chapter: number }) {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { speechRate } = usePrefs();
  const [playing, setPlaying] = useState(false);
  const focus = useRef<HTMLParagraphElement>(null);
  const rows = text?.[chapter - book.first];
  const first = firstWritingsVerse(book, chapter);
  const requested = Number(params.get('v'));
  const end = Number(params.get('end')) || requested;
  // Charles prints some of Enoch in unnumbered paragraphs with inline reference numbers.
  // Match the printed marker, never a paragraph index masquerading as a verse.
  const inline = book.id === 'ENO' && chapter !== 1;
  const marker = new RegExp(`(?:^|\\s)${requested}[a-z]?(?:\\.|\\s)`);
  const printed = book.id === '3EN' && rows ? odebergNumbers(rows, chapter) : undefined;
  const start = requested && printed ? printed.indexOf(requested) + 1
    : inline && requested && rows ? rows.findIndex(row => marker.test(row)) + 1 : requested;
  const label = chapterLabel(book, chapter);
  const found = !!rows && Number.isInteger(start) && start >= first && start < first + rows.length;
  const last = book.first + book.chapters - 1;
  const path = (n: number) => readingPath(book, n, undefined, undefined, group);
  const numbered = !['ENO', '3EN', 'MAN'].includes(book.id);
  useEffect(() => {
    if (!rows || !start || !focus.current) return;
    const frame = requestAnimationFrame(() => focus.current?.scrollIntoView({ block: 'center' }));
    return () => cancelAnimationFrame(frame);
  }, [rows, start]);
  const ownSpeech = useRef(false);
  useEffect(() => () => { if (ownSpeech.current) stopSpeech(); }, []);
  function play() {
    if (!rows) return;
    if (playing) {
      stopSpeech();
      ownSpeech.current = false;
      setPlaying(false);
      return;
    }
    const started = speak([{ n: 0, text: `Study only. ${book.name}, chapter ${label}.` },
      ...rows.map((text, i) => ({ n: first + i, text }))], { rate: speechRate, onDone: () => { ownSpeech.current = false; setPlaying(false); } });
    ownSpeech.current = started;
    setPlaying(started);
    if (!started) toast('Read aloud is unavailable on this device');
  }
  const nav = (
    <nav className="wr-nav" aria-label="Chapter navigation">
      <button className="btn" disabled={chapter === book.first} aria-label="Previous chapter" onClick={() => navigate(path(chapter - 1))}><ChevronLeft /></button>
      <select aria-label="Chapter" value={chapter} onChange={e => navigate(path(Number(e.target.value)))}>
        {Array.from({ length: book.chapters }, (_, i) => <option key={i} value={i + book.first}>Chapter {chapterLabel(book, i + book.first)}</option>)}
      </select>
      <button className="btn" disabled={chapter === last} aria-label="Next chapter" onClick={() => navigate(path(chapter + 1))}><ChevronRight /></button>
    </nav>
  );
  return (
    <>
      <div className="wr-heading">
        <h1>{book.name} {label}</h1>
        <SourceNote book={book} />
      </div>
      <div className="wr-controls">
        {book.chapters > 1 && nav}
        {rows && <button className="btn" onClick={play}>{playing ? <Square /> : <Volume2 />}{playing ? 'Stop' : 'Listen'}</button>}
      </div>
      <Link className="wr-prompt" to={guidePath(book, group)}><MessageCircle aria-hidden /><span>{guides[book.id].question}<b>Compare with the KJV</b></span><ChevronRight aria-hidden /></Link>
      {rows && (
        <article className="wr-reading" lang={book.source === '1611' ? 'en-GB' : 'en'}>
          <div className="wr-running">
            <span>Study only · {book.name} {label}</span>
            <Link to={guidePath(book, group)}>Compare</Link>
          </div>
          {!!requested && !found && <p role="status" className="small quiet">This chapter has no matching verse number. Showing the full text.</p>}
          {rows.map((line, i) => {
            const n = first + i;
            const match = printed ? printed[i] >= requested && printed[i] <= end : n >= start && n <= (inline ? start : end);
            return (
              <p key={n} ref={start === n ? focus : undefined} className={found && match ? 'wr-highlight' : undefined}>
                {numbered && <sup>{n} </sup>}{line}
              </p>
            );
          })}
        </article>
      )}
      <div className="row between wrap mt">
        <Link className="btn" to={guidePath(book, group)}>KJV comparison</Link>
        {chapter < last && <Link className="btn primary" to={path(chapter + 1)}>Chapter {chapterLabel(book, chapter + 1)} <ChevronRight /></Link>}
      </div>
    </>
  );
}

function Writing({ book, chapter, group }: { book: StudyWriting; chapter?: number; group: boolean }) {
  const [pack, setPack] = useState<WritingsPack>();
  const [error, setError] = useState(false);
  const [attempt, retry] = useState(0);
  useEffect(() => {
    let live = true;
    setError(false);
    loadPack<WritingsPack>(WRITINGS_PACK).then(p => { if (live) setPack(p); }, () => { if (live) setError(true); });
    return () => { live = false; };
  }, [attempt]);
  const back = group ? groupRoom : room + (book.source === 'other' ? '?view=other' : '');
  const props = { book, group, text: pack?.[book.id] };
  return (
    <div className="page wr">
      <BackLink to={back}>{group ? 'Group study' : 'Apocrypha & other writings'}</BackLink>
      <Warning />
      {error || (pack && !pack[book.id]) ? (
        <div className="card" role="alert">
          <p>The study text could not be loaded. Connect to your server to save these readings for offline use.</p>
          <button className="btn" onClick={async () => {
            if (pack) await downloadPack(WRITINGS_PACK);
            retry(a => a + 1);
          }}>Try again</button>
        </div>
      ) : !pack && <div role="status">Loading study texts…<Lines n={2} /></div>}
      {chapter === undefined ? <Comparison key={book.id + group} {...props} /> :
        <Chapter key={book.id + chapter} {...props} chapter={chapter} />}
    </div>
  );
}

export default function Apocrypha() {
  const { book: slug, chapter } = useParams();
  const [params] = useSearchParams();
  const book = WRITINGS.find(b => b.slug === slug);
  const ch = book && chapter !== undefined ? writingChapter(book, chapter) : undefined;
  useTitle(book?.name ?? 'Apocrypha & other writings');
  if (!slug) return <Collection />;
  if (!book || (chapter !== undefined && ch === undefined)) {
    return <div className="page"><BackLink to={room}>All writings</BackLink><h1>Reading unavailable</h1>
      <p>That study reference is outside this collection.</p>
      {book && <Link className="btn" to={readingPath(book)}>Read {book.name} from chapter {book.first}</Link>}</div>;
  }
  return <Writing book={book} chapter={ch} group={params.get('view') === 'group'} />;
}
