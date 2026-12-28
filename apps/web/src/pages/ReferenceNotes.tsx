// The reference notes tab of the study panel: a picker of note sources (switched the way other Bible
// apps switch translations) and the notes for the verse in view, with its chapter and book introductions.
//
// Every note says whose words it is. A note is shown as a quotation, followed by a line naming the
// person, the work and (for articles and sermons) the piece it was taken from, with a link to the
// original. The foot of the panel says where the app's copy came from and under what licence.
import { useState } from 'react';
import { Link } from 'react-router';
import { BookOpen, ExternalLink, FileText, PlayCircle, TriangleAlert } from 'lucide-react';
import { formatPassage, parseRef, readerPath, vVerse, type Book, type NoteBody, type NoteEntry, type NotesSource } from '@sb/shared';
import { fmtBytes } from '../lib/api';
import { bibleNow } from '../lib/library';
import { MARGIN_SOURCE, NOTES_GUIDANCE, NOTE_KINDS, notesFor, pickable, useNotesBook, useNotesSources } from '../lib/notes';
import { PrivateNotes } from '../components/PrivateNotes';
import { selectSource, useLocalEntries, useLocalSources } from '../lib/privateNotes';
import { usePrefs } from '../lib/prefs';
import { Lines } from '../components/ui';

/** A note's paragraphs. Notes are data (plain, italic, bold and Bible-reference runs), never HTML. */
export function NoteBodyView({ body, openReference = false }: { body: NoteBody; openReference?: boolean }) {
  return (
    <>
      {body.map((p, i) => (
        <p key={i}>
          {p.map((r, j) => {
            if (typeof r === 'string') return r;
            if (r[0] === 1) return <em key={j}>{r[1]}</em>;
            if (r[0] === 2) return <strong key={j}>{r[1]}</strong>;
            const passage = { start: r[2], end: r[3] };
            return <Link key={j} className="reflink" state={{ lookup: true, fromStudy: true, openReference }} to={readerPath(passage)} title={formatPassage(passage)}>{r[1]}</Link>;
          })}
        </p>
      ))}
    </>
  );
}

/** A link that leaves the app: opens in a new tab and says so. */
export function OutLink({ href, children, className }: { href: string; children: React.ReactNode; className?: string }) {
  return (
    <a className={className ?? 'outlink'} href={href} target="_blank" rel="noopener noreferrer">
      {children}<ExternalLink aria-hidden className="out-icon" /><span className="sr-only"> (opens a new tab)</span>
    </a>
  );
}

/** Who said it: "— John Gill, Exposition of the Entire Bible, 1746-1766", or the sermon a note comes from. */
export function NoteCitation({ source, e }: { source: NotesSource; e?: NoteEntry }) {
  const a = e?.a;
  if (a?.guide) {
    const video = a.guide.kind === 'video';
    const Icon = video ? PlayCircle : FileText;
    return (
      <footer className="ref-cite">
        <strong>{video ? 'Teaching by' : 'Article by'} {source.author}</strong>
        <div>{a.guide.at}</div>
        <span className="cite-links">
          <OutLink href={a.u}><Icon aria-hidden className="cite-icon" /> {video ? 'Watch on YouTube' : 'Open article (PDF)'}</OutLink>
        </span>
      </footer>
    );
  }
  if (source.linksOnly && a) {
    const label = source.linkLabel ?? 'Watch on';
    const Icon = /^watch/i.test(label) ? PlayCircle : BookOpen;
    return (
      <footer className="ref-cite">
        <span aria-hidden>— </span><strong>{source.author}</strong>
        <span className="cite-links">
          <OutLink href={a.u}><Icon aria-hidden className="cite-icon" /> {label} {source.origin.name}</OutLink>
        </span>
      </footer>
    );
  }
  return (
    <footer className="ref-cite">
      <span aria-hidden>— </span>
      <strong>{source.author}</strong>
      {a ? (
        <>
          , <cite>“{a.t}”</cite>
          {a.d && <>, {fmtDate(a.d)}</>}
          {a.w && <span className="quiet">. Written up by {a.w}</span>}
          <span className="cite-links">
            <OutLink href={a.u}>Read the original</OutLink>
            {a.v && <OutLink href={a.v}><PlayCircle aria-hidden className="cite-icon" /> Watch the sermon</OutLink>}
          </span>
        </>
      ) : (
        <>, <cite>{source.work}</cite></>
      )}
    </footer>
  );
}

