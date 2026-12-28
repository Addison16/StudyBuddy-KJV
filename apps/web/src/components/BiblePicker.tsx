import { PrivateNotes } from './PrivateNotes';
import { useLocalSources, selectSource } from '../lib/privateNotes';
// One place on the reader to choose what you read: the Bible (the KJV and its Cambridge and 1611
// editions, or another English translation) and the notes the study panel shows beside it. Switching works the way other Bible apps switch
// translations: one tap, and the chapter you are on stays open.
import { Fragment, useEffect, useState } from 'react';
import { Check, Minus, Globe } from 'lucide-react';
import { EDITION_GROUPS, editionById, type Edition } from '@sb/shared';
import { OnlineBibles } from './OnlineBibles';
import { TranslationInfo, TranslationOptions } from './TranslationInfo';
import { useEditionOptions } from '../lib/readerText';
import { fmtBytes } from '../lib/api';
import { getManifest, usePackState, type PackInfo } from '../lib/library';
import { MARGIN_SOURCE, NOTES_GUIDANCE, NOTE_KINDS, pickable, useNotesSources } from '../lib/notes';
import { setPrefs, usePrefs } from '../lib/prefs';
import { Link } from 'react-router';

export function BiblePicker({ onDone, verse, selected = [], chapter = false, online = false }: {
  onDone: () => void; verse: number; selected?: number[]; chapter?: boolean; online?: boolean;
}) {
  const prefs = usePrefs();
  const [section, setSection] = useState(online ? 'Online' : 'Read');
  const [compareOnline, setCompareOnline] = useState(online);
  const { editions, personal } = useEditionOptions();
  const packs = usePackState();
  const sources = useNotesSources();
  const [manifest, setManifest] = useState<PackInfo[] | null>(null);
  useEffect(() => {
    void getManifest().then(setManifest).catch(() => setManifest([]));
  }, []);
  const edition = editionById(prefs.edition);
  const info = manifest?.find((p) => p.id === edition.pack);
  const state = packs[edition.pack];
  const pct = state?.progress ? Math.round((state.progress.loaded / state.progress.total) * 100) : 0;
  const groups: { label: string; items: (typeof MARGIN_SOURCE | NonNullable<typeof sources>[number])[] }[] = [
    { label: '', items: [MARGIN_SOURCE] },
    ...NOTE_KINDS.map(({ kind, label }) => ({ label, items: pickable(sources, prefs.shownNoteSets).filter((s) => s.kind === kind) })).filter((g) => g.items.length),
  ];
  const { current, list } = useLocalSources();
  const noteId = current ? current.id : pickable(sources, prefs.shownNoteSets).some((s) => s.id === prefs.notesSource) ? prefs.notesSource : MARGIN_SOURCE.id;

  let status: string;
  if (edition.gateway) status = personal.some(p => p.id === edition.id)
    ? 'Personal copy on this device' : 'Loads one chapter at a time with an internet connection';
  else if (edition.id === 'kjv' || state?.status === 'ready') status = 'On this device';
  else if (state?.status === 'downloading') status = `Downloading, ${pct}%`;
  else if (manifest && !info) status = 'Not on this server yet. An admin can add it by updating Study Buddy.';
  else status = info ? `Downloads once (${fmtBytes(info.bytes)}), then works offline` : '';

  const feature = (on: boolean, label: string) => (
    <li className={on ? 'on' : 'off'}>{on ? <Check aria-hidden /> : <Minus aria-hidden />}<span>{label}{on ? '' : ': not in this Bible'}</span></li>
  );

  return (
    <div className="stack bible-picker">
      <div className="pick-modes" role="group" aria-label="Choose what to change">
        {['Read', 'Compare', 'Online', 'Notes'].map(label =>
          <button key={label} aria-pressed={section === label} onClick={() => {
            if (label === 'Online') setCompareOnline(section === 'Compare');
            setSection(label);
          }}>{label}</button>)}
      </div>
      {section === 'Online' && <OnlineBibles verse={verse} selected={selected} chapter={chapter} compare={compareOnline} onDone={onDone} />}
      {(section === 'Read' || section === 'Compare') &&
        <button className="choice compact web-choice" type="button" onClick={() => { setCompareOnline(section === 'Compare'); setSection('Online'); }}>
          <Globe aria-hidden size={20} />
          <span className="grow"><strong>{section === 'Compare' ? 'Compare online' : 'Read online'}</strong>
            <span className="block">NASB 1995 &amp; 2020 · LSB · NKJV · NRSVue · NET</span></span>
        </button>}
      {section === 'Read' && <section className="stack tight" aria-labelledby="bp-bible">
        <h3 id="bp-bible" className="picker-h">Bible</h3>
        <p className="tiny quiet">Tap the info icon for the translators, sources and history of each Bible.</p>
        <div className="choice-list bible-list" role="radiogroup" aria-labelledby="bp-bible">
          {EDITION_GROUPS.map((g) => (
            <Fragment key={g}>
              <p className="picker-sub" aria-hidden>{g}</p>
              {editions.filter((e) => e.group === g).map((e) => (
                <div className="edition-option" key={e.id}>
                  <button type="button" role="radio" aria-checked={edition.id === e.id} className="choice compact" onClick={() => {
                    setPrefs({ edition: e.id, ...(prefs.compare === e.id ? { compare: prefs.edition } : {}) });
                    if (e.gateway) onDone();
                  }}>
                    <span className="dot" aria-hidden />
                    <span className="grow"><strong>{e.name}</strong> <span className="tiny quiet">{e.gateway ? personal.some(p => p.id === e.id) ? 'On device' : 'Online' : e.year}</span></span>
                    <span className="badge" aria-hidden>{e.short}</span>
                  </button>
                  <TranslationInfo id={e.id} />
                </div>
              ))}
            </Fragment>
          ))}
        </div>
        <div className="edition-card" aria-live="polite">
          <div className="row between wrap" style={{ alignItems: 'baseline' }}>
            <strong>{edition.name}</strong>
            <span className="tiny quiet">{edition.year}</span>
          </div>
          <p className="small" style={{ margin: '4px 0 8px' }}>{edition.description}</p>
          {edition.basis && <p className="small quiet" style={{ margin: '0 0 8px' }}>{edition.basis}</p>}
          {!edition.gateway && <ul className="features">
            {feature(edition.italics, 'Supplied words in italics')}
            {feature(edition.strongs, 'Word meanings (Strong’s)')}
            {edition.footnotes ? feature(true, 'The translators’ footnotes (†)') : feature(edition.marginMarks, 'Margin note marks in the text')}
            {feature(edition.redLetters, 'Words of Christ in red')}
            {edition.apocrypha && <li className="warn"><span aria-hidden>!</span><span><Link to="/studies/apocrypha" onClick={onDone}>1611 Apocrypha in Studies</Link> · Outside the 66 books</span></li>}
            {!edition.kjvText && <li className="off"><Minus aria-hidden /><span>Read aloud by the device’s voice; the recordings are of the KJV</span></li>}
          </ul>}
          {state?.status === 'downloading' && (
            <div className="progress mt" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={`${edition.name} download`}><i style={{ width: `${pct}%` }} /></div>
          )}
          <p className="tiny quiet" style={{ margin: '8px 0 0' }}>{status}</p>
          {info?.credit && (
            <p className="tiny quiet edition-credit" style={{ margin: '6px 0 0' }}>
              {info.credit} {info.license && <span>License: {info.license}.</span>}{' '}
              {info.url && <a href={info.url} target="_blank" rel="noreferrer">Source</a>}
            </p>
          )}
        </div>
        <p className="tiny quiet">Your highlights, notes and bookmarks stay on the same verses whichever Bible you read. Search, studies and quotes use the KJV.</p>
      </section>}

      {section === 'Compare' && <>
        <div className="edition-card">
          <Link to={'/texts/' + (verse && verse < 40000000 ? verse : 14022002)} onClick={onDone}><strong>Old Testament texts</strong></Link>
          <p className="small">Compare Hebrew, JPS, Brenton’s Septuagint and the Syriac Peshitta. Read English from Lucianic Greek and Syriac in 2 Kings 8 and 2 Chronicles 21–22.</p>
          <span className="tiny quiet">{packs['ot-texts']?.status === 'ready' ? 'On this device' : 'Downloads once when opened · about 5 MB'}</span>
        </div>
        <CompareChoice editions={editions} />
      </>}

      {section === 'Notes' && <section className="stack tight" aria-labelledby="bp-notes">
        <h3 id="bp-notes" className="picker-h">Notes beside the text</h3>
        <p className="small quiet">{NOTES_GUIDANCE}</p>
        <div className="choice-list" role="radiogroup" aria-labelledby="bp-notes">
          {list.map(source => <button key={source.id} type="button" role="radio" className="choice"
            aria-checked={noteId === source.id} onClick={() => void selectSource(source.id)}>
            <span className="dot" aria-hidden />
            <span className="grow"><strong>{source.title}</strong><span className="tiny quiet block">{source.count} notes on this device</span></span>
          </button>)}
          {groups.map(({ label, items }) => (
            <Fragment key={label}>
              {label && <p className="picker-sub" aria-hidden>{label}</p>}
              {items.map((s) => (
                <button key={s.id} type="button" role="radio" aria-checked={noteId === s.id} className="choice" onClick={() => void selectSource(s.id)}>
                  <span className="dot" aria-hidden />
                  <span className="grow">
                    <strong>{s.name}</strong>
                    {'coverage' in s && s.coverage && <span className="badge">{s.coverage}</span>}
                    {'author' in s && <span className="source-by">{s.author}, <cite>{s.work}</cite></span>}
                    <span className="tiny quiet block">{s.description}</span>
                    {'caution' in s && s.caution && <span className="tiny block source-caution-line"><span aria-hidden>! </span>{s.caution}</span>}
                  </span>
                </button>
              ))}
            </Fragment>
          ))}
        </div>
        <PrivateNotes />
        <p className="tiny quiet">They open in the study panel, under Reference. Every note shows who wrote it and where it came from.</p>
        {(sources ?? []).some((s) => s.optIn && !(prefs.shownNoteSets ?? []).includes(s.id)) && (
          <p className="tiny quiet">Some sets are hidden because they sometimes question the King James Bible. You can turn them on in <Link to="/settings?tab=offline" onClick={onDone}>Settings, Offline</Link>.</p>
        )}
      </section>}
      {section !== 'Online' && <button className="btn primary block" onClick={onDone}>Done</button>}
    </div>
  );
}

