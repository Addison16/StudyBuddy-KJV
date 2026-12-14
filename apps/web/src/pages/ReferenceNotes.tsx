// The reference notes tab of the study panel: a picker of note sources (switched the way other Bible
// apps switch translations) and the notes for the verse in view, with its chapter and book introductions.
//
// Every note says whose words it is. A note is shown as a quotation, followed by a line naming the
// person, the work and (for articles and sermons) the piece it was taken from, with a link to the
// original. The foot of the panel says where the app's copy came from and under what licence.
import { useState } from 'react';
import { Link } from 'react-router';
import { BookOpen, ExternalLink, FileText, PlayCircle, TriangleAlert } from 'lucide-react';
import { formatPassage, readerPath, vVerse, type Book, type NoteBody, type NoteEntry, type NotesSource } from '@sb/shared';
import { fmtBytes } from '../lib/api';
import { bibleNow } from '../lib/library';
import { MARGIN_SOURCE, NOTE_KINDS, notesFor, pickable, useNotesBook, useNotesSources } from '../lib/notes';
import { setPrefs, usePrefs } from '../lib/prefs';
import { Lines } from '../components/ui';

/** A note's paragraphs. Notes are data (plain, italic, bold and Bible-reference runs), never HTML. */
export function NoteBodyView({ body }: { body: NoteBody }) {
  return (
    <>
      {body.map((p, i) => (
        <p key={i}>
          {p.map((r, j) => {
            if (typeof r === 'string') return r;
            if (r[0] === 1) return <em key={j}>{r[1]}</em>;
            if (r[0] === 2) return <strong key={j}>{r[1]}</strong>;
            return <Link key={j} className="reflink" state={{ lookup: true, fromStudy: true }} to={readerPath(r[2])} title={formatPassage({ start: r[2], end: r[3] })}>{r[1]}</Link>;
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
        <strong>{source.name}</strong> by {source.author}. {source.credit}
      </p>
      <p>
        Copy from <OutLink href={source.origin.url}>{source.origin.name}</OutLink>. {source.license}
        {source.licenseUrl && <> <OutLink href={source.licenseUrl}>Read the licence</OutLink></>}
      </p>
    </div>
  );
}

export function ReferenceNotes({ book, ch, verse }: { book: Book; ch: number; verse: number }) {
  const prefs = usePrefs();
  const sources = useNotesSources();
  const visible = pickable(sources, prefs.shownNoteSets);
  // A set that is hidden (or was turned off in Settings) falls back to the margin notes.
  const source = visible.find((s) => s.id === prefs.notesSource);
  const id = source ? source.id : MARGIN_SOURCE.id;
  const { data, error, loading } = useNotesBook(source && source.kind !== 'books' ? id : null, book.id);
  const here = formatPassage({ start: verse, end: verse });

  let body: React.ReactNode;
  if (id === MARGIN_SOURCE.id || !source) {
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
      <p className="quiet">The translators printed no margin note on {here}.</p>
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
      <label className="field">
        <span>Notes from</span>
        <select className="select" value={id} onChange={(e) => setPrefs({ notesSource: e.target.value })} aria-describedby="notes-source-about">
          <option value={MARGIN_SOURCE.id}>{MARGIN_SOURCE.name}</option>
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
          {source ? <>{source.author}, <cite>{source.work}</cite>. {source.description}{source.coverage ? ` Covers ${source.coverage.replace(/ only$/, '')} only.` : ''}</> : MARGIN_SOURCE.description}
        </small>
      </label>
      {source?.caution && <SourceCaution text={source.caution} compact />}
      <h3 className="small" style={{ margin: 0 }}>{here}</h3>
      {body}
      {source && <SourceDocuments source={source} />}
      {source ? <SourceCredit source={source} /> : <p className="tiny quiet">From the 1611 translators, as printed in the 1769 text. Public domain.</p>}
    </div>
  );
}