const fmtDate = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });

/** Long notes (whole sermons, Henry's full exposition) open at their start, with the rest a tap away. */
const LONG = 2400;
/** Study Buddy's own warning beside a note set or a note. The note's words are never changed. */
export function SourceCaution({ text, compact }: { text: string; compact?: boolean }) {
  return (
    <aside className={`source-caution${compact ? ' compact' : ''}`} aria-label="Study Buddy note">
      <TriangleAlert aria-hidden />
      <span>{text}</span>
    </aside>
  );
}

function Entry({ e, label, source }: { e: NoteEntry; label?: string; source: NotesSource }) {
  const [all, setAll] = useState(false);
  if (e.a?.guide) return (
    <article className="ref-note">
      <h4 className="ref-note-label">
        <span className="ref-note-title">{e.a.t}</span>
        <span className="ref-note-range">{e.a.p}</span>
      </h4>
      <div className="ref-quote links-only">
        <strong className="small">Study Buddy note</strong>
        <div className="prose small-prose"><NoteBodyView body={e.b} openReference /></div>
      </div>
      <NoteCitation source={source} e={e} />
    </article>
  );
  const chars = e.b.reduce((n, p) => n + p.reduce((m, r) => m + (typeof r === 'string' ? r.length : r[1].length), 0), 0);
  let body = e.b;
  if (!all && chars > LONG) {
    let n = 0, i = 0;
    while (i < e.b.length && n < LONG * 0.6) n += e.b[i++].reduce((m, r) => m + (typeof r === 'string' ? r.length : r[1].length), 0);
    body = e.b.slice(0, Math.max(1, i));
  }
  const heading = e.a && !source.linksOnly ? e.a.t : undefined;
  const cautions = (source.verseCautions ?? []).filter((c) => c.s <= e.e && c.e >= e.s);
  return (
    <article className="ref-note">
      {cautions.map((c, i) => <SourceCaution key={i} text={c.text} />)}
      {(heading || label || e.a?.p) && (
        <h4 className="ref-note-label">
          {heading && <span className="ref-note-title">{heading}</span>}
          {!heading && (e.a?.p || label) && <span className="ref-note-range">{e.a?.p ?? label}</span>}
        </h4>
      )}
      <blockquote className={`ref-quote${source.linksOnly ? ' links-only' : ''}`} cite={e.a?.u ?? source.origin.url}>
        <div className="prose small-prose"><NoteBodyView body={body} /></div>
        {body !== e.b && (
          <button type="button" className="btn small ghost" onClick={() => setAll(true)}>Show the whole note</button>
        )}
      </blockquote>
      <NoteCitation source={source} e={e} />
    </article>
  );
}

/** Whole documents that come with a source (Dr. Hovind's seminar notebook), with their own credit and permission. */
export function SourceDocuments({ source }: { source: NotesSource }) {
  if (!source.documents?.length) return null;
  return (
    <div className="stack tight">
      {source.documents.map((d) => (
        <div key={d.name} className="ref-doc">
          <a className="btn small" href={`/api/v1/notes/${source.id}/files/${encodeURIComponent(d.name)}`} target="_blank" rel="noopener">
            <FileText aria-hidden /> <span>Open <cite>{d.title}</cite> (PDF, {fmtBytes(d.bytes)})</span>
          </a>
          <p className="tiny quiet">{d.credit} {d.license} <OutLink href={d.origin.url}>{d.origin.name}</OutLink></p>
        </div>
      ))}
    </div>
  );
}

/** Where the app's copy came from, and its licence: the foot of the panel. */
export function SourceCredit({ source }: { source: NotesSource }) {
  return (
    <div className="ref-source tiny quiet">
      <p>
        <strong>{source.name}</strong>{!source.readingIndex && <> by {source.author}</>}. {source.credit}
      </p>
      <p>
        {source.linksOnly ? 'Source' : 'Copy from'} <OutLink href={source.origin.url}>{source.origin.name}</OutLink>. {source.license}
        {source.licenseUrl && <> <OutLink href={source.licenseUrl}>{source.readingIndex ? 'Publisher’s notice' : 'Read the licence'}</OutLink></>}
      </p>
    </div>
  );
}

