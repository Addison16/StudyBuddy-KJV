import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, ExternalLink, Globe, BookOpen } from 'lucide-react';
import {
  ONLINE_EDITIONS, newId, stepVerse, vChapter, vBook, vid, verseCount, type OnlineEdition, type OnlineId,
} from '@sb/shared';
import { userDb } from '../lib/db';
import { setPrefs } from '../lib/prefs';
import {
  gatewayUrl, webReference, parsePersonalBible, savePersonalBible, type PersonalInfo,
} from '../lib/modernBibles';
import { useEditionOptions, type useReaderText } from '../lib/readerText';
import { TranslationInfo, TranslationOptions } from './TranslationInfo';
import '../styles/online-bibles.css';

const label = (e: OnlineEdition) => e.id.startsWith('nasb') ? 'NASB ' + e.year : e.short;

export function OnlineBibles({ verse, selected, chapter, compare, onDone }: {
  verse: number; selected: number[]; chapter: boolean; compare: boolean; onDone: () => void;
}) {
  const [active, setActive] = useState<OnlineEdition>();
  const [whole, setWhole] = useState(chapter);
  const [beside, setBeside] = useState<OnlineId | 'kjv' | ''>(compare ? 'kjv' : '');
  const [current, setCurrent] = useState(verse);
  const { personal, streams } = useEditionOptions();
  const reference = webReference(current, current === verse ? selected : [], whole);
  const anchor = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (active) {
      anchor.current?.closest('.sheet-body')?.scrollTo(0, 0);
      anchor.current?.focus({ preventScroll: true });
    }
  }, [active]);
  const besideChoice = <label className="row tiny"><span className={active ? 'sr-only' : undefined}>Compare with</span>
    <select className="select grow" value={beside} onChange={e => setBeside(e.target.value as typeof beside)}>
      <option value="">{active ? 'No comparison' : 'Off'}</option>
      <option value="kjv">{active ? 'KJV' : 'King James Version'}</option>
      {ONLINE_EDITIONS.filter(e => e.id !== active?.id).map(e => <option key={e.id} value={e.id}>{label(e)}</option>)}
    </select>
  </label>;
  const scope = <div className="row wrap online-scope">
    <button type="button" className="btn small" aria-pressed={!whole} onClick={() => setWhole(false)}>
      {webReference(current, current === verse ? selected : [], false)}
    </button>
    <button type="button" className="btn small" aria-pressed={whole} onClick={() => setWhole(true)}>Whole chapter</button>
  </div>;

  if (!active) return <section className="stack">
    <div className="row between wrap"><strong>Choose a passage</strong><span className="badge"><Globe size={14} />Bible Gateway</span></div>
    {scope}
    {besideChoice}
    <p className="tiny quiet">Choose an edition to open Bible Gateway here. It receives the passage and editions you choose. Your notes stay in Study Buddy.</p>
    <div className="choice-list">
      {ONLINE_EDITIONS.map(e => <div className="edition-option" key={e.id}>
        <button type="button" className="choice compact web-choice"
          onClick={() => { if (beside === e.id) setBeside(''); setActive(e); }}>
          <span className="grow"><strong>{label(e)}</strong>
            <span className="tiny block">{e.name}</span></span>
          <ChevronRight size={18} aria-hidden />
        </button>
        <TranslationInfo id={e.id} />
      </div>)}
    </div>
    <PersonalBible copies={personal} />
  </section>;

  const url = gatewayUrl(reference, active.id, beside);
  const next = (dir: 1 | -1) => {
    if (!whole) {
      const range = current === verse && selected.length ? selected : [current];
      return stepVerse(dir === 1 ? Math.max(...range) : Math.min(...range), dir);
    }
    const book = vBook(current), ch = vChapter(current);
    const id = stepVerse(vid(book, ch, dir === 1 ? verseCount(book, ch) : 1), dir);
    return id ? vid(vBook(id), vChapter(id), 1) : 0;
  };
  const native = streams.includes(active.id) || personal.some(copy => copy.id === active.id);
  return <div className="web-reader stack tight" ref={anchor} tabIndex={-1}>
    <div className="row between wrap">
      <button type="button" className="btn small ghost" onClick={() => setActive(undefined)}><ChevronLeft />Editions</button>
      <a href={url} rel="noreferrer" target="_blank" className="btn small">Open at Bible Gateway <ExternalLink aria-hidden /></a>
    </div>
    <div className="row web-pair">
      <button className="icon-btn" aria-label="Previous online passage" disabled={!next(-1)} onClick={() => setCurrent(next(-1))}><ChevronLeft /></button>
      <select className="select grow" aria-label="Online edition" value={active.id} onChange={e => {
        const choice = ONLINE_EDITIONS.find(t => t.id === e.target.value)!;
        if (choice.id === beside) setBeside(active.id);
        setActive(choice);
      }}>
        {ONLINE_EDITIONS.map(e => <option key={e.id} value={e.id}>{label(e)}</option>)}
      </select>
      <span className="tiny quiet" aria-hidden>with</span>
      {besideChoice}
      <button className="icon-btn" aria-label="Next online passage" disabled={!next(1)} onClick={() => setCurrent(next(1))}><ChevronRight /></button>
    </div>
    {scope}
    <span className="sr-only" role="status">{reference}</span>
    {/* A direct user-initiated visit to the provider's page. Never fetch, inspect, or store its contents. */}
    <iframe key={url} tabIndex={0} title={'Bible Gateway · ' + active.name + ' · ' + reference} src={url}
      sandbox="allow-scripts allow-forms allow-popups" referrerPolicy="no-referrer" />
    <TranslationOptions first={active.id} second={beside || undefined} />
    {native && current === verse && <button className="btn small" onClick={() => {
      setPrefs({ edition: 'kjv', compare: active.id, preferredCompare: active.id });
      onDone();
    }}><BookOpen />Compare {active.short} with KJV in Study Buddy</button>}
  </div>;
}

