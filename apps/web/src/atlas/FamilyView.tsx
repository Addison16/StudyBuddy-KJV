import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { ArrowDown, ArrowRight, UsersRound } from 'lucide-react';
import { formatVerse } from '@sb/shared';
import { byName, personById, peopleNamed, lives, flood, lifeEnd, overlap, matthew, luke } from './family';
import { PassageLink, Source } from './Links';
import { bySa, theo } from './chronology';
import FloodStudy from './FloodStudy';

const family = '/timeline?view=family';
const tabs = [['tree', 'Find family'], ['life', 'Lifespans'], ['population', 'Population'], ['luke', 'Luke 3'], ['matthew', 'Matthew 1']] as const;
const toPerson = (id: number) => family + '&person=' + id;

function Tree() {
  const [params, setParams] = useSearchParams();
  const p = personById.get(Number(params.get('person'))) ?? personById.get(78)!;
  const q = params.get('name') ?? '';
  const [count, setCount] = useState(10);
  const result = q.trim() ? peopleNamed(q) : [];
  function relatives(label: string, ids: number[]) {
    if (!ids.length) return null;
    return <div className="kin"><h3>{label}</h3><div>{ids.map(id => {
      const row = personById.get(id)!;
      return <Link key={id} to={toPerson(id)}>{row.title}<ArrowRight size={14} aria-hidden /></Link>;
    })}</div></div>;
  }
  return <>
    <label className="block-label" htmlFor="atlas-name">Find a person</label>
    <input id="atlas-name" className="input" type="search" value={q} placeholder="Try Jacob, Ruth or David" onChange={e => {
      const next = new URLSearchParams(params);
      if (e.target.value) next.set('name', e.target.value); else next.delete('name');
      setParams(next, { replace: true });
      setCount(10);
    }}/>
    {q.trim() ? <div className="kin-search">
      <p className="small" role="status">{result.length ? `${result.length} matches` : 'No match. Try a shorter spelling.'}</p>
      {result.slice(0, count).map(r => <Link key={r.id} className="row between" to={toPerson(r.id)}>
        <strong>{r.title}</strong><span className="tiny quiet">{formatVerse(r.refs[0])}</span></Link>)}
      {result.length > count && <button className="btn" onClick={() => setCount(count + 20)}>Show more people</button>}
      <Link className="btn ghost" to={toPerson(p.id)}>Close search</Link>
    </div> : <>
      <div className="kin-shortcuts">{[78,2210,58,682,2108,994,1938,905].map(id =>
        <Link key={id} aria-current={id === p.id ? 'true' : undefined} to={toPerson(id)}>{personById.get(id)!.title.split(' ')[0]}</Link>)}</div>
      <section className="family-tree" aria-label="Family connections">
        {relatives(p.id === 905 ? 'Mary and Joseph' : 'Parents', [...p.fathers, ...p.mothers])}
        <div className="kin-root" aria-live="polite">
          <UsersRound size={21} aria-hidden />
          <h2>{p.title}</h2>
          {p.aliases && !p.title.includes(p.aliases) && <p>{p.aliases.split(',').join(' · ')}</p>}
          <div className="family-refs">{p.refs.map(v => <PassageLink key={v} reference={formatVerse(v)} />)}</div>
        </div>
        {relatives('Spouses and partners', p.partners)}
        {relatives('Children', p.children)}
        {!(p.partners.length + p.children.length + p.fathers.length + p.mothers.length) &&
          <p className="small quiet">No family links are indexed for this person. Read the passages above for context.</p>}
      </section>
      {[905,1715,1938].includes(p.id) && <p className="small">Matthew identifies Mary as Jesus’ mother and Joseph as her husband. Luke qualifies Joseph’s place in the line with “as was supposed.” <PassageLink reference="Matthew 1:16-18" /> · <PassageLink reference="Luke 3:23" /></p>}
      <p className="small quiet">Choose a relative to follow that branch. Use Back to retrace it. The links open sample passages about the selected person. Some relationships are inferred or missing.</p>
    </>}
    <p className="tiny quiet">{byName.length.toLocaleString()} people · Adapted from <Source href={theo}>Robert Rouse’s Theographic</Source> · <Source href={bySa}>CC BY-SA 4.0</Source></p>
  </>;
}