/** Compare: a second Bible shown beside the first, verse by verse. Always two at a time, so it stays readable however many Bibles the server has. */
function CompareChoice({ editions }: { editions: Edition[] }) {
  const prefs = usePrefs();
  const others = editions.filter((e) => e.id !== prefs.edition);
  const first = editionById(prefs.edition);
  const second = others.find(e => e.id === prefs.compare);
  const value = prefs.compare === 'interlinear' ? 'interlinear' : second?.id ?? '';
  return (
    <section className="stack tight" aria-labelledby="bp-compare">
      <h3 id="bp-compare" className="picker-h">Compare with</h3>
      <select className="input" value={value} onChange={(e) => setPrefs({ compare: e.target.value, ...(e.target.value ? { preferredCompare: e.target.value } : {}) })} aria-labelledby="bp-compare">
        <option value="">Off</option>
        <option value="interlinear">Hebrew / Greek interlinear</option>
        {EDITION_GROUPS.filter(g => others.some(e => e.group === g)).map((g) => (
          <optgroup key={g} label={g}>
            {others.filter((e) => e.group === g).map((e) => <option key={e.id} value={e.id}>{e.name}{!e.name.endsWith(e.year) && ' (' + e.year + ')'}</option>)}
          </optgroup>
        ))}
      </select>
      <TranslationOptions first={first.id} second={second?.id} />
      <p className="tiny quiet">{value === 'interlinear' ? 'See Hebrew in the Old Testament and Greek in the New Testament, with optional word meanings.' : value ? `Each verse shows in the ${first.short} and the ${second?.short}, with the words that differ marked.` : 'Show a second Bible under each verse, with the words that differ marked.'}</p>
    </section>
  );
}
