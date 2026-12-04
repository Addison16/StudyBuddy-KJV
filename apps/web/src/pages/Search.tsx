import { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { BOOKS, formatPassage, formatVerse, parseRef, readerPath } from '@sb/shared';
import { searchBible, useBible, useContent } from '../lib/library';
import { useCollection } from '../lib/sync';
import { Lines, Tabs, useDebounced, useTitle } from '../components/ui';
import type { Note } from './ReaderTools';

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
  const [q, setQ] = useState(params.get('q') ?? '');
  const [tab, setTab] = useState<'bible' | 'notes' | 'studies'>('bible');
  const [testament, setTestament] = useState<'' | 'OT' | 'NT'>('');
  const [book, setBook] = useState(0);
  const dq = useDebounced(q, 200);
  const { bible } = useBible();
  const content = useContent();
  const notes = useCollection<Note>('notes');

  const asRef = parseRef(dq);
  const bibleRes = useMemo(() => (bible && dq.trim().length > 1 ? searchBible(bible, dq, { testament: testament || undefined, book: book || undefined }) : null), [bible, dq, testament, book]);
  const noteRes = (notes ?? []).filter((n) => dq.trim().length > 1 && (n.text.toLowerCase().includes(dq.toLowerCase()) || n.tags?.some((t) => t.toLowerCase() === dq.toLowerCase())));
  const studyRes = (content?.studies ?? []).filter((s) => dq.trim().length > 1 && `${s.title} ${s.promise} ${(s.tags ?? []).join(' ')}`.toLowerCase().includes(dq.toLowerCase()));
  const answerRes = (content?.answers ?? []).filter((a) => dq.trim().length > 1 && `${a.question} ${a.sentence}`.toLowerCase().includes(dq.toLowerCase()));

  return (
    <div className="page">
      <form
        className="mt"
        onSubmit={(e) => {
          e.preventDefault();
          setParams({ q });
          if (asRef) navigate(readerPath(asRef.start));
        }}
      >
        <input className="input" style={{ fontSize: 18, minHeight: 52 }} type="search" autoFocus placeholder="Search the Bible, or type a reference like John 3:16" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search" />
      </form>
      <p className="small quiet mt">Looking for a person, place or subject? <Link to={`/dictionary${dq.trim() ? `?q=${encodeURIComponent(dq.trim())}` : ''}`}>Look it up in the Bible dictionaries</Link>.</p>
      {asRef && (
        <Link to={readerPath(asRef.start)} className="card link mt">
          Go to <strong>{formatPassage(asRef)}</strong>
        </Link>
      )}
      <div className="mt">
        <Tabs label="Search in" value={tab} onChange={setTab} items={[
          { id: 'bible', label: `Bible${bibleRes ? ` (${bibleRes.total})` : ''}` },
          { id: 'notes', label: `My notes (${noteRes.length})` },
          { id: 'studies', label: `Studies and answers (${studyRes.length + answerRes.length})` },
        ]} />
      </div>
      {tab === 'bible' && (
        <>
          <div className="row wrap mb">
            <select className="select" style={{ width: 'auto' }} value={testament} onChange={(e) => { setTestament(e.target.value as '' | 'OT' | 'NT'); setBook(0); }} aria-label="Testament">
              <option value="">Whole Bible</option>
              <option value="OT">Old Testament</option>
              <option value="NT">New Testament</option>
            </select>
            <select className="select" style={{ width: 'auto' }} value={book} onChange={(e) => setBook(Number(e.target.value))} aria-label="Book">
              <option value={0}>Every book</option>
              {BOOKS.filter((b) => !testament || b.t === testament).map((b) => <option key={b.n} value={b.n}>{b.name}</option>)}
            </select>
          </div>
          {!bible && <Lines />}
          {dq.trim().length < 2 && <p className="quiet small">Every word you type must appear in the verse. Put words in "quotes" to find them together.</p>}
          {bibleRes && bibleRes.total === 0 && <p className="quiet">No verses contain all of those words.</p>}
          <div className="verse-list" aria-live="polite">
            {bibleRes?.results.slice(0, 300).map((r) => (
              <div key={r.id} className="item">
                <Link className="ref" to={readerPath(r.id)}>{formatVerse(r.id)}</Link>
                <div className="text"><Mark text={r.text} q={dq} /></div>
              </div>
            ))}
          </div>
          {bibleRes && bibleRes.total > 300 && <p className="quiet small mt">Showing the first 300 of {bibleRes.total}. Add a word or choose a book to narrow it.</p>}
        </>
      )}
      {tab === 'notes' && (
        <ul className="list">
          {noteRes.map((n) => (
            <li key={n.id}>
              <Link className="list-item" to={readerPath(n.v)}>
                <span className="stack tight grow">
                  <strong className="small">{formatPassage({ start: n.v, end: n.end ?? n.v })}</strong>
                  <span className="small quiet"><Mark text={n.text.slice(0, 200)} q={dq} /></span>
                </span>
              </Link>
            </li>
          ))}
          {dq.length > 1 && !noteRes.length && <p className="quiet">None of your notes match.</p>}
        </ul>
      )}
      {tab === 'studies' && (
        <ul className="list">
          {studyRes.map((s) => (
            <li key={s.id}><Link className="list-item" to={`/studies/${s.id}`}><span className="grow"><strong>{s.title}</strong><br /><span className="small quiet">{s.promise}</span></span></Link></li>
          ))}
          {answerRes.map((a) => (
            <li key={a.id}><Link className="list-item" to={`/answers/${a.id}`}><span className="grow"><strong>{a.question}</strong><br /><span className="small quiet">{a.sentence}</span></span></Link></li>
          ))}
        </ul>
      )}
    </div>
  );
}