/** A reader can start at any verse, including one with no matching sources. */
function ReadingIndex({ items }: { items: NonNullable<NotesSource['readingIndex']> }) {
  const [search, setSearch] = useState('');
  const [limit, setLimit] = useState(8);
  const q = search.trim().toLowerCase();
  const passage = q && parseRef(q);
  const articles = items.filter(item => item.kind === 'article').length;
  const results = items.filter(item => !q || item.title.toLowerCase().includes(q) ||
    item.ranges.some(([start, end]) => passage ? start <= passage.end && end >= passage.start
      : formatPassage({ start, end }).toLowerCase().includes(q)));
  return (
    <details className="ref-intro">
      <summary>Browse {articles} articles and {items.length - articles} videos</summary>
      <div className="stack tight">
        <label className="field">
          <span>Find a title or KJV passage</span>
          <input type="search" className="input" placeholder="Ahaziah or John 3:16" value={search}
            onChange={e => { setSearch(e.target.value); setLimit(8); }} />
        </label>
        <p className="tiny quiet" role="status">{results.length ? 'Choose a passage to open its note and source.' : 'No matches. Try a book name or a shorter title.'}</p>
        {results.slice(0, limit).map(item => (
          <div className="note-box small stack tight" key={item.title}>
            <span><strong>{item.title}</strong> · {item.kind === 'video' ? 'YouTube' : 'Bulletin'}</span>
            <div className="row wrap">
              {item.ranges.map(([start, end]) => {
                const target = passage && passage.start >= start && passage.start <= end ? passage.start : start;
                return <Link key={start} className="btn small" to={readerPath(target)}
                  state={{ lookup: true, fromStudy: true, openReference: true }}>{formatPassage({ start, end })}</Link>;
              })}
            </div>
          </div>
        ))}
        {results.length > limit && <button type="button" className="btn small" onClick={() => setLimit(limit + 8)}>Show more</button>}
      </div>
    </details>
  );
}

function Alternatives({ book, verse, sources }: { book: string; verse: number; sources: NotesSource[] }) {
  const tsk = useNotesBook(sources.some(s => s.id === 'tsk') ? 'tsk' : null, book);
  const gill = useNotesBook(sources.some(s => s.id === 'gill') ? 'gill' : null, book);
  const links = tsk.data ? notesFor(tsk.data, verse).verse.flatMap(e => e.b.flat()).filter(r => typeof r !== 'string' && r[0] === 3).length : 0;
  const commentary = gill.data && notesFor(gill.data, verse).verse.length;
  return <div className="stack tight">
    {!!links && <button className="btn small" onClick={() => void selectSource('tsk')}>Treasury · {links} cross-reference{links === 1 ? '' : 's'}</button>}
    {!!commentary && <button className="btn small" onClick={() => void selectSource('gill')}>Read John Gill’s commentary</button>}
  </div>;
}

