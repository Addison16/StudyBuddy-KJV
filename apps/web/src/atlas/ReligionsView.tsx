import { useLayoutEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigationType, useSearchParams } from 'react-router';
import { ChevronRight } from 'lucide-react';
import { PassageLink, Source } from './Links';
import { dateOf, findChurches } from './churchHistory';
import {
  faithSources, findMilestones, groups, questions, traditions,
  type FaithSource, type StudyGroup, type Tradition,
} from './religions';
import '../styles/religions.css';

const home = '/timeline?view=religions';
const profile = (id: string) => home + '&faith=' + id;
const compare = (id: string) => home + '&mode=compare&topic=' + id;
const landmarks = new Set(['apostles', 'nicaea', 'thessalonica', 'chalcedon', 'schism', 'reformation', 'kjv', 'witnesses']);

function Sources({ ids }: { ids: FaithSource[] }) {
  return <div className="faith-sources">
    {[...new Set(ids)].map(id => <Source key={id} href={faithSources[id][1]}>{faithSources[id][0]}</Source>)}
  </div>;
}

function Topics({ group, current }: { group: StudyGroup; current?: string }) {
  return <div className="faith-topics">{group.questions.map(item =>
    <Link to={compare(item.id)} key={item.id} aria-current={current === item.id ? 'page' : undefined}>
      {item.topic}<ChevronRight size={16} aria-hidden />
    </Link>)}</div>;
}

function Profile({ faith }: { faith: Tradition }) {
  const group = groups.find(g => g.id === faith.id)!;
  return <>
    <nav aria-label="Choose a religion" className="faith-picker">
      {traditions.map(item => <Link to={profile(item.id)} key={item.id} aria-current={item === faith ? 'page' : undefined}>
        {item.name}
      </Link>)}
      <Link to="/timeline?view=church">Christianity</Link>
    </nav>
    <article className="faith-reading" aria-labelledby="faith-name">
      <div className="faith-label">{faith.region}</div>
      <h2 id="faith-name">{faith.name}</h2>
      <p>{faith.introduction}</p>
      <h3>Why we disagree</h3>
      <p className="small quiet">Choose a question to compare the teaching with the King James Bible.</p>
      <Topics group={group} />
      <h3>Historical milestones</h3>
      <ol className="faith-line">{faith.dates.map(event => <li key={event.year}>
        <strong>{event.date}</strong><p>{event.text}</p>
      </li>)}</ol>
      <p>{faith.branches}</p>
      <h3>Sources for this history</h3>
      <Sources ids={[...faith.sources, ...faith.dates.map(event => event.source)]} />
    </article>
  </>;
}

function Chronology() {
  const [params, setParams] = useSearchParams();
  const query = params.get('q') ?? '';
  const [input, setInput] = useState(query);
  const navigation = useNavigationType();
  useLayoutEffect(() => {
    if (navigation !== 'REPLACE') setInput(query);
  }, [navigation, query]);
  function search(value: string) {
    setInput(value);
    setParams({ view: 'religions', mode: 'date', ...(value ? { q: value } : {}) }, { replace: true });
  }
  const events = [
    ...findMilestones(query).map(({ year, date, text, faith }) =>
      ({ year, date, text, name: faith.name, to: profile(faith.id) })),
    ...findChurches(query).filter(item => landmarks.has(item.id)).map(item =>
      ({ year: item.year, date: dateOf(item), text: item.name, name: 'Christian history', to: '/timeline?view=church&branch=' + item.id })),
  ].sort((a, b) => a.year - b.year);
  return <section className="faith-reading">
    <h2>World religions by date</h2>
    <p>These dates mark texts, people and events. Selected Christian milestones appear alongside other traditions for context. Select a name to read more.</p>
    <div className="row">
      <input type="search" aria-label="Search world religions" className="input grow" placeholder="Try Islam, Punjab or 622"
        value={input} onChange={e => search(e.target.value)} />
      {input && <button type="button" className="btn ghost" onClick={() => search('')}>Clear</button>}
    </div>
    <p role="status" className="small quiet mt">{events.length ? events.length + (events.length === 1 ? ' milestone' : ' milestones') : 'No matches. Try another name or date.'}</p>
    <ol className="faith-line">{events.map(({ name, to, date, text, year }) => <li key={to + year}>
      <strong>{date}</strong>
      <Link to={to}>{name}</Link>
      <p>{text}</p>
    </li>)}</ol>
    <Link className="history-family-link" to="/timeline?view=church&order=date">Christianity from the first century <ChevronRight size={16} aria-hidden /></Link>
  </section>;
}

