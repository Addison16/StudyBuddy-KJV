import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router';
import { fmtYear } from '@sb/shared';
import { axis } from './chronology';
import { PassageLink, Source } from './Links';
import { annualGrowth, recordRate, recordsSource, recordSpan } from './worldPopulation';
import { censusSource, departure, maxYears, minYears, population, recentRate, target, ticks, world2025, worldSource, type Comparison, type Growth } from './population';
import '../styles/population.css';

const number = (n: number) => Math.round(n).toLocaleString('en-US');
const percent = (r: number) => (r * 100).toFixed(3) + '%';
const count = (n: number) => n >= 1e9 ? (n / 1e9).toFixed(2) + ' billion' :
  n >= 1e6 ? (n / 1e6).toFixed(2) + ' million' : number(n);

// Use each reader's local day, including a year rollover in an open tab.
function useToday() {
  const [today, setToday] = useState(() => new Date());
  useEffect(() => {
    let timer: number;
    function sync() {
      const now = new Date();
      setToday(now);
      const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
      clearTimeout(timer);
      timer = window.setTimeout(sync, midnight.getTime() - now.getTime() + 100);
    }
    sync();
    document.addEventListener('visibilitychange', sync);
    return () => { clearTimeout(timer); document.removeEventListener('visibilitychange', sync); };
  }, []);
  return today;
}

const left = 52, margin = 31;

function usePlot() {
  const ref = useRef<SVGSVGElement>(null);
  const [width, setWidth] = useState(680);
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      if (entry.contentRect.width > 0) setWidth(entry.contentRect.width);
    });
    observer.observe(ref.current!);
    return () => observer.disconnect();
  }, []);
  function fractionAt(clientX: number) {
    const offset = clientX - ref.current!.getBoundingClientRect().left;
    return Math.max(0, Math.min(1, (offset - left) / (width - margin - left)));
  }
  return { ref, width, fractionAt };
}

function WorldGrowth() {
  const { ref, width, fractionAt } = usePlot();
  const last = annualGrowth.length - 1;
  const [index, setIndex] = useState(0);
  const { year, people, previous, rate } = annualGrowth[index];
  const right = width - margin;
  const x = (i: number) => left + (right - left) * i / last;
  const y = (r: number) => 154 - 140 * r / .025;
  const inspect = (clientX: number) => setIndex(Math.round(fractionAt(clientX) * last));
  return <section className="pop-panel pop-records">
    <div className="pop-title"><h3>World growth · {recordSpan}</h3></div>
    <p className="small">The UN estimates world population from censuses, birth and death records, and surveys. This series starts in 1950. Projections begin in 2024 and are excluded.</p>
    <figure className="pop-graph">
      <svg ref={ref} viewBox={`0 0 ${width} 184`} role="img" aria-label="World population growth from one July to the next. Slide to inspect each year."
        onPointerDown={e => inspect(e.clientX)} onPointerMove={e => inspect(e.clientX)}>
        {[0, .005, .01, .015, .02, .025].map(r => <g key={r}>
          <line x1={left} x2={right} y1={y(r)} y2={y(r)} stroke="var(--line)" />
          <text x={left - 8} y={y(r) + 4} textAnchor="end">{r * 100}%</text>
        </g>)}
        {annualGrowth.map((p, i) => (i === 0 || i === last ||
          p.year % (width < 460 ? 20 : 10) === 0 && Math.min(x(i) - left, right - x(i)) >= 43) &&
          <text key={p.year} textAnchor="middle" x={x(i)} y={175}>{p.year}</text>)}
        <line x1={left} x2={right} y1={y(recordRate)} y2={y(recordRate)} stroke="var(--ok)" strokeDasharray="6 5" strokeWidth="2" />
        <polyline points={annualGrowth.map((p, i) => x(i) + ',' + y(p.rate)).join(' ')} stroke="var(--accent)" />
        <line x1={x(index)} x2={x(index)} y1={14} y2={154} stroke="var(--quiet)" />
        <circle cx={x(index)} cy={y(rate)} r="5" fill="var(--accent)" />
      </svg>
      <div className="pop-scrub">
        <input type="range" min={0} max={last} value={index} aria-label="Inspect annual world growth"
          aria-valuetext={`July ${year - 1} to July ${year}, ${number(previous)} to ${number(people)} people, ${percent(rate)} growth`}
          onChange={e => setIndex(+e.target.value)} />
      </div>
      <figcaption>
        <div><strong>{year - 1} → {year}</strong><span>{count(previous)} → {count(people)}</span></div>
        <div><span className="pop-key">July to July</span><strong>{percent(rate)}</strong></div>
        <div><span className="pop-key alt">Compound average</span><strong>{percent(recordRate)}</strong></div>
      </figcaption>
    </figure>
    <Source href={recordsSource}>UN World Population Prospects 2024</Source>
    <p className="small">The Flood comparison below asks what would happen if the {recordSpan} average held every year.</p>
  </section>;
}