export function ReferenceNotes({ book, ch, verse }: { book: Book; ch: number; verse: number }) {
  const prefs = usePrefs();
  const { list, current } = useLocalSources();
  const entries = useLocalEntries(current?.id, verse);
  const sources = useNotesSources();
  const visible = pickable(sources, prefs.shownNoteSets);
  // A set that is hidden (or was turned off in Settings) falls back to the margin notes.
  const source = current ? undefined : visible.find((s) => s.id === prefs.notesSource);
  const id = current?.id ?? source?.id ?? MARGIN_SOURCE.id;
  const { data, error, loading } = useNotesBook(source && source.kind !== 'books' ? id : null, book.id);
  const here = formatPassage({ start: verse, end: verse });

  let body: React.ReactNode;
  if (current) {
    body = !entries ? <Lines /> : entries.length ? <div className="stack">
      {entries.map((n, i) => <article className="local-note" key={i}>
        <strong className="small">{formatPassage(n)}{n.heading && ` · ${n.heading}`}</strong>
        <blockquote className="ref-quote">{n.text}</blockquote>
        <small className="quiet">{current.author || n.author} · {current.title}</small>
      </article>)}
    </div> : <p className="quiet">{current.title} has no note on {here}. Choose another source above.</p>;
  } else if (id === MARGIN_SOURCE.id || !source) {
    const c = bibleNow()?.text[book.id]?.[ch - 1];
    const v = c?.v[vVerse(verse) - 1];
    const list = [...(vVerse(verse) === 1 ? (c?.df ?? []).map(([, n]) => n) : []), ...(v?.f ?? []).map(([, n]) => n)];
    body = list.length ? (
      <ul className="stack tight margin-notes">
        {list.map((n, i) => {
          const at = n.indexOf(':');
          return <li key={i} className="note-box small"><span className="fn-mark" aria-hidden>†</span> {at > 0 ? <><strong>{n.slice(0, at)}</strong>{n.slice(at)}</> : n}</li>;
        })}
      </ul>
    ) : (
      <div className="note-box small">
        <p>No 1611 margin note is available for {here} in this edition.</p>
        <Alternatives book={book.id} verse={verse} sources={visible} />
      </div>
    );
  } else if (source.kind === 'books') {
    body = <p className="quiet">{source.short} is whole books to read, not notes on single verses. Open one below: each is a scan of the printed book, charts and all.</p>;
  } else if (loading) body = <Lines n={6} />;
  else if (error) body = <p className="quiet">{navigator.onLine ? error : `These notes are not on this device yet. Connect once, or download ${source.short} in Settings, Offline.`}</p>;
  else if (data) {
    const n = notesFor(data, verse);
    const none = !n.verse.length && !n.chapterIntro.length && !n.bookIntro.length;
    body = (
      <div className="stack">
        {n.verse.length ? n.verse.map((e, i) => <Entry key={i} e={e} source={source} label={e.e > e.s ? `${book.name} ${ch}:${e.s % 1000}-${e.e % 1000}` : undefined} />) : (
          <p className="quiet">
            {source.short} has no note on {here}.
            {none && source.coverage ? ` It covers ${source.coverage.replace(/ only$/, '')} only.` : ''}
            {n.chapterIntro.length ? ' The chapter introduction is below.' : ''}
          </p>
        )}
        {n.chapterIntro.length > 0 && (
          <details className="ref-intro">
            <summary>About {book.name} {ch}</summary>
            {n.chapterIntro.map((e, i) => <Entry key={i} e={e} source={source} />)}
          </details>
        )}
        {n.bookIntro.length > 0 && (
          <details className="ref-intro">
            <summary>About the book of {book.name}</summary>
            {n.bookIntro.map((e, i) => <Entry key={i} e={e} source={source} />)}
          </details>
        )}
      </div>
    );
  }

  return (
    <div className="stack">
      <h3 className="small reference-heading">{here}</h3>
      {ch === 2 && ((book.id === 'MAT' && vVerse(verse) <= 12) || (book.id === 'LUK' && vVerse(verse) <= 20)) &&
        <Link className="small" to="/answers/star-of-bethlehem">Star of Bethlehem · The 5 BC comet theory</Link>}
      {book.t === 'OT' && <div className="row wrap small">
        <Link to={'/texts/' + verse}>Compare Hebrew, Greek and Syriac</Link>
        {((book.id === '2CH' && (ch === 21 || ch === 22)) || (book.id === '2KI' && ch === 8) || verse === 11022051) &&
          <Link to="/answers/ahaziah">Ahaziah · 22 or 42?</Link>}
      </div>}
      <label className="field">
        <span>Notes from</span>
        <select className="select" value={id} onChange={(e) => void selectSource(e.target.value)} aria-describedby="notes-source-about">
          <option value={MARGIN_SOURCE.id}>{MARGIN_SOURCE.name}</option>
          {!!list.length && <optgroup label="On this device">
            {list.map(s => <option key={s.id} value={s.id}>{s.title}</option>)}
          </optgroup>}
          {NOTE_KINDS.map(({ kind, label }) => {
            const group = visible.filter((s) => (s.kind ?? 'commentary') === kind);
            return group.length ? (
              <optgroup key={kind} label={label}>
                {group.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </optgroup>
            ) : null;
          })}
        </select>
        <small id="notes-source-about">
          {current ? `${current.author || current.title} · ${current.count.toLocaleString()} notes on this device` : source ? <>{source.author}, <cite>{source.work}</cite>. {source.description}{source.coverage ? ` Covers ${source.coverage.replace(/ only$/, '')} only.` : ''}</> : MARGIN_SOURCE.description}
        </small>
      </label>
      <p className="small quiet">{NOTES_GUIDANCE}</p>
      {source?.readingIndex && <ReadingIndex key={source.id} items={source.readingIndex} />}
      {source?.caution && <SourceCaution text={source.caution} compact />}
      <PrivateNotes />
      {body}
      {source && <SourceDocuments source={source} />}
      {current ? null : source ? <SourceCredit source={source} /> : <p className="tiny quiet">From the 1611 translators, as printed in the 1769 text. Public domain.</p>}
    </div>
  );
}