function Lifetimes() {
  const [params, setParams] = useSearchParams();
  const selected = lives.find(p => p.name === params.get('with'));
  function choose(name: string) {
    const next = new URLSearchParams(params);
    if (name && selected?.name !== name) next.set('with', name); else next.delete('with');
    setParams(next, { replace: true });
  }
  return <div className="life-chart">
    <h2>Who lived at the same time?</h2>
    <p className="small quiet">Years elapsed from Adam. Tap a name to compare lifetimes. The gold line marks the Flood.</p>
    <select className="select" aria-label="Compare a lifetime" value={selected?.name ?? ''} onChange={e => choose(e.target.value)}>
      <option value="">All lifetimes</option>
      {lives.map(p => <option key={p.name}>{p.name}</option>)}
    </select>
    <div className="life-key tiny" role="status">{selected
      ? `${selected.name} · ${lives.filter(p => p !== selected && overlap(selected, p)).length} other lifetimes overlap. Select again to reset.`
      : 'Adam · year 0  /  Flood · year 1,656  /  Joseph · year 2,369'}</div>
    {lives.map(p => {
      const years = selected && overlap(selected, p);
      return <div key={p.name} className={'life-row' + (selected === p ? ' active' : '')}>
        <button type="button" aria-pressed={p === selected} onClick={() => choose(p.name)}>
          <span>{p.name}</span>
          <span className="life-axis" aria-hidden>
            <i style={{ left: p.start / lifeEnd * 100 + '%', width: p.years / lifeEnd * 100 + '%', opacity: selected && selected !== p ? .25 : 1 }} />
            {!!years && p !== selected && <i style={{ left: Math.max(selected!.start, p.start) / lifeEnd * 100 + '%', width: years / lifeEnd * 100 + '%' }} />}
            <b style={{ left: flood / lifeEnd * 100 + '%' }} />
          </span>
          <span>{selected && selected !== p ? (years ? `${years} yr overlap` : 'No overlap') : `${p.start}–${p.start + p.years}`}</span>
        </button>
        <PassageLink reference={p.ref} />
      </div>;
    })}
    <details className="history-details"><summary>How the lifetimes are calculated</summary>
      <p>Genesis 5 and 11 give ages at fatherhood. Enoch’s bar ends when he was taken. The Flood begins in Noah’s six hundredth year. Shem is 100 two years after the Flood. <PassageLink reference="Genesis 7:6" /> · <PassageLink reference="Genesis 11:10" /></p>
      <p>This reading places Abram’s departure at age 75 after Terah’s death at 205, giving 130 for Terah’s age at Abram’s birth. Genesis 11:26 lists three sons without specifying their birth order. <PassageLink reference="Genesis 12:4" /> · <PassageLink reference="Acts 7:4" /></p>
      <p>Isaac and Jacob follow their fathers by 100 and 60 years. Joseph was about 39 when Jacob was 130, based on seven years of plenty and two of famine. The chart uses whole years. Overlap alone cannot establish that two people met. <PassageLink reference="Genesis 21:5" /> · <PassageLink reference="Genesis 25:26" /> · <PassageLink reference="Genesis 41:46" /> · <PassageLink reference="Genesis 45:6" /> · <PassageLink reference="Genesis 47:9" /></p>
    </details>
  </div>;
}

function Line({ isLuke }: { isLuke: boolean }) {
  const names = isLuke ? luke : matthew;
  return <>
    <h2>{isLuke ? 'Adam to Jesus' : 'Abraham to Jesus'}</h2>
    <p className="small quiet">{isLuke
      ? 'Luke traces back through Nathan to David, then to Adam and finally God. Read the human names below in the opposite direction.'
      : 'Matthew traces the line through Solomon. He calls Joseph the husband of Mary, of whom Jesus was born. The list follows the names Matthew includes.'}</p>
    <p className="small">Both accounts reach David. From there, their lines differ. Compare <PassageLink reference="Luke 3:31" /> and <PassageLink reference="Matthew 1:6" />. Each keeps the spellings in that KJV passage.</p>
    <ol className="lineage">{names.map(({ name, ref }, i) =>
      <li key={i} className={['Adam','Abraham','David','Nathan','Solomon','Jesus'].includes(name) ? 'marked' : ''}>
        <span aria-hidden>{i + 1}</span><strong>{name}</strong><PassageLink reference={ref} />{i + 1 < names.length && <ArrowDown size={14} aria-hidden />}
      </li>)}</ol>
  </>;
}

export default function Family() {
  const [params] = useSearchParams();
  const tab = tabs.find(([key]) => key === params.get('line'))?.[0] ?? 'tree';
  return <section className="family-space">
    <nav className="history-tabs" aria-label="Family views">{tabs.map(([key, name]) => <Link to={family + '&line=' + key}
      key={key} aria-current={tab === key ? 'page' : undefined}>{name}</Link>)}</nav>
    {tab === 'tree' ? <Tree /> : tab === 'life' ? <Lifetimes /> : tab === 'population' ? <FloodStudy /> : <Line isLuke={tab === 'luke'} />}
  </section>;
}
