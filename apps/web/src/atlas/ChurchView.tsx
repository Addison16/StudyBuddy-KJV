import { useLayoutEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigationType, useSearchParams } from 'react-router';
import { ChevronRight, GitFork, ListOrdered } from 'lucide-react';
import { useContent } from '../lib/library';
import { PassageLink, Source } from './Links';
import { groupForChurch } from './religions';
import {
  byChurchId, byDate, childrenOf, churchRoot, dateOf, findChurches, milestonesOf,
  pathTo, sources, type ChurchEntry,
} from './churchHistory';
import '../styles/church.css';

const stops = [
  ['thessalonica', 'AD 380'], ['schism', 'AD 1054'], ['reformation', 'AD 1517'],
  ['baptist', 'Baptists'], ['witnesses', 'Jehovah’s Witnesses'],
] as const;

type IndexProps = {
  selected?: ChurchEntry;
  matches?: Set<ChurchEntry>;
  visible?: Set<ChurchEntry>;
  to: (entry: ChurchEntry) => string;
};

function EntryLink({ item, selected, matches, to }: IndexProps & { item: ChurchEntry }) {
  return <Link className="church-entry" to={to(item)} aria-current={selected === item ? 'location' : undefined}
    data-context={matches && !matches.has(item) ? true : undefined}>
    <span><small>{dateOf(item)}{(item.eventOf || item.kind === 'Historical setting') && ' · ' + item.kind}</small>{item.name}</span>
    <ChevronRight aria-hidden size={15} />
  </Link>;
}

function Tree({ item, ...index }: IndexProps & { item: ChurchEntry }) {
  const children = byDate.filter(child => child.from === item.id || (child.eventOf === item.id &&
    (child === index.selected || index.matches?.has(child)))).filter(child => !index.visible || index.visible.has(child));
  return <li>
    <EntryLink item={item} {...index} />
    {children.length > 0 && <ol>{children.map(child => <Tree key={child.id} item={child} {...index} />)}</ol>}
  </li>;
}

function WitnessStudy() {
  const study = useContent()?.studies.find(s => s.id === 'jehovahs-witnesses');
  return study ? <Link className="history-family-link" to={'/studies/' + study.id}>
    Compare Jehovah’s Witness teachings with the KJV <ChevronRight size={16} aria-hidden />
  </Link> : null;
}

function Reading({ item, to }: { item: ChurchEntry; to: IndexProps['to'] }) {
  const path = pathTo(item).slice(0, -1);
  const children = childrenOf(item);
  const events = milestonesOf(item);
  const connections = (item.related ?? []).map(id => byChurchId.get(id)!);
  const study = groupForChurch(item.id);

  function links(title: string, items: ChurchEntry[]) {
    if (!items.length) return null;
    return <section className="church-links">
      <h3>{title}</h3>
      <ol>{items.map(entry => <li key={entry.id}><EntryLink item={entry} to={to} /></li>)}</ol>
    </section>;
  }

  return <>
    <div className="church-stamp">{dateOf(item)} · {item.kind}</div>
    <h2 id="church-title">{item.name}</h2>
    <p>{item.text}</p>
    <div className="church-refs">
      <h3>{item.kind === 'New Testament' ? 'Read the account' : 'Compare with Scripture'}</h3>
      <div>{item.refs.map(reference => <PassageLink key={reference} reference={reference} />)}</div>
    </div>
    {item.id === 'witnesses' && <WitnessStudy />}
    {study && <Link className="history-family-link" to={'/timeline?view=religions&mode=compare&topic=' + study.questions[0].id}>
      Why we disagree · {study.questions[0].topic} <ChevronRight size={16} aria-hidden />
    </Link>}
    {item.sources.length > 0 && <div className="church-sources">
      <h3>Historical and teaching sources</h3>
      {item.sources.map(key => <Source key={key} href={sources[key][1]}>{sources[key][0]}</Source>)}
    </div>}
    {path.length > 0 && <nav className="church-path" aria-label="Historical background">
      <h3>Trace the history</h3>
      <ol>
        {path.map(entry => <li key={entry.id}><Link to={to(entry)}>{entry.name}</Link></li>)}
        <li><strong>{item.name}</strong></li>
      </ol>
    </nav>}
    {links('Follow a branch', children)}
    {links('Milestones to explore', events)}
    {links('Related history', connections)}
  </>;
}

