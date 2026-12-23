import { useMemo } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { BOOKS, noteReference, noteOverlaps, suggestRefs, suggestWords, topicFor, formatPassage, formatVerse, parseRef, readerPath, vVerse, vBook, vChapter, verseCount, type Passage } from '@sb/shared';
import { BookOpen, ArrowRight, History } from 'lucide-react';
import { useListReturn } from '../lib/listReturn';
import { useMe } from '../lib/session';
import { kjvWords, passageVerses, searchBible, useBible, useContent } from '../lib/library';
import { findContent } from '../lib/findContent';
import { useCollection } from '../lib/sync';
import { Lines, Tabs, useDebounced, useTitle } from '../components/ui';
import type { Note } from './ReaderTools';

function passageLink(p: Passage) {
  if (p.end <= p.start || vBook(p.start) !== vBook(p.end) || vChapter(p.start) !== vChapter(p.end) ||
    (vVerse(p.start) === 1 && vVerse(p.end) === verseCount(vBook(p.start), vChapter(p.start)))) return readerPath(p.start);
  return `${readerPath(p.start)}${vVerse(p.start) === 1 ? '/1' : ''}?end=${vVerse(p.end)}`;
}

function Mark({ text, q }: { text: string; q: string }) {
  const words = q.toLowerCase().replace(/"/g, ' ').split(/\s+/).filter((w) => w.length > 1);
  if (!words.length) return <>{text}</>;
  const re = new RegExp(`(${words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`, 'gi');
  return <>{text.split(re).map((part, i) => (i % 2 ? <mark key={i} style={{ background: 'var(--hl-sun)', color: 'inherit', borderRadius: 3 }}>{part}</mark> : part))}</>;
}

export function Search() {
  useTitle('Search');
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const remember = useListReturn();
  const recentKey = `sb-recent-${useMe().user.id}`;
  const q = params.get('q') ?? '';
  const tab = (params.get('in') ?? 'bible') as 'bible' | 'studies' | 'notes';
  const testament = (params.get('testament') ?? '') as 'OT' | 'NT' | '';
  const book = Number(params.get('book')) || 0;
  const limit = Math.min(31102, Math.max(50, Number(params.get('limit')) || 50));
  function update(values: Record<string, string>) {
    // A keystroke can follow a tab click before React has committed that navigation.
    const next = new URLSearchParams(window.location.search);
    if (!('limit' in values)) next.delete('limit');
    for (const [key, value] of Object.entries(values)) value ? next.set(key, value) : next.delete(key);
    setParams(next, { replace: true });
  }
  const recent = useMemo<string[]>(() => {
    try { return JSON.parse(sessionStorage.getItem(recentKey) ?? '[]'); } catch { return []; }
  }, [recentKey]);
  function rememberRef(ref: string) {
    try { sessionStorage.setItem(recentKey, JSON.stringify([ref, ...recent.filter(x => x !== ref)].slice(0, 3))); } catch { /* optional history */ }
  }
  const dq = useDebounced(q, 200);
  const { bible } = useBible();
  const content = useContent();
  const notes = useCollection<Note>('notes');

  const asRef = parseRef(q);
  const textQuery = asRef ? '' : dq;
  const preview = bible && asRef ? passageVerses(bible, asRef, 4) : [];
  const bibleRes = useMemo(() => (bible && textQuery.trim().length > 1 ? searchBible(bible, textQuery, { testament: testament || undefined, book: book || undefined }, limit) : null), [bible, textQuery, testament, book, limit]);
  const noteRes = (notes ?? []).filter((n) => asRef ? noteOverlaps(n, asRef.start, asRef.end) : dq.trim().length > 1 && (n.text.toLowerCase().includes(dq.toLowerCase()) || n.tags?.some((t) => t.toLowerCase() === dq.toLowerCase())));
  const overlaps = (ref: string) => {
    const passage = parseRef(ref);
    return passage && asRef && passage.start <= asRef.end && passage.end >= asRef.start;
  };
  const studyRes = (content?.studies ?? []).filter((s) => asRef
    ? s.sessions.some(session => session.blocks.some(b => (b.type === 'read' || b.type === 'memorize') && overlaps(b.ref)))
    : false);
  const answerRes = (content?.answers ?? []).filter((a) => asRef
    ? a.bible.some(b => overlaps(b.ref))
    : false);
  const found = useMemo(() => (content && textQuery.trim().length > 1 ? findContent(content, textQuery) : []), [content, textQuery]);
  const related = asRef
    ? [...studyRes.map((s) => ({ id: s.id, to: `/studies/${s.id}`, title: s.title, line: s.promise })), ...answerRes.map((a) => ({ id: a.id, to: `/answers/${a.id}`, title: a.question, line: a.sentence }))]
    : found;
  const topic = topicFor(textQuery);
  // Only when the Bible has no match: the reference or the words that were probably meant.
  const meant = useMemo(() => {
    if (!bible || !bibleRes || bibleRes.total || topic) return [];
    const refs = suggestRefs(textQuery);
    if (refs.length) return refs;
    const vocabulary = kjvWords(bible);
    const words = textQuery.toLowerCase().match(/[a-z']+/g) ?? [];
    const known = (w: string) => vocabulary.has(w) || searchBible(bible, w, {}, 1).total > 0;
    const unknown = words.filter((w) => w.length > 3 && !known(w));
    if (!unknown.length) return [];
    const best = new Map(unknown.map((w) => [w, suggestWords(w, vocabulary)]));
    if ([...best.values()].some((x) => !x.length)) return [];
    const queries = unknown.length === 1
      ? best.get(unknown[0])!.map((r) => words.map((w) => (w === unknown[0] ? r : w)).join(' '))
      : [words.map((w) => best.get(w)?.[0] ?? w).join(' ')];
    return queries.filter((x) => topicFor(x) || searchBible(bible, x, {}, 1).total > 0);
  }, [bible, bibleRes, textQuery, topic]);

  return (
    <div className="page search-page" onClickCapture={remember}>
      <h1>Search</h1>
      <form
        className="mt"
        onSubmit={(e) => {
          e.preventDefault();
          const entered = parseRef(new FormData(e.currentTarget).get('q')?.toString() ?? '');
          if (entered) {
            rememberRef(formatPassage(entered));
            navigate(passageLink(entered), { state: { lookup: true } });
          }
        }}
      >
        <input className="input" style={{ fontSize: 18, minHeight: 52 }} type="search" name="q" autoFocus={!q} placeholder="Search the Bible, or type a reference like John 3:16" value={q} onChange={e => update({ q: e.target.value })} aria-label="Search" />
      </form>
      {asRef && (
        <section className="card mt passage-preview">
          <p className="eyebrow">KJV passage</p>
          <h2>{formatPassage(asRef)}</h2>
          <p className="passage">{preview.slice(0, 3).map(v => v.text).join(' ')}{preview.length > 3 ? ' …' : ''}</p>
          <Link className="btn primary" state={{ lookup: true }} onClick={() => rememberRef(formatPassage(asRef))} to={passageLink(asRef)}>
            <BookOpen /> Open in reader <ArrowRight />
          </Link>
        </section>
      )}
      {meant.length > 0 && <p className="did-you-mean" role="status">Did you mean{' '}
        {meant.map((m) => <button key={m} className="chip" onClick={() => update({ q: m })}>{m}</button>)}
      </p>}
      {topic && (
        <section className="card mt topic-card" aria-label={`KJV verses on ${topic.title}`}>
          <p className="eyebrow">What the Bible says</p>
          <h2>{topic.title}</h2>
          {topic.care && <p className="topic-care">{topic.care}</p>}
          {bible && topic.refs.map((ref) => {
            const p = parseRef(ref)!;
            return <div key={ref} className="item">
              <Link className="ref" state={{ lookup: true }} onClick={() => rememberRef(ref)} to={passageLink(p)}>{ref}</Link>
              <div className="text">{passageVerses(bible, p).map((v) => v.text).join(' ')}</div>
            </div>;
          })}
        </section>
      )}
      {!asRef && <div className="mt">
        <Tabs label="Search in" value={tab} onChange={v => update({ in: v })} items={[
          { id: 'bible', label: `Bible${bibleRes ? ` (${bibleRes.total})` : ''}` },
          { id: 'notes', label: `My notes (${noteRes.length})` },
          { id: 'studies', label: `Studies and answers (${related.length})` },
        ]} />
      </div>}
      {asRef && <div className="destination-list mt">
        <button onClick={() => update({ in: tab === 'notes' ? '' : 'notes' })} aria-expanded={tab === 'notes'}>My notes ({noteRes.length})</button>
        <button onClick={() => update({ in: tab === 'studies' ? '' : 'studies' })} aria-expanded={tab === 'studies'}>Studies and answers ({related.length})</button>
      </div>}
      {!asRef && <Link className="btn small mb" to={`/dictionary${q.trim() ? `?q=${encodeURIComponent(q.trim())}` : ''}`}>
        <BookOpen aria-hidden /> Bible dictionaries <ArrowRight aria-hidden />
      </Link>}
      {tab === 'bible' && !asRef && (
        <>
          <div className="row wrap mb">
            <select className="select" style={{ width: 'auto' }} value={testament} onChange={(e) => { update({ testament: e.target.value, book: '' }); }} aria-label="Testament">
              <option value="">Whole Bible</option>
              <option value="OT">Old Testament</option>
              <option value="NT">New Testament</option>
            </select>
            <select className="select" style={{ width: 'auto' }} value={book} onChange={(e) => update({ book: e.target.value })} aria-label="Book">
              <option value={0}>Every book</option>
              {BOOKS.filter((b) => !testament || b.t === testament).map((b) => <option key={b.n} value={b.n}>{b.name}</option>)}
            </select>
          </div>
          {!bible && <Lines />}
          {dq.trim().length < 2 && <p className="quiet small">Every word you type must appear in the verse. Put words in "quotes" to find them together.</p>}
          {bibleRes && bibleRes.total === 0 && <p className="quiet">{/[a-z0-9]/i.test(dq) ? (topic ? `The KJV has no verse with ${dq.trim().includes(' ') ? 'all of those words' : 'that word'}. The verses above speak to it.` : 'No verses contain all of those words.') : 'Enter a word or a Bible reference.'}</p>}
          <div className="verse-list" aria-live="polite">
            {bibleRes?.results.map((r) => (
              <div key={r.id} className="item">
                <Link className="ref" state={{ lookup: true }} onClick={() => rememberRef(formatVerse(r.id))} to={readerPath(r.id)}>{formatVerse(r.id)}</Link>
                <div className="text"><Mark text={r.text} q={dq} /></div>
              </div>
            ))}
          </div>
          {bibleRes && bibleRes.total > limit && <button className="btn block mt" onClick={() => update({ limit: String(limit + 50) })}>
            Show more verses · {limit} of {bibleRes.total}
          </button>}
        </>
      )}
      {tab === 'notes' && (
        <ul className="list">
          {noteRes.map((n) => (
            <li key={n.id}>
              <Link className="list-item" to={readerPath(n.v) + '?note=' + encodeURIComponent(n.id)}>
                <span className="stack tight grow">
                  <strong className="small">{noteReference(n)}</strong>
                  <span className="small quiet"><Mark text={n.text.slice(0, 200)} q={dq} /></span>
                </span>
              </Link>
            </li>
          ))}
          {dq.length > 1 && !noteRes.length && <li className="quiet">None of your notes match.</li>}
        </ul>
      )}
      {tab === 'studies' && (
        <ul className="list">
          {related.map((r) => (
            <li key={r.to}><Link className="list-item" to={r.to}><span className="grow"><strong>{r.title}</strong><br /><span className="small quiet">{r.line}</span></span></Link></li>
          ))}
          {!!q && !related.length && <li className="quiet">No matching studies or answers.</li>}
        </ul>
      )}
      {!!recent.length && <div className="row wrap mt small"><History aria-hidden size={16} />Recent
        {recent.map(ref => <button key={ref} className="chip" onClick={() => update({ q: ref, in: '' })}>{ref}</button>)}
      </div>}
    </div>
  );
}