function curves(model: Growth, width: number, log: boolean) {
  const { start, years, steady, compare, reach, mode, intervals } = model;
  const right = width - margin, top = 28, bottom = 223;
  const x = (elapsed: number) => left + (right - left) * elapsed / years;
  const y = (value: number) => bottom - (bottom - top) *
    (log ? Math.log(value / start) / Math.log(target / start) : value / target);
  function path(value: (t: number) => number, end: number, anchors: number[] = []) {
    const times = Array.from({ length: 321 }, (_, i) => i * end / 320);
    return times.concat(anchors).sort((a, b) => a - b)
      .map(t => x(t).toFixed(2) + ',' + y(value(t)).toFixed(2)).join(' ');
  }
  const otherEnd = Math.min(years, reach);
  const levels: [number, string][] = log
    ? [[start, String(start)], [1000, '1K'], [1e5, '100K'], [1e7, '10M'], [1e9, '1B'], [target, '8.30B']]
    : [[0, '0'], [2e9, '2B'], [4e9, '4B'], [6e9, '6B'], [target, '8.30B']];
  return { x, y, right, top, bottom, levels, dates: ticks(model, right - left),
    solid: path(steady, years), dashed: path(compare, otherEnd, mode === 'history' ? intervals.map(p => p.elapsed) : []) };
}

function Graph({ model, date, log }: { model: Growth; date: string; log: boolean }) {
  const { ref, width, fractionAt } = usePlot();
  const [fraction, setFraction] = useState(.5);
  const { yearAt, years, steady, compare, mode, reach, intervals } = model;
  const { x, y, right, top, bottom, levels, dates, solid, dashed } = useMemo(() => curves(model, width, log), [model, width, log]);
  const pos = Math.round(fraction * years);
  const when = pos === years ? date : fmtYear(yearAt(pos));
  const elapsed = pos === 0 ? 'Start' : number(pos) + (pos === 1 ? ' year elapsed' : ' years elapsed');
  const label = { history: 'By era', custom: 'Your rate', recent: '2025–26 pace', records: recordSpan + ' avg.' }[mode];
  const other = pos > reach ? 'Target reached' : count(compare(pos));
  const inspect = (clientX: number) => setFraction(fractionAt(clientX));
  return <figure className="pop-graph">
    <svg ref={ref} viewBox={`0 0 ${width} 255`} role="img" aria-label={`Population from ${fmtYear(yearAt(0))} to ${date}. Use the slider below to compare both paths.`}
      onPointerDown={e => inspect(e.clientX)} onPointerMove={e => inspect(e.clientX)}>
      {levels.map(([n, text]) => <g key={n}>
        <line x1={left} x2={right} y1={y(n)} y2={y(n)} stroke="var(--line)" />
        <text x={left - 8} y={y(n) + 4} textAnchor="end">{text}</text>
      </g>)}
      {dates.map(d => <text key={d.year} textAnchor="middle" x={x(d.elapsed)} y={bottom + 21}>{fmtYear(d.year)}</text>)}
      <polyline points={solid} stroke="var(--accent)" />
      <polyline points={dashed} stroke="var(--ok)" strokeDasharray="6 6" />
      {mode === 'history' && intervals.slice(0, -1).map(p =>
        <circle key={p.year} cx={x(p.elapsed)} cy={y(p.value)} r="4" fill="var(--ok)" />)}
      <text x={right} y={top - 11} textAnchor="end" className="pop-a">Today</text>
      {reach < years && right - x(reach) > 84 && <g className="pop-b">
        <text x={x(reach)} y={top - 11} textAnchor="middle">≈ {fmtYear(yearAt(reach))}</text>
        <circle cx={x(reach)} cy={top} r="4" />
      </g>}
      <line x1={x(pos)} x2={x(pos)} y1={top} y2={bottom} stroke="var(--quiet)" />
      <circle cx={x(pos)} cy={y(steady(pos))} r="5" fill="var(--accent)" />
      {pos <= reach && <circle cx={x(pos)} cy={y(compare(pos))} r="5" fill="var(--ok)" />}
    </svg>
    <div className="pop-scrub">
      <input type="range" min={0} max={years} value={pos} aria-label="Inspect a year" onChange={e => setFraction(+e.target.value / years)}
        aria-valuetext={`${when}, ${elapsed}. Steady growth ${count(steady(pos))}. ${label} ${other}.`} />
    </div>
    <figcaption>
      <div><strong>{when}</strong><span>{elapsed}</span></div>
      <div><span className="pop-key">Steady growth</span><strong>{count(steady(pos))}</strong></div>
      <div><span className="pop-key alt">{label}</span><strong>{other}</strong></div>
    </figcaption>
    <p className="small quiet">{log ? 'Equal vertical steps show equal multiples.' : 'Equal vertical steps show equal numbers of people.'} Each path stops at the target or today. Slide to inspect a year.</p>
  </figure>;
}