function PersonalBible({ copies }: { copies: PersonalInfo[] }) {
  const db = userDb();
  const [id, setId] = useState<OnlineId>('nasb1995');
  const [pending, setPending] = useState<ReturnType<typeof parsePersonalBible>>();
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [remove, setRemove] = useState(false);
  const existing = copies.find(c => c.id === id);
  async function read(file: File) {
    setPending(undefined);
    setMessage('');
    setRemove(false);
    setBusy(true);
    try {
      if (file.size > 32 * 1024 * 1024) throw new Error('Choose a file smaller than 32 MB.');
      setPending(parsePersonalBible(await file.text()));
    } catch (err) {
      setMessage(err instanceof SyntaxError ? 'Check the JSON file and try again.' : (err as Error).message);
    } finally { setBusy(false); }
  }
  async function save() {
    setBusy(true);
    try {
      await savePersonalBible(db, id, remove ? undefined : pending);
      setMessage(remove ? 'Removed from this device.' : 'Saved on this device. Choose it under Read or Compare.');
      setPending(undefined);
      setRemove(false);
    } catch { setMessage('Could not update this copy. Check your device storage and try again.'); }
    finally { setBusy(false); }
  }
  return <details className="edition-card personal-bible">
    <summary>Use a personal Bible file offline</summary>
    <div className="stack mt">
      <p className="small">Use only a file you have permission to import. It stays in this browser for your account. Study Buddy does not verify its wording.</p>
      <select disabled={busy} className="select" aria-label="Personal Bible edition" value={id} onChange={e => {
        setId(e.target.value as OnlineId); setMessage(''); setRemove(false); setPending(undefined);
      }}>
        {ONLINE_EDITIONS.map(e => <option key={e.id} value={e.id}>{e.name}</option>)}
      </select>
      {existing && <div className="row between wrap small">{existing.count.toLocaleString()} verses on this device
        <button className="btn small" disabled={busy} onClick={() => { setPending(undefined); setMessage(''); setRemove(true); }}>Remove</button>
      </div>}
      <p className="tiny quiet">Use one verse per line like “John 3:16 [verse text]”, or TSV or JSON rows with book, chapter, verse and text. Up to 32 MB.</p>
      <input type="file" aria-label="Choose a personal Bible file" accept=".txt,.tsv,.json" disabled={busy}
        onChange={e => { const file = e.target.files?.[0]; e.target.value = ''; if (file) void read(file); }} />
      {pending && <p>{pending.count.toLocaleString()} verses in {pending.chapters.length.toLocaleString()} chapters.
        {existing && ' Saving will replace your current personal copy.'}</p>}
      {remove && <p>Remove this personal copy from this device?</p>}
      {(pending || remove) && <div className="row wrap">
        <button className="btn primary" disabled={busy} onClick={() => void save()}>{remove ? 'Confirm removal' : existing ? 'Replace copy' : 'Save on device'}</button>
        <button className="btn" disabled={busy} onClick={() => { setPending(undefined); setRemove(false); }}>Cancel</button>
      </div>}
      <span className="tiny" role="status">{busy ? 'Working…' : message}</span>
    </div>
  </details>;
}

