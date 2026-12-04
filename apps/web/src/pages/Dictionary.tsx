// The Bible dictionaries page: look up a word or name in Easton, Smith, Nave and Torrey, and read the article.
import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { DictArticleLoader } from '../components/Dictionary';
import { dictSearch, useAsync, useDictSources } from '../lib/dict';
import { BackLink, Lines, useDebounced, useTitle } from '../components/ui';

const articlePath = (source: string, k: string) => `/dictionary/${source}/${encodeURIComponent(k)}`;

export function Dictionary() {
  const { source, key } = useParams();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState(params.get('q') ?? '');
  const dq = useDebounced(q.trim(), 250);
  const sources = useDictSources();
  const results = useAsync(dq.length > 1 ? () => dictSearch(dq) : null, [dq]);
  useTitle(key ? decodeURIComponent(key) : 'Bible dictionaries');

  if (source && key) {
    return (
      <div className="page">
        <BackLink to={`/dictionary${params.get('q') ? `?q=${encodeURIComponent(params.get('q')!)}` : ''}`}>Bible dictionaries</BackLink>
        <DictArticleLoader source={source} k={decodeURIComponent(key)} onOpen={(s, k) => navigate(articlePath(s, k))} />
      </div>
    );
  }

  const name = (id: string) => sources?.find((s) => s.id === id);
  return (
    <div className="page">
      <h1>Bible dictionaries</h1>
      <p className="quiet">
        Look up a person, a place or a word in four classic works:{' '}
        {sources ? sources.map((s, i) => <span key={s.id}>{i ? (i === sources.length - 1 ? ' and ' : ', ') : ''}<cite>{s.name}</cite></span>) : '…'}.
      </p>
      <form onSubmit={(e) => { e.preventDefault(); setParams(q ? { q } : {}); }}>
        <input className="input" style={{ fontSize: 18, minHeight: 52 }} type="search" autoFocus placeholder="A name or word, like Bethlehem or grace" value={q} onChange={(e) => { setQ(e.target.value); setParams(e.target.value ? { q: e.target.value } : {}, { replace: true }); }} aria-label="Look up" />
      </form>
      {dq.length > 1 && !results.data && !results.error && <Lines n={5} />}
      {results.error && <p className="quiet">{results.error}</p>}
      {results.data && !results.data.length && <p className="quiet">None of the four works has an article called “{dq}”.</p>}
      {results.data && results.data.length > 0 && (
        <ul className="list mt" aria-live="polite">
          {results.data.map((r) => (
            <li key={`${r.source}:${r.k}`}>
              <Link className="list-item" style={{ display: 'block', height: 'auto', padding: '10px 4px' }} to={`${articlePath(r.source, r.k)}?q=${encodeURIComponent(dq)}`}>
                <strong>{r.h}</strong> <span className="small quiet">· {name(r.source)?.short ?? r.source}</span>
                <span className="small quiet" style={{ display: 'block' }}>{r.preview}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {sources && dq.length < 2 && (
        <div className="stack mt">
          {sources.map((s) => (
            <div key={s.id} className="note-box small">
              <strong>{s.name}</strong> by {s.author} ({s.work.replace(/^.*?, /, '')}). {s.description} {s.articles.toLocaleString()} {s.kind === 'topical' ? 'subjects' : 'articles'}.
            </div>
          ))}
          <p className="tiny quiet">All four are in the public domain. In the reader, tap a verse, then Study, then Topics, to see where these works cite it.</p>
        </div>
      )}
    </div>
  );
}