export default function FloodStudy() {
  const today = useToday();
  const end = today.getFullYear();
  const date = today.toLocaleDateString(undefined, { dateStyle: 'long' });
  const [start, setStart] = useState<6 | 8>(6);
  const [duration, setDuration] = useState<number | 'ussher'>(4500);
  const [mode, setMode] = useState<Comparison>('recent');
  const [bps, setBps] = useState(60);
  const [log, setLog] = useState(true);
  const years = duration === 'ussher' ? axis(end) - axis(departure) : duration;
  const model = useMemo(() => population(start, years, end, mode, bps / 10000), [start, years, end, mode, bps]);
  const { required, reach, yearAt, rate, doubling } = model;
  const reference = mode === 'records' ? recordRate : recentRate;
  const comparison = required < reference ? 'below' : required > reference ? 'above' : 'equal to';

  return <article className="pop-study">
    <h2>Three families after the Flood</h2>
    <p>Genesis traces the nations to Shem, Ham and Japheth. How fast would their families have to grow to reach the UN’s July 2026 projection of {count(target)} people?</p>
    <div className="pop-controls">
      <label>Starting group
        <select className="select" value={start} onChange={e => setStart(e.target.value === '6' ? 6 : 8)}>
          <option value="6">6 · Three couples</option>
          <option value="8">8 · Include Noah and his wife</option>
        </select>
      </label>
      <label>Compare with
        <select className="select" value={mode} onChange={e => setMode(e.target.value as Comparison)}>
          <option value="recent">UN growth, 2025–26</option>
          <option value="records">UN annual data, {recordSpan}</option>
          <option value="history">Historical estimates</option>
          <option value="custom">Choose a growth rate</option>
        </select>
      </label>
      {mode === 'custom' && <label className="pop-wide">Annual net growth · {(bps / 100).toFixed(2)}%
        <input type="range" min="0" max="150" value={bps} aria-valuetext={percent(rate)} onChange={e => setBps(+e.target.value)} />
      </label>}
    </div>
    {mode === 'records' && <WorldGrowth />}
    <div className="pop-years">
      <label htmlFor="pop-span">{number(years)} years</label>
      <button className="btn small" aria-pressed={duration === 4500} onClick={() => setDuration(4500)}>4,500 years</button>
      <button className="btn small" aria-pressed={duration === 'ussher'} onClick={() => setDuration('ussher')}>Ussher · 2348 BC</button>
    </div>
    <input id="pop-span" aria-label="Years of growth" type="range" min={minYears} max={maxYears} value={years}
      onChange={e => setDuration(+e.target.value)} />
    <div className="pop-panel">
      <div className="pop-title">
        <h3>c. {fmtYear(yearAt(0))} → {date}</h3>
        <select className="select" aria-label="Population scale" value={log ? 'log' : 'linear'} onChange={e => setLog(e.target.value === 'log')}>
          <option value="log">Log scale</option>
          <option value="linear">Linear scale</option>
        </select>
      </div>
      <div className="pop-totals">
        <div>Required per year<strong>{percent(required)}</strong></div>
        <div>UN {mode === 'records' ? recordSpan : '2025–26'}<strong>{percent(reference)}</strong></div>
        <div>Doubling time<strong>{doubling.toFixed(1)} years</strong></div>
      </div>
      <Graph model={model} date={date} log={log} />
    </div>
    <p role="status">Starting with {start} people, the required average is <strong>{comparison} the UN {mode === 'records' ? recordSpan + ' average' : '2025–26 rate'}</strong>.{' '}
      {mode === 'history' ? 'The dashed path changes pace at each historical estimate.' :
        rate === 0 ? 'With no net growth the population stays at ' + start + '.' :
        <>At {percent(rate)} each year the same target would take about {number(reach)} years{reach <= years && <> (around {fmtYear(yearAt(reach))})</>}.</>}
    </p>
    <p className="small quiet">This exercise tests the arithmetic of a proposed timeline. Many growth histories can reach the same total. The total alone cannot establish the date of the Flood or how many people lived then.</p>
    <details className="history-details">
      <summary>Why start with six or eight?</summary>
      <p><PassageLink reference="Genesis 7:13" /> names Noah, his wife, their three sons and the sons’ wives. <PassageLink reference="1 Peter 3:20" /> counts eight people saved.</p>
      <p>Read God’s blessing in <PassageLink reference="Genesis 9:1" />. Then follow the three sons and their descendants in <PassageLink reference="Genesis 9:18-19" />, <PassageLink reference="Genesis 10:1" /> and <PassageLink reference="Genesis 10:32" />. Six counts the three couples. Eight includes Noah and his wife.</p>
      <p>The 4,500-year example counts back from today. The Ussher setting uses the traditional date for leaving the ark in <PassageLink reference="Genesis 8:18" />, a year after the Flood began. There is no year zero between 1 BC and AD 1.</p>
      <p><Link to="/studies/genesis">Study Genesis</Link></p>
    </details>
    <details className="history-details">
      <summary>Work out the annual rate</summary>
      <p>Divide the target by the starting count. Raise that ratio to the power of 1 divided by {number(years)}. Subtract one and multiply by 100 for a percentage.</p>
      <p className="pop-equation">[({number(target)} ÷ {start})<sup>1/{number(years)}</sup> − 1] × 100 ≈ {percent(required)}</p>
      <p>Net growth counts births after subtracting deaths. With steady growth, every 30 years the population would multiply by {Math.exp(30 * Math.log1p(required)).toFixed(3)}. A constant average leaves out differences in age, fertility, disease and survival across generations.</p>
      <p>The target is the UN’s projection for July 1, 2026. The 2025–26 comparison divides {number(target)} by the July 1, 2025 projection of {number(world2025)} and subtracts one. Today’s date follows your device. Both reference totals stay fixed.</p>
      {mode === 'records' && <p>For {recordSpan}, the same compound formula uses {number(annualGrowth[0].previous)} people in July 1950 and {number(annualGrowth.at(-1)!.people)} in July 2023, across {annualGrowth.length} years. Each point on the world growth chart shows the change from the previous July divided by that July’s population.</p>}
      <p><Source href={worldSource}>UN World Population Prospects 2024</Source></p>
    </details>
    <details className="history-details" open={mode === 'history' || undefined}>
      <summary>How does steady growth fit historical estimates?</summary>
      <p>Compare the steady path with the published ranges below. Choose <strong>Historical estimates</strong> above to join their midpoints. The last column gives the annual growth needed from the previous row, beginning with {start} people.</p>
      <table>
        <thead><tr><th>Year</th><th>Steady path</th><th>Estimates in millions</th><th>Rate</th></tr></thead>
        <tbody>{model.intervals.map(p => <tr key={p.year}>
          <th scope="row">{fmtYear(p.year)}</th>
          <td>{count(model.steady(p.elapsed))}</td>
          <td>{p.year === end ? 'Target' : number(p.low) + '–' + number(p.high)}</td>
          <td>{percent(Math.expm1(p.pace))}</td>
        </tr>)}</tbody>
      </table>
      <p>The steady path gives about {count(model.steady(model.intervals[0].elapsed))} people in AD 1. Estimates range from 170 to 400 million. Matching the endpoint can hide a large difference along the way. The midpoints illustrate one possible calculation.</p>
      <p><Source href={censusSource}>U.S. Census Bureau historical estimates</Source></p>
    </details>
  </article>;
}
