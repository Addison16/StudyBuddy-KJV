// The reference notes tab of the study panel: a picker of note sources (switched the way other Bible
// apps switch translations) and the notes for the verse in view, with its chapter and book introductions.
import { Link } from 'react-router';
import { formatPassage, readerPath, vVerse, type Book, type NoteBody, type NoteEntry } from '@sb/shared';
import { bibleNow } from '../lib/library';
import { MARGIN_SOURCE, notesFor, useNotesBook, useNotesSources } from '../lib/notes';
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
            return <Link key={j} className="reflink" to={readerPath(r[2])} title={formatPassage({ start: r[2], end: r[3] })}>{r[1]}</Link>;
          })}
        </p>
      ))}
    </>
  );
}

function Entry({ e, label }: { e: NoteEntry; label?: string }) {
  return (
    <article className="ref-note">
      {label && <h4 className="ref-note-label">{label}</h4>}
      <div className="prose small-prose"><NoteBodyView body={e.b} /></div>
    </article>
  );
}

export function ReferenceNotes({ book, ch, verse }: { book: Book; ch: number; verse: number }) {
  const prefs = usePrefs();
  const sources = useNotesSources();
  const id = prefs.notesSource || MARGIN_SOURCE.id;
  const source = sources?.find((s) => s.id === id);
  const { data, error, loading } = useNotesBook(source ? id : null, book.id);
  const all = [MARGIN_SOURCE, ...(sources ?? [])];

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
      <p className="quiet">The translators printed no margin note on {formatPassage({ start: verse, end: verse })}.</p>
    );
  } else if (loading) body = <Lines n={6} />;
  else if (error) body = <p className="quiet">{navigator.onLine ? error : `These notes are not on this device yet. Connect once, or download ${source.short} in Settings, Offline.`}</p>;
  else if (data) {
    const n = notesFor(data, verse);
    body = (
      <div className="stack">
        {n.verse.length ? n.verse.map((e, i) => <Entry key={i} e={e} label={e.e > e.s ? `${book.name} ${ch}:${e.s % 1000}-${e.e % 1000}` : undefined} />) : (
          <p className="quiet">{source.short} has no note on {formatPassage({ start: verse, end: verse })}.{n.chapterIntro.length ? ' The chapter introduction is below.' : ''}</p>
        )}
        {n.chapterIntro.length > 0 && (
          <details className="ref-intro">
            <summary>About {book.name} {ch}</summary>
            {n.chapterIntro.map((e, i) => <Entry key={i} e={e} />)}
          </details>
        )}
        {n.bookIntro.length > 0 && (
          <details className="ref-intro">
            <summary>About the book of {book.name}</summary>
            {n.bookIntro.map((e, i) => <Entry key={i} e={e} />)}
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
          {all.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
        <small id="notes-source-about">{(source ?? MARGIN_SOURCE).description}</small>
      </label>
      <h3 className="small" style={{ margin: 0 }}>{formatPassage({ start: verse, end: verse })}</h3>
      {body}
      <p className="tiny quiet">{source ? `${source.credit} ${source.license}.` : 'From the 1611 translators, as printed in the 1769 text. Public domain.'}</p>
    </div>
  );
}
