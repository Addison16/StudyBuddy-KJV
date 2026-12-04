// Export my study: notes, highlights, bookmarks and prayers as one document with the words of each verse,
// to download as Markdown or to print (or save as a PDF from the print window). Made on the device, so
// it works offline.
import { Fragment, useMemo, useState } from 'react';
import { Download, Printer } from 'lucide-react';
import { buildExport, exportMarkdown, parseRef, type ExportSection } from '@sb/shared';
import { BackLink, Lines, toast, useTitle } from '../components/ui';
import { passageVerses, useBible, verseRawOf } from '../lib/library';
import { useCollection } from '../lib/sync';
import { useSession } from '../lib/session';
import type { Note } from './ReaderTools';
import type { Highlight } from './Reader';
import type { Prayer } from './Prayers';

const SECTIONS: { id: ExportSection['id']; label: string }[] = [
  { id: 'notes', label: 'Notes' },
  { id: 'highlights', label: 'Highlights' },
  { id: 'bookmarks', label: 'Bookmarks' },
  { id: 'prayers', label: 'Prayers' },
];

const fmt = (t: number) => new Date(t).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });

/** **marked** words to <strong>. */
function Marked({ text }: { text: string }) {
  const parts = text.split('**');
  return <>{parts.map((p, i) => (i % 2 ? <strong key={i}>{p}</strong> : <Fragment key={i}>{p}</Fragment>))}</>;
}

export function ExportPage() {
  useTitle('Export my study');
  const { me } = useSession();
  const { bible } = useBible();
  const notes = useCollection<Note>('notes');
  const highlights = useCollection<Highlight>('highlights');
  const bookmarks = useCollection<{ v: number; createdAt?: number }>('bookmarks');
  const prayers = useCollection<Prayer>('prayers');
  const [on, setOn] = useState<Set<string>>(() => new Set(SECTIONS.map((s) => s.id)));

  const doc = useMemo(() => {
    if (!bible || !notes || !highlights || !bookmarks || !prayers) return null;
    return buildExport({
      name: me?.user.displayName || me?.user.username || 'My',
      notes,
      highlights,
      bookmarks,
      prayers,
      verse: (start, end) => passageVerses(bible, { start, end: end ?? start }, 60).map((v) => v.text).join(' '),
      raw: (v) => verseRawOf(bible, v),
      parse: (r) => parseRef(r),
      date: fmt,
    });
  }, [bible, notes, highlights, bookmarks, prayers, me]);
  const shown = doc ? { ...doc, sections: doc.sections.filter((s) => on.has(s.id)) } : null;
  const count = (id: string) => doc?.sections.find((s) => s.id === id)?.items.length ?? 0;

  function download() {
    if (!shown) return;
    const blob = new Blob([exportMarkdown(shown)], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bible-study-${new Date().toISOString().slice(0, 10)}.md`;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    toast('Downloaded.');
  }

  return (
    <div className="page export-page">
      <div className="no-print">
        <BackLink to="/settings">Settings</BackLink>
        <h1>Export my study</h1>
        <p className="quiet">Your notes, highlights, bookmarks and prayers in one document, in Bible order with the words of each verse. Download it as a Markdown file to keep or open in another app, or print it, or save it as a PDF from the print window.</p>
        <fieldset className="export-pick">
          <legend className="small quiet">Include</legend>
          {SECTIONS.map((s) => (
            <label key={s.id} className="check">
              <input
                type="checkbox"
                checked={on.has(s.id)}
                onChange={(e) => {
                  const n = new Set(on);
                  if (e.target.checked) n.add(s.id);
                  else n.delete(s.id);
                  setOn(n);
                }}
              />
              {s.label} <span className="quiet">({count(s.id)})</span>
            </label>
          ))}
        </fieldset>
        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
          <button className="btn" onClick={download} disabled={!shown?.sections.length}><Download aria-hidden /> Download (Markdown)</button>
          <button className="btn ghost" onClick={() => window.print()} disabled={!shown?.sections.length}><Printer aria-hidden /> Print or save as PDF</button>
        </div>
        <h2 className="export-preview-head">Preview</h2>
      </div>
      {!shown && <Lines n={8} />}
      {shown && !shown.sections.length && <p className="quiet">Nothing to export yet. Notes, highlights, bookmarks and prayers you make will show here.</p>}
      {shown && shown.sections.length > 0 && (
        <article className="export-doc">
          <header>
            <h1>{shown.title}</h1>
            <p className="small quiet">Exported from Study Buddy on {shown.made}. Scripture is from the King James Version.</p>
          </header>
          {shown.sections.map((s) => (
            <section key={s.id}>
              <h2>{s.title}</h2>
              {s.items.map((it, i) => (
                <div key={i} className="export-item">
                  <h3>{it.title}</h3>
                  {it.quote && <blockquote><Marked text={it.quote} /></blockquote>}
                  {it.body && <p className="export-body">{it.body}</p>}
                  {it.meta && <p className="tiny quiet">{it.meta}</p>}
                </div>
              ))}
            </section>
          ))}
        </article>
      )}
    </div>
  );
}