function Comparison({ study }: { study: typeof questions[number] }) {
  const { group, question } = study;
  const [, setParams] = useSearchParams();
  return <>
    <label className="faith-select">Choose a comparison
      <select className="select" value={question.id} onChange={event => setParams({ view: 'religions', mode: 'compare', topic: event.target.value })}>
        {groups.map(g => <optgroup key={g.id} label={g.name}>
          {g.questions.map(q => <option key={q.id} value={q.id}>{g.name} · {q.topic}</option>)}
        </optgroup>)}
      </select>
    </label>
    <article className="faith-reading" aria-labelledby="faith-topic">
      <div className="faith-label">{group.name}</div>
      <h2 id="faith-topic">{question.topic}</h2>
      <p className="quiet small">This study takes a Trinitarian Protestant reading of the KJV. {group.church ?
        'Christians also differ among themselves. The question here concerns a specific teaching.' :
        'The summary covers one teaching. Interpretations within a tradition can differ.'}</p>
      <h3>The teaching</h3>
      <p>{question.teaching}</p>
      <h3>Why we disagree</h3>
      <blockquote>
        <p>“{question.excerpt}”</p>
        <footer><PassageLink reference={question.verse} /> · KJV excerpt</footer>
      </blockquote>
      <p>{question.reason}</p>
      {question.evidence && <><h3>What history can establish</h3><p>{question.evidence}</p></>}
      <h3>Read the passages in context</h3>
      <div className="faith-passages">{question.refs.map(ref => <PassageLink key={ref} reference={ref} />)}</div>
      <h3>Check the sources</h3>
      <Sources ids={question.sources} />
      {group.questions.length > 1 && <><h3>Questions about {group.name}</h3><Topics group={group} current={question.id} /></>}
      <Link className="history-family-link" to={group.church ? '/timeline?view=church&branch=' + group.id : profile(group.id)}>
        {group.name} · Historical background <ChevronRight size={16} aria-hidden />
      </Link>
    </article>
  </>;
}

export default function ReligionsView() {
  const [params] = useSearchParams();
  const { key } = useLocation();
  const previous = useRef(key);
  const nav = useRef<HTMLElement>(null);
  const byDate = params.get('mode') === 'date';
  const comparing = params.get('mode') === 'compare';
  const topic = questions.find(item => item.question.id === params.get('topic'));
  const faith = traditions.find(item => item.id === (comparing ? topic?.group.id : params.get('faith'))) ?? traditions[0];
  const study = (comparing && topic) || questions.find(item => item.group.id === faith.id)!;
  useLayoutEffect(() => {
    // Do not move the viewport as the reader types a search or goes back to a verse.
    if (previous.current !== key && !byDate && (nav.current?.getBoundingClientRect().top ?? 0) < 54) {
      nav.current?.scrollIntoView({ block: 'start' });
    }
    previous.current = key;
  }, [key, byDate]);
  return <section className="faith-view" aria-label="Religion studies">
    <nav ref={nav} aria-label="Explore religions" className="history-tabs">
      <Link to={profile(faith.id)} aria-current={!byDate && !comparing ? 'page' : undefined}>Origins</Link>
      <Link to={home + '&mode=date'} aria-current={byDate ? 'page' : undefined}>By date</Link>
      <Link to={compare(study.question.id)} aria-current={comparing ? 'page' : undefined}>Why we disagree</Link>
    </nav>
    {byDate ? <Chronology /> : comparing ? <Comparison study={study} /> : <Profile faith={faith} />}
    <p className="quiet small mt">The readings and KJV excerpts are available offline. External sources open online.</p>
  </section>;
}
