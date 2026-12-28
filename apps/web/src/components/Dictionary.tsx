// Bible dictionary and topical index articles, and the "Topics" tab of the study panel.
// An article is the author's words: shown as a quotation, with who wrote it and where the copy came from.
import { useState } from 'react';
import { Link } from 'react-router';
import { formatPassage, formatVerse, readerPath, type DictBody, type DictSource } from '@sb/shared';
import { dictArticle, dictVerse, useAsync, useDictSources, type DictArticleDoc } from '../lib/dict';
import { OutLink } from '../pages/ReferenceNotes';
import { Lines } from './ui';

/** An article's paragraphs: text, italic, bold, Bible references, and "see" links to other articles. */
export function DictBodyView({ body, onTerm }: { body: DictBody; onTerm: (key: string) => void }) {
  return (
    <>
      {body.map((p, i) => (
        <p key={i}>
          {p.map((r, j) => {
            if (typeof r === 'string') return r;
            if (r[0] === 1) return <em key={j}>{r[1]}</em>;
            if (r[0] === 2) return <strong key={j}>{r[1]}</strong>;
            if (r[0] === 4) return <button key={j} type="button" className="reflink" onClick={() => onTerm(r[2])}>{r[1]}</button>;
            const passage = { start: r[2], end: r[3] };
            return <Link key={j} className="reflink" state={{ lookup: true, fromStudy: true }} to={readerPath(passage)} title={formatPassage(passage)}>{r[1]}</Link>;
          })}
        </p>
      ))}
    </>
  );
}

/** Who wrote it, which work, and where the app's copy came from. */
export function DictCredit({ source }: { source: DictSource }) {
  return (
    <div className="ref-source tiny quiet">
      <p><strong>{source.name}</strong> by {source.author}. {source.credit}</p>
      <p>Copy from <OutLink href={source.origin.url}>{source.origin.name}</OutLink>. {source.license}.</p>
    </div>
  );
}

/** One headword in one work: every article it has, as quotations. Long topical lists open shortened. */
export function DictArticleView({ doc, onTerm, others, sources, onOther }: {
  doc: DictArticleDoc; onTerm: (key: string) => void;
  /** The same headword in the other works. */
  others?: { source: string; k: string }[]; sources?: DictSource[]; onOther?: (o: { source: string; k: string }) => void;
}) {
  const [all, setAll] = useState(false);
  const paras = doc.bodies.reduce((n, b) => n + b.length, 0);
  const cut = !all && paras > 40;
  let left = 30;
  return (
    <article className="stack">
      <header>
        <h2 style={{ margin: 0 }}>{doc.h}</h2>
        <p className="small quiet" style={{ margin: '2px 0 0' }}>{doc.source.name}</p>
      </header>
      {others && others.length > 0 && onOther && (
        <div className="row wrap" style={{ gap: 6 }} aria-label="The same word in the other works">
          <span className="small quiet">Also in</span>
          {others.map((o) => <button key={o.source} type="button" className="chip" onClick={() => onOther(o)}>{sources?.find((s) => s.id === o.source)?.name ?? o.source}</button>)}
        </div>
      )}
      {doc.bodies.map((b, i) => {
        if (cut && left <= 0) return null;
        const shown = cut ? b.slice(0, left) : b;
        left -= shown.length;
        return (
          <div key={i}>
            {doc.bodies.length > 1 && <h3 className="small quiet" style={{ margin: '0 0 4px' }}>{i + 1}.</h3>}
            <blockquote className="ref-quote" cite={doc.source.origin.url}>
              <div className="prose small-prose"><DictBodyView body={shown} onTerm={onTerm} /></div>
            </blockquote>
          </div>
        );
      })}
      {cut && <button type="button" className="btn small ghost" onClick={() => setAll(true)}>Show the whole article ({paras} lines)</button>}
      <footer className="ref-cite">
        <span aria-hidden>— </span><strong>{doc.source.author}</strong>, <cite>{doc.source.work}</cite>
      </footer>
      <DictCredit source={doc.source} />
    </article>
  );
}

/** Looks up one headword and shows it, with the same headword in the other works one tap away. */
export function DictArticleLoader({ source, k, onOpen, onBack }: { source: string; k: string; onOpen: (source: string, k: string) => void; onBack?: () => void }) {
  const sources = useDictSources();
  const { data, error } = useAsync(() => dictArticle(source, k), [source, k]);
  return (
    <div className="stack">
      {onBack && <button type="button" className="btn small ghost" style={{ alignSelf: 'flex-start' }} onClick={onBack}>← Back</button>}
      {error && <p className="quiet">{error}</p>}
      {!data && !error && <Lines n={6} />}
      {data && <DictArticleView doc={data} onTerm={(key) => onOpen(source, key)} others={data.others} sources={sources ?? []} onOther={(o) => onOpen(o.source, o.k)} />}
    </div>
  );
}

/** The study panel's Topics tab: where this verse is cited, and the names and words in it the dictionaries explain. */
export function VerseTopics({ verse }: { verse: number }) {
  const sources = useDictSources();
  const { data, error } = useAsync(() => dictVerse(verse), [verse]);
  const [open, setOpen] = useState<{ source: string; k: string } | null>(null);
  const [lastVerse, setLastVerse] = useState(verse);
  if (lastVerse !== verse) { setLastVerse(verse); setOpen(null); }
  if (open) return <DictArticleLoader source={open.source} k={open.k} onOpen={(source, k) => setOpen({ source, k })} onBack={() => setOpen(null)} />;
  const name = (id: string) => sources?.find((s) => s.id === id);
  const groups = (sources ?? []).map((s) => ({ s, list: (data?.cites ?? []).filter((c) => c.source === s.id) })).filter((g) => g.list.length);
  return (
    <div className="stack">
      {error && <p className="quiet">{error}</p>}
      {!data && !error && <Lines n={5} />}
      {data && (
        <>
          {data.words.length > 0 && (
            <section>
              <h3 className="small" style={{ margin: '0 0 6px' }}>Names and words in {formatVerse(verse)}</h3>
              <div className="word-list">
                {data.words.map((w) => (
                  <button key={w.h} type="button" className="chip" onClick={() => setOpen(w.places[0])} title={w.places.map((p) => name(p.source)?.short).join(', ')}>{w.h}</button>
                ))}
              </div>
            </section>
          )}
          {groups.map(({ s, list }) => (
            <section key={s.id}>
              <h3 className="small" style={{ margin: '0 0 2px' }}>{s.kind === 'topical' ? `Topics in ${s.name}` : `Articles in ${s.name}`}</h3>
              <p className="tiny quiet" style={{ margin: '0 0 6px' }}>{s.kind === 'topical' ? `${s.author} lists ${formatVerse(verse)} under these subjects.` : `${s.author} cites ${formatVerse(verse)} in these articles.`}</p>
              <ul className="list">
                {list.map((c) => (
                  <li key={c.k}>
                    <button type="button" className="list-item btn ghost block" style={{ justifyContent: 'flex-start', textAlign: 'left', borderRadius: 0, height: 'auto', whiteSpace: 'normal' }} onClick={() => setOpen({ source: c.source, k: c.k })}>
                      <span className="stack tight grow">
                        <strong className="small">{c.h}</strong>
                        {c.line && <span className="small quiet">{c.line}</span>}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ))}
          {!groups.length && !data.words.length && <p className="quiet">The Bible dictionaries and topical indexes do not cite {formatVerse(verse)}.</p>}
          <p className="small"><Link to="/dictionary">Look up any word in the Bible dictionaries</Link></p>
        </>
      )}
    </div>
  );
}
