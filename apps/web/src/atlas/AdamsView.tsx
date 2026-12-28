import { useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { ChevronRight, Search, X } from 'lucide-react';
import { greatWall, plateSource } from '../lib/adamsRecord';
import AdamsPlate from './AdamsPlate';
import AdamsOffline from './AdamsOffline';
import { guide } from './adams-guide';
import { locate, searchChart, type Target } from './adams';
import { PassageLink, Source } from './Links';
import '../styles/adams.css';

const groups = [...new Set(guide.map(g => g.group))];
const shortcuts = [['adam', 'Creation'], ['babel', 'Babel'], ['wall', 'Great Wall'], ['bethlehem', 'Bethlehem'], ['presidents', 'Presidents']];
const perPage = 5;
export default function AdamsView() {
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState(params.get('q') ?? '');
  const [page, setPage] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const spot = params.get('spot') || 'adam';
  const target = useMemo(() => locate(spot) ?? guide[0], [spot]);
  const matches = useMemo(() => searchChart(q), [q]);
  const index = guide.findIndex(g => g.id === target.id);
  const after = index < 0 ? guide.findIndex(g => g.x > target.x) : index + 1;
  const next = index < 0 && after < 0 ? guide.length : after;

  function search(value: string) { setQ(value); setPage(0); }
  function jump(place: Target) {
    input.current?.blur();
    search('');
    setParams({ view: 'adams', spot: place.id }, { replace: true });
  }

  return <div className="adams-reader">
    <form role="search" className="adams-search" onSubmit={e => { e.preventDefault(); if (matches.length) jump(matches[page*perPage]); }}>
      <label><Search size={18} aria-hidden />
        <input ref={input} type="search" aria-label="Search Adams’ chart" autoComplete="off"
          placeholder="Name, place or year, e.g. 220 BC" value={q} onChange={e => search(e.target.value)} />
      </label>
      {q && <button type="button" className="btn ghost" aria-label="Clear chart search" onClick={() => { search(''); input.current?.focus(); }}><X /></button>}
    </form>
    {q.trim() ? <div className="adams-results">
      <div className="row between wrap">
        <span role="status" className="small">{matches.length ? matches.length + (matches.length === 1 ? ' location' : ' locations') : 'No match. Try one printed word or a year from 4004 BC to AD 1881.'}</span>
        <div className="row">
          {page > 0 && <button className="btn ghost small" onClick={() => setPage(page-1)}>Previous</button>}
          {(page+1)*perPage < matches.length && <button className="btn ghost small" onClick={() => setPage(page+1)}>More</button>}
        </div>
      </div>
      {matches.slice(page*perPage, (page+1)*perPage).map((place, i) => <button key={place.id} onClick={() => jump(place)}>
        <span><strong>{place.title}</strong><small>{place.group}{place.id.startsWith('word-') ? ' · ' + (page*perPage+i+1) : ''}</small></span>
        <ChevronRight size={18} aria-hidden />
      </button>)}
    </div> : <div className="adams-picks" role="group" aria-label="Featured chart locations">
      {shortcuts.map(([id,label]) => <button key={id} aria-pressed={target.id === id} onClick={() => jump(locate(id)!)}>{label}</button>)}
    </div>}

    <select className="select adams-select" aria-label="Choose a chart stop" value={target.id}
      onChange={e => jump(locate(e.target.value)!)}>
      {index < 0 && <option value={target.id}>{target.title}</option>}
      {groups.map(group => <optgroup key={group} label={group}>
        {guide.filter(g => g.group === group).map(g => <option key={g.id} value={g.id}>{g.title}</option>)}
      </optgroup>)}
    </select>
    <AdamsPlate target={target} previous={guide[index < 0 ? next-1 : index-1]} next={guide[next]} jump={jump} />
    <p className="adams-hint tiny quiet">Drag to pan. Pinch, scroll or use + and − to zoom. Slide along the strip to move across the chart.</p>
    <section className="adams-context" aria-live="polite">
      <span className="eyebrow">{target.group}</span>
      <h2>{target.title}</h2>
      {target.reference && <PassageLink reference={target.reference} />}
      {target.id === 'wall' && <>
        <p>{greatWall.detail}</p>
        <div className="row wrap">
          <Link to="/timeline?q=Great%20Wall%20of%20China">About 220 BC on the timeline</Link>
          <Source href={greatWall.href}>{greatWall.source}</Source>
        </div>
      </>}
      {target.id === 'plan' && <p>Follow the heavy black line across the center. Read above and below each century to compare what Adams placed together.</p>}
      {target.id === 'adam' && <p>Trace the family lines above the central scale. Follow Adam’s line to see which generations overlap.</p>}
      {target.id === 'bethlehem' && <p><Link to="/answers/star-of-bethlehem">Study the Star of Bethlehem in Matthew 2</Link></p>}
    </section>
    <AdamsOffline />
    <div className="adams-source small quiet">
      <p>In 1881, Sebastian C. Adams placed Bible history and world events on one sheet. The full print runs from 4004 BC to AD 1881. Its dating, spellings and historical views belong to that edition. Study Buddy keeps Ussher’s dates separate.</p>
      <p>Browse {guide.length} guided locations, enter a year, or search one printed word. Automatic text recognition misses some small labels and can misread others. Check the image for exact wording.</p>
      <div className="row wrap">
        <button className="btn small" onClick={() => { jump(locate('plan')!); window.scrollTo(0,0); }}>Adams’ reading guide</button>
        <Source href={plateSource}>David Rumsey Map Collection · Wikimedia Commons</Source>
      </div>
    </div>
  </div>;
}
