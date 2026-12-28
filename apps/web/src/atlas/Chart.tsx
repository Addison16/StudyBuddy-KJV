import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router';
import { ChevronLeft, ChevronRight, Minus, Plus, BookOpen, ScrollText, Landmark, Globe2, UsersRound } from 'lucide-react';
import { fmtYear, type TimelineEvent } from '@sb/shared';
import { useBible, verseTextOf } from '../lib/library';
import { documents, historyEvents, patriarchs, type HistoryItem } from '../lib/history';
import { axis, civil, extent, firstYear, kingdoms, periods } from './chronology';
import { AnswerLink, ChartLink, PassageLink, Source } from './Links';

type Pin = {
  id: string; year: number; title: string; date: string; lane: 'Bible' | 'World' | 'Records' | 'Kingdoms' | 'Lifespan';
  kind?: string; method?: string; alternate?: HistoryItem['alternate']; answerId?: string; adams?: HistoryItem['adams'];
  ref?: string; verse?: number; detail?: string; source?: string; href?: string;
};
const scales = [.23, .46, .92, 1.84, 3.68, 7.36];
const tracks = ['Bible','World','Records'] as const;
const symbols = { Bible: BookOpen, World: Globe2, Records: ScrollText, Kingdoms: Landmark, Lifespan: UsersRound };
const position = (y: number) => axis(y) - axis(firstYear);
const chips = [['Creation', -4004], ['Flood', -2349], ['Exodus', -1491], ['David', -1063], ['Exile', -588], ['Jesus', -5], ['KJV', 1611]] as const;

// Put a few Genesis lives in the early, otherwise empty part of the chart.
// Keep the full 23-person comparison on its own elapsed-year scale.
const lifespans = patriarchs.filter(p => ['Adam', 'Seth', 'Methuselah', 'Noah'].includes(p.name)).map(p => ({
  id: 'life-' + p.name, lane: 'Lifespan' as const, year: firstYear + p.start, end: firstYear + p.start + p.years,
  title: p.name, ref: p.ref, date: `${p.years} years`,
  detail: `Years ${p.start}–${p.start + p.years} from Adam. This bar uses the ages in Genesis with 4004 BC as the starting point.`,
}));

function makePins(events: TimelineEvent[], today: Date): Pin[] {
  const list: Pin[] = events.map(e => ({ ...e, verse: e.v, lane: 'Bible', id: 'v' + e.v, date: fmtYear(e.year) + ' · Ussher' }));
  function add(rows: HistoryItem[], lane: Pin['lane']) {
    rows.forEach((e, i) => list.push({ ...e, lane, id: lane + i }));
  }
  add(historyEvents, 'World');
  add(documents, 'Records');
  add(kingdoms, 'Kingdoms');
  list.push(...lifespans);
  list.push({ id: 'now', lane: 'World', year: today.getFullYear(), title: 'Today',
    date: today.toLocaleDateString(undefined, { dateStyle: 'long' }),
    detail: `${extent(today.getFullYear()).toLocaleString()} calendar years from 4004 BC in Ussher’s traditional chronology. There is no year zero.` });
  return list.sort((a, b) => a.year - b.year);
}

// Keep adjacent periods on different rows only where they overlap. Short bars
// stay selectable with the event picker even when the chart is zoomed out.
const ends: number[] = [];
const bands = [...lifespans, ...periods.map(([year, end, title], i) => ({
  year, end, title, date: kingdoms[i].date, id: 'Kingdoms' + i,
}))].sort((a,b) => a.year - b.year).map(b => {
  const { year, end } = b;
  let row = ends.findIndex(y => y <= year);
  if (row === -1) row = ends.length;
  ends[row] = end;
  return { ...b, row };
});

function group(pins: Pin[], px: number) {
  const groups: Pin[][] = [];
  for (const pin of pins) {
    const last = groups.at(-1);
    if (last && (axis(pin.year) - axis(last[0].year)) * px < 116) last.push(pin);
    else groups.push([pin]);
  }
  return groups;
}