// API.Bible requires a usage report when Scripture is displayed. Use the provider's
// manual method, without loading third-party JavaScript or passing a user ID.
function usagePixel(token: string) {
  function identifier(storage: Storage, name: string) {
    let value = storage.getItem(name);
    if (!value) { value = newId(); storage.setItem(name, value); }
    return value;
  }
  const dId = identifier(localStorage, 'sb-bible-device');
  const sId = identifier(sessionStorage, 'sb-bible-session');
  return 'https://fums.api.bible/f3?' + new URLSearchParams({ t: token, dId, sId });
}

export function EditionStatus({ text, verse, cancel }: {
  text: ReturnType<typeof useReaderText>; verse: number; cancel: () => void;
}) {
  const { remote, consent, personal, online, error, open } = text;
  if (!remote) return null;
  const ref = webReference(verse, [], false);
  const provider = remote.id === 'net' ? 'Bible.org' : 'API.Bible';
  return <section className="edition-card online-credit stack tight" aria-label={remote.name}>
    <div className="row between wrap">
      <strong>{remote.name}</strong>
      <a href={gatewayUrl(ref, remote.id, '')} target="_blank" rel="noreferrer">{ref} &amp; notes <ExternalLink size={13} aria-hidden /></a>
    </div>
    {online && <>
      <span>{online.credit} <a href={remote.id === 'net' ? 'https://bible.org/' : 'https://api.bible/'} target="_blank" rel="noreferrer">{provider}</a></span>
      {online.fumsToken && <img width="1" height="1" alt="" referrerPolicy="no-referrer" src={usagePixel(online.fumsToken)} />}
    </>}
    {personal && !error && <span>Personal copy on this device · Wording supplied by you</span>}
    {!text.pack && <>
      {consent ? <p>Load chapters from {provider} as you read during this session? The provider receives each chapter reference.
        {remote.id !== 'net' && ' API.Bible also receives anonymous device and session IDs for usage reporting.'}</p>
        : <p role="status">{error || 'Opening chapter…'}</p>}
      <div className="row wrap">
        {(consent || (error && !personal && !text.unavailable)) && <button className="btn primary small" onClick={open}>{consent ? 'Load chapters' : 'Retry'}</button>}
        {error && <a className="btn small" href={gatewayUrl(webReference(verse, [], true), remote.id, '')}
          target="_blank" rel="noreferrer">Read chapter online <ExternalLink aria-hidden /></a>}
        <button className="btn small" onClick={cancel}>Back to reading</button>
      </div>
    </>}
  </section>;
}
