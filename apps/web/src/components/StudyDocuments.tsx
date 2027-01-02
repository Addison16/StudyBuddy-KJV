import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Link } from 'react-router';
import { ArrowRight, Download, ExternalLink, FileText, Trash2 } from 'lucide-react';
import { studyPapers, type Block, type StudyDoc } from '@sb/shared';
import { userDb } from '../lib/db';
import { useContent } from '../lib/library';

type Teaching = Extract<Block, { type: 'teach' }>;
type Media = NonNullable<Teaching['media']>[number];
type Paper = (typeof studyPapers)[number];

// Object URLs let the device's PDF reader open, print and save without a
// round trip. Release the bytes when the reader leaves this lesson.
function usePdfUrl(data?: string | ArrayBuffer) {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    if (!data) { setUrl(undefined); return; }
    const bytes = typeof data === 'string' ? Uint8Array.from(atob(data), c => c.charCodeAt(0)) : data;
    const href = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
    setUrl(href);
    return () => URL.revokeObjectURL(href);
  }, [data]);
  return data ? url : undefined;
}

export function Handout({ media }: { media: Media }) {
  const content = useContent();
  const data = media.fileId.startsWith('builtin-') ? content?.handouts?.[media.fileId] : undefined;
  const url = usePdfUrl(data);
  return <a data-handout={media.fileId} className="list-item" target="_blank" rel="noreferrer"
    href={url ?? `/api/v1/files/${encodeURIComponent(media.fileId)}`}>
    <FileText size={18} aria-hidden />
    <span className="grow">{media.name}<br /><span className="tiny quiet">{url ? 'PDF · Available offline' : 'PDF · Server copy'}</span></span>
    <ExternalLink size={16} aria-hidden />
  </a>;
}

export function CompareStudy({ id, session }: { id: string; session?: number }) {
  const other = useContent()?.studies.find(s => s.id === id);
  if (!other) return null;
  const title = session && other.sessions[session - 1]?.title;
  return <Link className="card link mt" to={`/studies/${id}${title ? '/session/' + session : ''}`}>
    <span className="eyebrow">Compare studies</span>
    <span className="row"><strong className="grow">{other.title}</strong><ArrowRight size={18} aria-hidden /></span>
    {title && <span className="small quiet">Session {session} · {title}</span>}
  </Link>;
}

// Use the downloaded answer as the single source for the lesson's commentary links.
export function SessionAnswers({ id, session }: { id: string; session: number }) {
  const answers = useContent()?.answers.filter(a => a.deeper.study === id && a.deeper.session === session);
  if (!answers?.length) return null;
  return <aside className="note-box mt" aria-label="Answer and sources">
    {answers.map(a => <div key={a.id}>
      <Link to={`/answers/${a.id}`}><strong>{a.question}</strong></Link>
      <div className="row wrap mt">
        <Link className="btn small" to={`/answers/${a.id}/practice`}>Practice answering</Link>
      </div>
      {a.evidence.map(e => e.label === 'Commentary' && e.url && (
        <a key={e.url} className="list-item small" href={e.url} target="_blank" rel="noreferrer">
          <span className="grow">{e.source}<br /><span className="tiny quiet">Online commentary</span></span>
          <ExternalLink size={16} aria-hidden />
        </a>
      ))}
    </div>)}
  </aside>;
}

const paperSize = (studyPapers.reduce((total, p) => total + p.bytes, 0) / 1_000_000).toFixed(1);
const paperKey = (paper: Paper) => 'study-pdf:' + paper.sha256;

function PaperRow({ paper, bytes }: { paper: Paper; bytes?: ArrayBuffer }) {
  const local = usePdfUrl(bytes);
  return <li>
    <a className="list-item" href={`${local ?? paper.url}#page=${paper.page}`} target="_blank" rel="noreferrer">
      <FileText size={18} aria-hidden />
      <span className="grow">{paper.title}<br />
        <span className="tiny quiet">{paper.detail} · {local ? 'Available offline' : 'Online'}</span>
      </span>
      <ExternalLink size={16} aria-hidden />
    </a>
  </li>;
}

function PublisherPapers() {
  const db = userDb();
  const saved = useLiveQuery(async () => {
    const rows = await db.meta.bulkGet(studyPapers.map(paperKey));
    return rows.map((row, i) => row?.value instanceof ArrayBuffer && row.value.byteLength === studyPapers[i].bytes ? row.value : undefined);
  }, [db]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const count = saved?.filter(Boolean).length ?? 0;
  const complete = count === studyPapers.length;
  async function manage() {
    if (!saved || busy) return;
    setError('');
    setBusy(true);
    try {
      if (complete) {
        if (confirm('Remove the extra publisher PDFs from this device? Your lessons and included guides will stay.')) {
          await db.meta.bulkDelete(studyPapers.map(paperKey));
        }
        return;
      }
      for (const [index, paper] of studyPapers.entries()) {
        if (saved[index]) continue;
        try {
          const res = await fetch('/api/v1/study-papers/' + paper.id, { method: 'POST', headers: { 'x-sb': '1' } });
          if (!res.ok || res.headers.get('content-type') !== 'application/pdf') throw new Error();
          const value = await res.arrayBuffer();
          if (value.byteLength !== paper.bytes) throw new Error();
          await db.meta.put({ key: paperKey(paper), value });
        } catch (e) {
          if ((e as Error).name === 'QuotaExceededError') throw e;
          setError('Some PDFs could not be saved. Retry when connected or open the publisher’s link.');
        }
      }
      await navigator.storage?.persist?.().catch(() => false);
    } catch {
      setError('Check the storage space on this device and try again.');
    } finally {
      setBusy(false);
    }
  }
  return <div className="mt">
    <h3>Additional publisher PDFs</h3>
    <p className="small quiet">Save the two articles and two book excerpts while connected. These copies stay on this device.</p>
    <div className="row wrap">
      <button className="btn small" disabled={!saved || busy} onClick={() => void manage()}>
        {complete ? <Trash2 /> : <Download />}
        {busy ? 'Updating…' : complete ? 'Remove saved copies' : count ? 'Save remaining PDFs' : 'Save ' + studyPapers.length + ' PDFs offline · ' + paperSize + ' MB'}
      </button>
      <span role="status" className="small quiet">{count} of {studyPapers.length} saved</span>
    </div>
    {error && <p role="alert" className="small">{error}</p>}
    <ul className="list">{studyPapers.map((paper, i) =>
      <PaperRow key={paper.id} paper={paper} bytes={saved?.[i]} />)}</ul>
  </div>;
}

export function StudyDocuments({ study }: { study: StudyDoc }) {
  const comparisons = new Set<string>();
  const files = new Map<string, Media>();
  for (const { blocks } of study.sessions) for (const b of blocks) {
    if (b.type !== 'teach') continue;
    if (b.compare) comparisons.add(b.compare.study);
    for (const m of b.media ?? []) if (m.kind === 'pdf' && m.fileId.startsWith('builtin-')) files.set(m.fileId, m);
  }
  return <>
    {[...comparisons].map(id => <CompareStudy key={id} id={id} />)}
    {files.size > 0 && <details className="card mt">
      <summary style={{ cursor: 'pointer' }}><strong>Study documents</strong> · {files.size} included</summary>
      <ul className="list">{[...files.values()].map(m => <li key={m.fileId}><Handout media={m} /></li>)}</ul>
      {study.id === 'yahweh-and-baal' && <PublisherPapers />}
    </details>}
  </>;
}
