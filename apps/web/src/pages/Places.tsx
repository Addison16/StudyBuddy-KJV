// Places in the Bible: the study panel's Places tab (the places named in the chapter you are reading)
// and the big map page (/map), where any place can be found by name with every verse that names it.
import { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { MapPin, Search as SearchIcon } from 'lucide-react';
import { BOOK_BY_ID, findPlaces, formatVerse, placesInChapter, readerPath, vid, vVerse, type Book, type Place } from '@sb/shared';
import { PlaceMap } from '../components/PlaceMap';
import { Lines } from '../components/ui';
import { usePlaces } from '../lib/places';
import { useBible, verseTextOf } from '../lib/library';

const KIND: Record<string, string> = {
  settlement: 'town or city',
  region: 'land or region',
  'body of water': 'sea or lake',
  'natural area': 'place in the land',
  'people group': 'people',
  special: 'place',
  campsite: 'camp in the wilderness',
  'district in settlement': 'part of a city',
};
const kind = (p: Place) => KIND[p.t] ?? p.t;

function Unsure() {
  return <span className="tiny pm-unsure" title="Scholars are not agreed where this was. The map shows the likeliest spot.">place not certain</span>;
}

export function Credit() {
  return (
    <p className="tiny quiet mt">
      Places from <a href="https://www.openbible.info/geo/" target="_blank" rel="noreferrer">OpenBible.info</a> (CC BY 4.0), some coordinates
      from OpenStreetMap contributors. Coastlines and rivers from Natural Earth. A hollow pin means scholars are not agreed where the place was.
    </p>
  );
}

/** The study panel's Places tab. */
export function PlacesTab({ book, ch }: { book: Book; ch: number }) {
  const { places, failed } = usePlaces();
  const [sel, setSel] = useState<string | null>(null);
  const here = useMemo(() => (places ? placesInChapter(places, book.n, ch) : []), [places, book.n, ch]);
  if (failed) return <p className="quiet">The map needs a connection the first time it opens. After that it works offline.</p>;
  if (!places) return <Lines n={4} />;
  if (!here.length) return (
    <div>
      <p className="quiet">No places are named in {book.name} {ch}.</p>
      <Link className="btn small" to="/map"><MapPin aria-hidden /> Open the Bible map</Link>
    </div>
  );
  return (
    <div className="stack">
      <p className="small quiet">{here.length === 1 ? 'One place is' : `${here.length} places are`} named in {book.name} {ch}.</p>
      <PlaceMap outline={places.outline} places={here.map((h) => h.place)} selected={sel} onSelect={setSel} label={`Map of the places named in ${book.name} ${ch}`} className="in-panel" />
      <ul className="list place-list">
        {here.map(({ place, verses }) => (
          <li key={place.id} className={sel === place.id ? 'on' : ''}>
            <button className="place-name" onClick={() => setSel(place.id)} aria-pressed={sel === place.id}>
              <strong>{place.n}</strong> <span className="tiny quiet">{kind(place)}</span>
            </button>
            {!place.sure && <Unsure />}
            <span className="tiny place-verses">
              {verses.map((v, i) => (
                <span key={v}>{i ? ', ' : ''}<Link state={{ lookup: true, fromStudy: true }} to={readerPath(v)}>v. {vVerse(v)}</Link></span>
              ))}
              {' · '}
              <Link to={`/map?p=${place.id}`}>all {place.v.length} {place.v.length === 1 ? 'verse' : 'verses'}</Link>
            </span>
          </li>
        ))}
      </ul>
      <Link className="btn small ghost" to={`/map?b=${book.id}&c=${ch}`}><MapPin aria-hidden /> Open the big map</Link>
      <Credit />
    </div>
  );
}

/** The big map: a chapter's places, one place with all its verses, or the best known places. */
export default function MapPage() {
  const { places, failed } = usePlaces();
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const [q, setQ] = useState('');
  const book = BOOK_BY_ID[params.get('b') ?? ''];
  const ch = Number(params.get('c')) || 0;
  const pick = params.get('p');

  const shown = useMemo(() => {
    if (!places) return [];
    if (book && ch) return placesInChapter(places, book.n, ch).map((h) => h.place);
    const top = [...places.places].filter((p) => p.sure).sort((a, b) => b.v.length - a.v.length).slice(0, 40);
    const chosen = places.places.find((p) => p.id === pick);
    return chosen && !top.includes(chosen) ? [...top, chosen] : top;
  }, [places, book, ch, pick]);
  const chosen = places?.places.find((p) => p.id === pick) ?? null;
  const found = useMemo(() => (places && q.trim() ? findPlaces(places, q) : []), [places, q]);
  const select = (id: string) => setParams((p) => {
    const n = new URLSearchParams(p);
    n.set('p', id);
    return n;
  }, { replace: true });

  return (
    <div className="page map-page">
      <h1>Bible places</h1>
      {failed && <p className="quiet">The map needs a connection the first time it opens. After that it works offline.</p>}
      {!places && !failed && <Lines n={6} />}
      {places && (
        <>
          <p className="quiet">
            {book && ch ? <>The places named in <Link state={{ lookup: true, fromStudy: true }} to={readerPath(vid(book.n, ch, 1))}>{book.name} {ch}</Link>.</> : 'The places the Bible names most often. Find any other by name.'}
          </p>
          <div className="map-find">
            <SearchIcon aria-hidden size={18} />
            <input className="input" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a place, such as Bethel" aria-label="Find a place by name" />
          </div>
          {found.length > 0 && (
            <ul className="chips-row" aria-label="Places found">
              {found.map((p) => (
                <li key={p.id}>
                  <button className="chip" onClick={() => { setQ(''); setParams({ p: p.id }); }}>
                    {p.n}{p.alt ? ` (${p.alt})` : ''} <span className="quiet">· {p.v.length}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {q.trim() && !found.length && <p className="small quiet">No place by that name.</p>}
          <PlaceMap outline={places.outline} places={shown} selected={pick} onSelect={select} zoomIn label={book && ch ? `Map of the places named in ${book.name} ${ch}` : 'Map of the Bible lands'} className="big" />
          {chosen && <PlaceCard key={chosen.id} place={chosen} onClose={() => navigate(book && ch ? `/map?b=${book.id}&c=${ch}` : '/map', { replace: true })} />}
          {!chosen && (
            <ul className="chips-row" style={{ marginTop: 12 }} aria-label="Places on the map">
              {shown.map((p) => (
                <li key={p.id}><button className="chip" onClick={() => select(p.id)}>{p.n}</button></li>
              ))}
            </ul>
          )}
          <Credit />
        </>
      )}
    </div>
  );
}

function PlaceCard({ place, onClose }: { place: Place; onClose: () => void }) {
  const { bible: b } = useBible();
  const [all, setAll] = useState(false);
  const list = all ? place.v : place.v.slice(0, 12);
  return (
    <section className="card place-card mt" aria-label={place.n}>
      <div className="row between">
        <h2>{place.n}</h2>
        <button className="btn small ghost" onClick={onClose}>Close</button>
      </div>
      <p className="small quiet">
        A {kind(place)}{place.alt ? `, also written ${place.alt}` : ''}. Named in {place.v.length} {place.v.length === 1 ? 'verse' : 'verses'} of the KJV.
        {!place.sure && ' Scholars are not agreed where it was; the pin shows the likeliest spot.'}
      </p>
      <div className="verse-list">
        {list.map((v) => (
          <div key={v} className="item">
            <Link className="ref" state={{ lookup: true, fromStudy: true }} to={readerPath(v)}>{formatVerse(v)}</Link>
            {b && <div className="text">{verseTextOf(b, v)}</div>}
          </div>
        ))}
      </div>
      {place.v.length > list.length && (
        <button className="btn small ghost mt" onClick={() => setAll(true)}>Show all {place.v.length} verses</button>
      )}
    </section>
  );
}