export default function Chart({ events, today, focus }: { events: TimelineEvent[]; today: Date; focus: number }) {
  const { bible } = useBible();
  const year = today.getFullYear();
  const max = extent(year);
  const pins = useMemo(() => makePins(events, today), [events, today]);
  const rail = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const saved = useRef(window.history.state?.atlas as { key: string; zoom: number; center: number } | undefined).current;
  const [zoom, setZoom] = useState(saved?.zoom ?? 2);
  const scale = scales[zoom];
  const initial = events.find(e => e.v === focus) ?? events.find(e => e.year === 33) ?? events[0];
  const [key, setKey] = useState(saved?.key ?? 'v' + initial.v);
  const index = Math.max(0, pins.findIndex(p => p.id === key));
  const pin = pins[index];
  const active = useRef(pin);
  active.current = pin;
  const [center, setCenter] = useState(saved?.center ?? position(pin.year));
  const target = useRef(center);
  const scrollGoal = useRef<number | null>(null);
  const drag = useRef<{ x: number; left: number; dragged: boolean } | null>(null);
  const scroll = (at: number) => {
    target.current = at;
    setCenter(at);
    const el = rail.current;
    if (el) {
      scrollGoal.current = at * scale;
      el.scrollLeft = at * scale;
    }
  };
  function choose(p: Pin) {
    setKey(p.id);
    scroll(position(p.year));
  }
  function nearest(at: number) {
    let chosen = active.current;
    for (const p of pins) {
      if (Math.abs(position(p.year) - at) < Math.abs(position(chosen.year) - at)) chosen = p;
    }
    if (at === 0) chosen = pins[0];
    if (at === max) chosen = pins[pins.length - 1];
    setKey(chosen.id);
  }
  useLayoutEffect(() => {
    const el = rail.current!;
    const resize = () => setWidth(el.clientWidth);
    const observer = new ResizeObserver(resize);
    observer.observe(el);
    resize();
    return () => observer.disconnect();
  }, []);
  useLayoutEffect(() => {
    scroll(target.current);
  }, [width, scale]);

  const ruler = [500, 250, 100, 50, 25, 10][zoom];
  const ticks: number[] = [];
  for (let i = -4000; i < year; i += ruler) {
    const value = i === 0 ? 1 : i;
    if (position(value) * scale > 60 && (max - position(value)) * scale > 60) ticks.push(value);
  }
  const rows = useMemo(() => tracks.map(lane => {
    const points = pins.filter(p => p.lane === lane);
    // Anchor a cluster on the event actually selected. Keep neighboring labels
    // clear of it even if the chosen event was at the far edge of its group.
    if (pin.lane !== lane) return group(points, scale);
    const offset = (p: Pin) => (axis(p.year) - axis(pin.year)) * scale;
    return [...group(points.filter(p => offset(p) <= -116), scale),
      points.filter(p => Math.abs(offset(p)) < 116), ...group(points.filter(p => offset(p) >= 116), scale)];
  }), [pins, scale, pin]);
  const groupPins = rows.flat().find(g => g.some(p => p.id === pin.id)) ?? [];
  const Icon = symbols[pin.lane];
  const label = fmtYear(civil(axis(firstYear) + center));
  const left = (y: number) => width / 2 + position(y) * scale;
  return <section className="atlas" aria-label="Interactive history chart" onClickCapture={event => {
    // Keep the selected year and zoom with this history entry on passage visits.
    if ((event.target as Element).closest('a')) history.replaceState({ ...history.state, atlas: { key, zoom, center } }, '');
  }}>
    <div className="atlas-tools">
      <select className="select" aria-label="Choose a milestone" value={pin.id}
        onChange={e => choose(pins.find(p => p.id === e.target.value)!)}>
        {pins.map(p => <option key={p.id} value={p.id}>{p.lane === 'Records' ? p.date : fmtYear(p.year)} · {p.title}</option>)}
      </select>
      <button className="btn" aria-label="Zoom out" onClick={() => setZoom(zoom - 1)} disabled={!zoom}><Minus /></button>
      <button className="btn" aria-label="Zoom in" onClick={() => setZoom(zoom + 1)} disabled={zoom === scales.length - 1}><Plus /></button>
    </div>
    <div className="atlas-shortcuts">
      {chips.map(([text, y]) => <button key={text} onClick={() => choose(pins.find(p => p.year === y) ?? pins[0])}>{text}</button>)}
      <button onClick={() => choose(pins[pins.length - 1])}>Today</button>
    </div>
    <div className="atlas-window">
      <div className="atlas-rail" ref={rail} tabIndex={0} role="region" aria-label="Scroll through history. Left and right arrows step between milestones."
        onKeyDown={e => {
          if (e.target !== e.currentTarget || !['ArrowLeft','ArrowRight'].includes(e.key)) return;
          e.preventDefault();
          choose(pins[index + (e.key === 'ArrowRight' ? 1 : -1)] ?? pin);
        }}
        onScroll={e => {
          const x = e.currentTarget.scrollLeft;
          if (scrollGoal.current !== null && Math.abs(x - scrollGoal.current) < 1.1) return;
          scrollGoal.current = null;
          const at = Math.max(0, Math.min(max, Math.round(x / scale)));
          target.current = at;
          setCenter(at);
          nearest(at);
        }}
        onPointerDown={e => {
          drag.current = e.pointerType === 'mouse' && e.button === 0 ? { x: e.clientX, left: e.currentTarget.scrollLeft, dragged: false } : null;
        }}
        onPointerMove={e => {
          const d = drag.current;
          if (!d || !e.buttons) return;
          if (!d.dragged && Math.abs(d.x - e.clientX) > 5) {
            d.dragged = true;
            e.currentTarget.setPointerCapture(e.pointerId);
          }
          if (d.dragged) e.currentTarget.scrollLeft = d.left + d.x - e.clientX;
        }}
        onClickCapture={e => {
          if (drag.current?.dragged && e.detail) { e.stopPropagation(); e.preventDefault(); }
          drag.current = null;
        }}>
        <div className="atlas-paper" style={{width: width + max * scale, height: 190 + ends.length * 32}}>
          {[firstYear, ...ticks, year].map(y => <span className="atlas-tick" key={y} style={{left: left(y)}}>{Math.abs(position(y) - center) * scale > 82 && fmtYear(y)}</span>)}
          {rows.map((groups, i) => <div className={'atlas-track track-' + i} key={i} style={{top: 39 + i * 48}}>
            {groups.map(g => {
              const chosen = g.find(p => p.id === pin.id);
              const p = chosen ?? g[0];
              return <button key={g[0].id} type="button" aria-pressed={!!chosen} title={p.date + ' · ' + p.title}
                style={{left: left(p.year)}} onClick={() => choose(chosen && g.length > 1 ? g[(g.indexOf(chosen) + 1) % g.length] : p)}>
                <span>{p.title}</span>{g.length > 1 && <small>+{g.length - 1}</small>}
              </button>;
            })}
          </div>)}
          {bands.map((b, i) => {
            const span = Math.max(3, (axis(b.end) - axis(b.year)) * scale - 1);
            return <button key={b.id} className={'atlas-band tone-' + (i % 5)} aria-pressed={b.id === key}
              aria-label={b.title} title={b.title + ' · ' + b.date}
              style={{left:left(b.year), width:span, top:184 + b.row * 32}}
              onClick={() => choose(pins.find(p => p.id === b.id)!)}>
              {span > 40 && <span>{b.title}</span>}
            </button>;
          })}
        </div>
      </div>
      <span className="atlas-needle" aria-hidden><b>{label}</b></span>
    </div>
    <div className="atlas-navigator">
      <button className="btn" aria-label="Previous milestone" disabled={!index} onClick={() => choose(pins[index - 1])}><ChevronLeft /></button>
      <input type="range" min={0} max={max} value={center} aria-label="Move through history" aria-valuetext={label}
        onChange={e => { const x = Number(e.target.value); scroll(x); nearest(x); }} />
      <button className="btn" aria-label="Next milestone" disabled={index === pins.length - 1} onClick={() => choose(pins[index + 1])}><ChevronRight /></button>
    </div>
    <div className="atlas-key">{tracks.map((name,i) => <span key={name} className={'track-' + i}>{name}</span>)}<span>Lives &amp; kingdoms</span></div>
    <div className="atlas-detail" aria-live="polite" aria-atomic="true">
      <div className="lane-label"><Icon size={15} aria-hidden />{pin.kind ?? pin.lane} · {pin.date}{pin.lane === 'Records' && ' · ' + pin.method}</div>
      <h2>{pin.title}</h2>
      {pin.verse && bible && <p className="tl-text">{verseTextOf(bible, pin.verse)}</p>}
      {pin.detail && <p className="small">{pin.detail}</p>}
      <div className="row wrap">
        {pin.ref && <PassageLink reference={pin.ref} />}
        <ChartLink stop={pin.adams} year={pin.year} />
        {pin.answerId && <AnswerLink id={pin.answerId} />}
        {pin.lane === 'Lifespan' && <Link className="tl-ref" to={`/timeline?view=family&line=life&with=${pin.title}`}>Compare lifespans</Link>}
        {pin.alternate && <Source href={pin.alternate.href}>{pin.alternate.label}</Source>}
        {pin.href && pin.source && <Source href={pin.href}>{pin.source}</Source>}
      </div>
    </div>
    {groupPins.length > 1 && <details key={groupPins[0].id} className="atlas-group">
      <summary>{groupPins.length} nearby entries in this group</summary>
      {groupPins.map(p => <button key={p.id} aria-pressed={p.id === key} onClick={() => choose(p)}>{p.lane === 'Records' ? p.date : fmtYear(p.year)} · {p.title}</button>)}
    </details>}
  </section>;
}