export default function ChurchView() {
  const [params, setParams] = useSearchParams();
  const dated = params.get('order') === 'date';
  const query = params.get('q') ?? '';
  // Update the input synchronously while the router transitions between search results.
  const [input, setInput] = useState(query);
  const navigation = useNavigationType();
  useLayoutEffect(() => {
    if (navigation !== 'REPLACE') setInput(query);
  }, [navigation, query]);
  const matches = query.trim() ? new Set(findChurches(query)) : undefined;
  const visible = matches && new Set([...matches].flatMap(pathTo));
  const branch = byChurchId.get(params.get('branch') ?? '');
  const selected = branch ?? (matches ? [...matches][0] : churchRoot);
  const reading = useRef<HTMLElement>(null);
  const index = useRef<HTMLDivElement>(null);
  const { key } = useLocation();
  const previous = useRef(key);

  function url(date: boolean, target?: ChurchEntry, search = query) {
    const next = new URLSearchParams({ view: 'church' });
    if (date) next.set('order', 'date');
    if (target) next.set('branch', target.id);
    if (search) next.set('q', search);
    return '?' + next.toString();
  }
  function to(item: ChurchEntry) {
    return url(dated, item, matches && !matches.has(item) ? '' : query);
  }
  function search(value: string) {
    setInput(value);
    setParams(url(dated, undefined, value), { replace: true });
  }
  function returnToIndex() {
    const row = index.current?.querySelector<HTMLElement>('[aria-current]') ?? index.current;
    row?.focus({ preventScroll: true });
    row?.scrollIntoView({ block: 'center' });
  }
  useLayoutEffect(() => {
    const list = index.current;
    const row = list?.querySelector<HTMLElement>('[aria-current]');
    // Keep the active branch visible in the desktop tree without moving the page.
    if (list && row && list.scrollHeight > list.clientHeight) {
      const offset = row.getBoundingClientRect().top - list.getBoundingClientRect().top;
      if (offset < 0 || offset + row.offsetHeight > list.clientHeight) {
        list.scrollTop += offset - (list.clientHeight - row.offsetHeight) / 2;
      }
    }
    if (previous.current !== key && branch) {
      reading.current?.focus({ preventScroll: true });
      reading.current?.scrollIntoView({ block: 'start' });
    }
    previous.current = key;
  }, [key, branch]);

  const props = { selected, matches, visible, to };
  return <section className="church-view" aria-label="Christian denominations">
    <p>Follow a branch from Jesus and the apostles. Lines show historical roots and influences. Dates can mark a split, a union or a new name.</p>
    <nav className="history-tabs" aria-label="Browse church history">
      <Link to={url(false, branch)} aria-current={!dated ? 'page' : undefined}><GitFork size={16} aria-hidden /> Family tree</Link>
      <Link to={url(true, branch)} aria-current={dated ? 'page' : undefined}><ListOrdered size={17} aria-hidden /> By date</Link>
    </nav>
    <div className="row">
      <input type="search" className="input grow" aria-label="Search church history" placeholder="Try Lutheran, 380 or Acts 2"
        value={input} onChange={e => search(e.target.value)} />
      {input && <button type="button" className="btn ghost" onClick={() => search('')}>Clear</button>}
    </div>
    {matches ? <p role="status" className="small quiet mt">{matches.size === 0 ? 'No matches. Try another name or year.' :
      matches.size === 1 ? '1 match' : matches.size + ' matches'}{!dated && matches.size > 0 && ' · The tree includes their roots.'}</p> :
      <nav className="church-stops" aria-label="Key dates and churches">{stops.map(([id, name]) =>
        <Link key={id} to={to(byChurchId.get(id)!)}>{name}</Link>)}</nav>}
    {selected && <div className="church-layout" data-open={branch ? true : undefined}>
      <div className="church-index" tabIndex={-1} ref={index}>
        {dated ? <ol className="church-dates" aria-label="Church history by date">{[...(matches ?? byDate)].map(item =>
          <li key={item.id}><EntryLink item={item} {...props} /></li>)}</ol> :
          <ol className="church-tree" aria-label="Church family tree"><Tree item={churchRoot} {...props} /></ol>}
      </div>
      <article ref={reading} className="church-reading" aria-labelledby="church-title" tabIndex={-1}>
        <button className="church-back btn small ghost" type="button" onClick={returnToIndex}>
          {dated ? 'Show timeline' : 'Show family tree'}
        </button>
        <Reading item={selected} to={to} />
      </article>
    </div>}
    <Link className="history-family-link" to="/timeline?view=religions">Explore Islam and other world religions <ChevronRight size={16} aria-hidden /></Link>
    <p className="small quiet mt">This is a selection of major traditions and movements. A line can show the setting in which a movement arose. It does not establish an unbroken succession or decide which claim is true. Bible links open the reader. External sources need an internet connection.</p>
  </section>;
}
